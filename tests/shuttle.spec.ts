// Shuttle battery and activity log: each trip uses 5%, a low battery asks for
// a charge, and every trip and charge is logged with its route.

import type { Api } from './helpers'
import { expect, newPallet, signInAs, test } from './helpers'

const shuttleState = async (api: Api) => (await api.call('auditor', 'GET', '/api/shuttle/')).json()
const charge = (api: Api) => api.call('technician', 'POST', '/api/shuttle/charge/')

test('a load and an unload each use 5% battery and are logged with their route', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)
  const pallet = newPallet()
  expect((await charge(api)).status()).toBe(200)
  expect((await shuttleState(api)).battery_percent).toBe(100)

  const loaded = await api.load(pallet, code)
  expect(loaded.status()).toBe(201)
  const loadTrip = (await loaded.json()).trip
  expect((await shuttleState(api)).battery_percent).toBe(95)

  expect((await api.call('technician', 'POST', `/api/locations/${code}/unload/`)).status()).toBe(200)
  expect((await shuttleState(api)).battery_percent).toBe(90)

  // Every role can read the log; here the auditor does.
  await signInAs(page, 'auditor')
  await page.getByRole('tab', { name: 'Shuttle' }).click()
  await expect(page.getByTestId('shuttle-battery')).toHaveText('90%')

  const rows = page.getByTestId('shuttle-activity-table').locator('tbody tr')
  await expect(rows.nth(0)).toContainText('Unload')
  await expect(rows.nth(0)).toContainText(pallet.pallet_number)
  await expect(rows.nth(0)).toContainText([...loadTrip.route].reverse().join(' → '))
  await expect(rows.nth(0)).toContainText('95% → 90%')
  await expect(rows.nth(1)).toContainText('Load')
  await expect(rows.nth(1)).toContainText(loadTrip.route.join(' → '))
  await expect(rows.nth(1)).toContainText('100% → 95%')
})

test('a low battery asks for a charge, and only operators can charge', async ({ browser, api }) => {
  const [code] = await api.freeLocations(1)

  // Run the battery down below 10% with real trips.
  await charge(api)
  for (let trips = 0; (await shuttleState(api)).battery_percent >= 10; trips += 2) {
    expect(trips, 'battery should be low after at most 20 trips').toBeLessThan(20)
    expect((await api.load(newPallet(), code)).status()).toBe(201)
    expect((await api.call('technician', 'POST', `/api/locations/${code}/unload/`)).status()).toBe(200)
  }
  const low = await shuttleState(api)
  expect(low.low_battery).toBe(true)

  // A low battery is a prompt, not a lock: stock operations still work.
  expect((await api.load(newPallet(), code)).status()).toBe(201)

  // The auditor is told, but cannot charge (in the UI or through the API).
  const auditorPage = await (await browser.newContext()).newPage()
  await signInAs(auditorPage, 'auditor')
  const auditorAlert = auditorPage.getByTestId('low-battery-alert')
  await expect(auditorAlert).toContainText('Shuttle battery is low')
  await expect(auditorAlert.getByRole('button')).toHaveCount(0)
  expect((await api.call('auditor', 'POST', '/api/shuttle/charge/')).status()).toBe(403)

  // The technician is asked to charge, does so, and the prompt goes away for everyone.
  const technicianPage = await (await browser.newContext()).newPage()
  await signInAs(technicianPage, 'technician')
  const alert = technicianPage.getByTestId('low-battery-alert')
  await expect(alert).toContainText('Please charge the shuttle')
  await alert.getByRole('button', { name: 'Charge shuttle' }).click()
  await expect(alert).toHaveCount(0)
  await expect(auditorAlert).toHaveCount(0, { timeout: 5_000 })

  const charged = await shuttleState(api)
  expect(charged.battery_percent).toBe(100)
  expect(charged.low_battery).toBe(false)
  const [latest] = await (await api.call('auditor', 'GET', '/api/shuttle/activity/')).json()
  expect(latest.kind).toBe('charge')

  await auditorPage.context().close()
  await technicianPage.context().close()
})
