// Who can see and do what: checked in the UI and, separately, straight against
// the API (hiding a button is not access control).

import { credentials, expect, newPallet, signIn, signInAs, test } from './helpers'

const nav = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('navigation', { name: 'Main navigation' }).getByRole('tab', { name })

test.describe('sign-in', () => {
  test('an unauthenticated visitor is sent to the login page', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  })

  test('a wrong password is rejected with a clear message', async ({ page }) => {
    await signIn(page, credentials('technician').username, 'definitely-not-the-password')
    await expect(page.getByRole('alert')).toContainText('Invalid username or password')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('logging out ends the session', async ({ page }) => {
    await signInAs(page, 'auditor')
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
  })
})

test.describe('what each role sees', () => {
  test('technician: map, shuttle and Load, but no dashboard or users', async ({ page }) => {
    await signInAs(page, 'technician')
    await expect(nav(page, 'Map')).toBeVisible()
    await expect(nav(page, 'Shuttle')).toBeVisible()
    await expect(nav(page, 'Dashboard')).toHaveCount(0)
    await expect(nav(page, 'Users')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Load', exact: true })).toBeVisible()

    // Typing the address directly does not get around the missing link.
    await page.goto('/dashboard')
    await expect(page.getByText('You do not have access to this page.')).toBeVisible()
    await page.goto('/users')
    await expect(page.getByText('You do not have access to this page.')).toBeVisible()
  })

  test('auditor: map, shuttle and dashboard, read-only', async ({ page, api }) => {
    await signInAs(page, 'auditor')
    await expect(nav(page, 'Dashboard')).toBeVisible()
    await expect(nav(page, 'Users')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Load', exact: true })).toHaveCount(0)

    // An auditor can inspect an occupied location but is offered no Unload.
    const [code] = await api.freeLocations(1)
    const pallet = newPallet()
    expect((await api.load(pallet, code)).status()).toBe(201)
    await page.getByTestId(`location-${code}`).click()
    await expect(page.getByTestId('location-details')).toContainText(pallet.pallet_number)
    await expect(page.getByRole('button', { name: 'Unload' })).toHaveCount(0)
  })

  test('admin: every page and stock operations', async ({ page }) => {
    await signInAs(page, 'admin')
    for (const name of ['Map', 'Shuttle', 'Dashboard', 'Users']) {
      await expect(nav(page, name)).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Load', exact: true })).toBeVisible()
  })
})

test.describe('the API enforces roles on its own', () => {
  test('requests without a token are refused', async ({ api }) => {
    for (const path of ['/api/locations/', '/api/shuttle/', '/api/dashboard/', '/api/users/']) {
      expect((await api.call(null, 'GET', path)).status(), path).toBe(401)
    }
  })

  test('an auditor cannot load or unload', async ({ api }) => {
    const [code] = await api.freeLocations(1)
    const load = await api.call('auditor', 'POST', '/api/pallets/load/', { ...newPallet(), location: code })
    expect(load.status()).toBe(403)
    expect((await api.cell(code)).pallet, 'location must still be empty').toBeNull()

    // Put a real pallet there as a technician, then try to unload it as the auditor.
    const pallet = newPallet()
    expect((await api.load(pallet, code)).status()).toBe(201)
    expect((await api.call('auditor', 'POST', `/api/locations/${code}/unload/`)).status()).toBe(403)
    expect((await api.cell(code)).pallet?.pallet_number).toBe(pallet.pallet_number)
  })

  test('a technician cannot read the dashboard or manage users', async ({ api }) => {
    expect((await api.call('technician', 'GET', '/api/dashboard/')).status()).toBe(403)
    expect((await api.call('technician', 'GET', '/api/users/')).status()).toBe(403)
    const create = await api.call('technician', 'POST', '/api/users/', {
      username: 'should_not_exist',
      password: 'irrelevant-Password-1',
      role: 'technician',
    })
    expect(create.status()).toBe(403)
  })

  test('an auditor cannot manage users', async ({ api }) => {
    expect((await api.call('auditor', 'GET', '/api/users/')).status()).toBe(403)
  })
})
