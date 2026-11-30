// Shared helpers for the end-to-end suite.
//
// Data strategy: the tests never assume a particular warehouse layout. They ask
// the API which locations are free, create pallets with unique "E2E-" numbers,
// and unload every "E2E-" pallet afterwards. The suite can therefore be re-run
// against the same database (seeded or not) without resetting anything.

import { test as base, expect } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

export { expect }

export type Role = 'admin' | 'auditor' | 'technician'

export const API_URL = (
  process.env.API_BASE_URL ||
  process.env.VITE_API_BASE_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  'http://127.0.0.1:8000'
).replace(/\/+$/, '')

/** Demo credentials come only from the environment; nothing is hard-coded. */
export function credentials(role: Role): { username: string; password: string } {
  const prefix = `EVAL_${role.toUpperCase()}`
  const username = process.env[`${prefix}_USERNAME`]
  const password = process.env[`${prefix}_PASSWORD`]
  if (!username || !password) {
    throw new Error(`Set ${prefix}_USERNAME and ${prefix}_PASSWORD before running the tests.`)
  }
  return { username, password }
}

export interface Cell {
  code: string
  is_transfer_point: boolean
  pallet: { pallet_number: string; barcode: string; product_name: string; quantity: number } | null
}

/** Direct API access for preparing data and checking results behind the UI. */
export class Api {
  private request: APIRequestContext
  private tokens = new Map<string, string>()

  constructor(request: APIRequestContext) {
    this.request = request
  }

  async token(role: Role): Promise<string> {
    return this.tokenFor(credentials(role).username, credentials(role).password)
  }

  async tokenFor(username: string, password: string): Promise<string> {
    const cached = this.tokens.get(username)
    if (cached) return cached
    const response = await this.request.post(`${API_URL}/api/auth/login/`, { data: { username, password } })
    expect(response.status(), `API login as ${username}`).toBe(200)
    const token = (await response.json()).token as string
    this.tokens.set(username, token)
    return token
  }

  /** Raw call, so tests can assert on status codes such as 403 and 409. */
  async call(role: Role | null, method: 'GET' | 'POST' | 'PATCH', path: string, data?: unknown) {
    const headers = role ? { Authorization: `Token ${await this.token(role)}` } : undefined
    return this.request.fetch(`${API_URL}${path}`, { method, headers, data })
  }

  async locations(): Promise<Cell[]> {
    const response = await this.call('auditor', 'GET', '/api/locations/')
    expect(response.status()).toBe(200)
    return response.json()
  }

  async cell(code: string): Promise<Cell> {
    const found = (await this.locations()).find((cell) => cell.code === code)
    if (!found) throw new Error(`Location ${code} not returned by the API`)
    return found
  }

  /** `count` free storage locations; fails clearly if the warehouse is too full. */
  async freeLocations(count: number): Promise<string[]> {
    const free = (await this.locations()).filter((c) => !c.is_transfer_point && !c.pallet).map((c) => c.code)
    expect(free.length, `need ${count} free storage location(s) to run this test`).toBeGreaterThanOrEqual(count)
    return free.slice(0, count)
  }

  async load(pallet: PalletInput, location: string) {
    return this.call('technician', 'POST', '/api/pallets/load/', { ...pallet, location })
  }

  async chargeShuttle() {
    const response = await this.call('technician', 'POST', '/api/shuttle/charge/')
    expect(response.status(), 'charge the shuttle').toBe(200)
  }

  async shuttle(): Promise<{ battery_percent: number; low_battery: boolean; battery_empty: boolean }> {
    return (await this.call('auditor', 'GET', '/api/shuttle/')).json()
  }

  /** Unload every pallet created by the suite. Called after each test. */
  async removeTestPallets() {
    for (const cell of await this.locations()) {
      if (cell.pallet?.pallet_number.startsWith(TEST_PREFIX)) {
        await this.call('technician', 'POST', `/api/locations/${cell.code}/unload/`)
      }
    }
  }
}

export interface PalletInput {
  pallet_number: string
  barcode: string
  product_name: string
  quantity: number
}

export const TEST_PREFIX = 'E2E-'
let sequence = 0

/** A pallet whose number and barcode are unique across runs. */
export function newPallet(): PalletInput {
  const id = `${Date.now().toString(36)}${(sequence++).toString(36)}`.toUpperCase()
  return {
    pallet_number: `${TEST_PREFIX}${id}`,
    barcode: `E2EBC-${id}`,
    product_name: `Test item ${id}`,
    quantity: 12,
  }
}

export async function signIn(page: Page, username: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** Log in through the real login form and wait for the map. */
export async function signInAs(page: Page, role: Role) {
  const { username, password } = credentials(role)
  await signIn(page, username, password)
  await expect(page.getByTestId('current-user')).toContainText(username)
  await expect(page.getByTestId('warehouse-grid')).toBeVisible()
}

export const cellLocator = (page: Page, code: string) => page.getByTestId(`location-${code}`)

/** "10 occupied · 14 free of 24 storage locations" -> { occupied: 10, free: 14 } */
export async function readSummary(page: Page): Promise<{ occupied: number; free: number }> {
  const text = (await page.getByTestId('occupancy-summary').textContent()) ?? ''
  const match = text.match(/(\d+) occupied · (\d+) free/)
  if (!match) throw new Error(`Unexpected summary text: ${text}`)
  return { occupied: Number(match[1]), free: Number(match[2]) }
}

export async function fillLoadDialog(page: Page, pallet: PalletInput, location: string) {
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Pallet number').fill(pallet.pallet_number)
  await dialog.getByLabel('Barcode').fill(pallet.barcode)
  await dialog.getByLabel('Item name').fill(pallet.product_name)
  await dialog.getByLabel('Quantity').fill(String(pallet.quantity))
  await dialog.getByLabel('Destination').selectOption(location)
}

/**
 * `test` with an `api` helper. Around every test (auto) it charges the shuttle
 * first, because an empty battery stops load and unload, and afterwards it
 * charges again and unloads the suite's pallets.
 */
export const test = base.extend<{ api: Api }>({
  api: [
    async ({ request }, use) => {
      const api = new Api(request)
      await api.chargeShuttle()
      await use(api)
      await api.chargeShuttle()
      await api.removeTestPallets()
    },
    { auto: true },
  ],
})
