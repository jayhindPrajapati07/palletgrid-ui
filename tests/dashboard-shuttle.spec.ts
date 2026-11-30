// Read-only pages: the auditor dashboard and the shuttle status page.

import type { Role } from './helpers'
import { expect, newPallet, signInAs, test } from './helpers'

test('dashboard shows current counts and seven consistent days of history', async ({ page, api }) => {
  const cells = (await api.locations()).filter((cell) => !cell.is_transfer_point)
  const occupied = cells.filter((cell) => cell.pallet).length
  expect(cells.length).toBe(24)

  await signInAs(page, 'auditor')
  await page.getByRole('tab', { name: 'Dashboard' }).click()

  await expect(page.getByTestId('stat-occupied')).toHaveText(String(occupied))
  await expect(page.getByTestId('stat-free')).toHaveText(String(24 - occupied))
  await expect(page.getByTestId('occupancy-chart').locator('svg').first()).toBeVisible()

  // The table under the chart carries the same daily values in text form.
  const rows = page.getByTestId('history-table').locator('tbody tr')
  await expect(rows).toHaveCount(7)
  const values = await rows.evaluateAll((trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).slice(1).map((td) => Number(td.textContent))),
  )
  for (const [dayOccupied, dayFree] of values) {
    expect(dayOccupied + dayFree, 'occupied + free is always the 24 storage locations').toBe(24)
  }
  // Today's bar is the live state.
  expect(values[6]).toEqual([occupied, 24 - occupied])

  // Every pallet on the map is listed for inspection.
  await expect(page.getByTestId('stock-table').locator('tbody tr')).toHaveCount(Math.max(occupied, 1))
})

test('dashboard follows a stock change without a reload', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)
  await signInAs(page, 'auditor')
  await page.getByRole('tab', { name: 'Dashboard' }).click()
  const before = Number(await page.getByTestId('stat-occupied').textContent())

  const pallet = newPallet()
  expect((await api.load(pallet, code)).status()).toBe(201)

  await expect(page.getByTestId('stat-occupied')).toHaveText(String(before + 1), { timeout: 5_000 })
  await expect(page.getByTestId('stock-table')).toContainText(pallet.pallet_number)
  await expect(page.getByTestId('activity-table').locator('tbody tr').first()).toContainText(pallet.pallet_number)
})

for (const role of ['admin', 'auditor', 'technician'] as Role[]) {
  test(`shuttle status is visible to the ${role} and matches the database`, async ({ page, api }) => {
    const shuttle = await (await api.call(role, 'GET', '/api/shuttle/')).json()

    await signInAs(page, role)
    await page.getByRole('tab', { name: 'Shuttle' }).click()

    await expect(page.getByTestId('shuttle-identifier')).toHaveText(shuttle.identifier)
    await expect(page.getByTestId('shuttle-status')).toHaveText(shuttle.status_label)
    await expect(page.getByTestId('shuttle-battery')).toHaveText(`${shuttle.battery_percent}%`)
  })
}
