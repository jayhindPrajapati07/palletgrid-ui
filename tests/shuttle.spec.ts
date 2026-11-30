// Shuttle battery and activity log: each trip uses 5%, a low battery asks for
// a charge, and every trip and charge is logged with its route.

import { expect, fillLoadDialog, newPallet, signInAs, test } from './helpers'

test('a load and an unload each use 5% battery and are logged with their route', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)
  const pallet = newPallet()
  expect((await api.shuttle()).battery_percent).toBe(100) // charged before every test

  const loaded = await api.load(pallet, code)
  expect(loaded.status()).toBe(201)
  const loadTrip = (await loaded.json()).trip
  expect((await api.shuttle()).battery_percent).toBe(95)

  expect((await api.call('technician', 'POST', `/api/locations/${code}/unload/`)).status()).toBe(200)
  expect((await api.shuttle()).battery_percent).toBe(90)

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

test('a low battery asks for a charge; an empty one stops load and unload until charged', async ({ browser, api }) => {
  const [code] = await api.freeLocations(1)
  const unload = () => api.call('technician', 'POST', `/api/locations/${code}/unload/`)

  // Run the battery down from 100% to 10% with real trips (18 of them).
  for (let trips = 0; (await api.shuttle()).battery_percent > 10; trips += 2) {
    expect(trips, 'battery should reach 10% after 18 trips').toBeLessThan(18)
    expect((await api.load(newPallet(), code)).status()).toBe(201)
    expect((await unload()).status()).toBe(200)
  }

  // 5%: low. The shuttle still works and the app asks for a charge.
  const pallet = newPallet()
  expect((await api.load(pallet, code)).status()).toBe(201)
  expect(await api.shuttle()).toMatchObject({ battery_percent: 5, low_battery: true, battery_empty: false })

  const auditorPage = await (await browser.newContext()).newPage()
  await signInAs(auditorPage, 'auditor')
  const auditorAlert = auditorPage.getByTestId('low-battery-alert')
  await expect(auditorAlert).toContainText('Shuttle battery is low (5%)')
  // The auditor cannot charge, in the UI or through the API.
  await expect(auditorAlert.getByRole('button', { name: 'Charge shuttle' })).toHaveCount(0)
  expect((await api.call('auditor', 'POST', '/api/shuttle/charge/')).status()).toBe(403)

  // 0%: empty. Load and unload are refused and nothing changes.
  expect((await unload()).status()).toBe(200)
  expect(await api.shuttle()).toMatchObject({ battery_percent: 0, battery_empty: true })
  const refused = await api.load(newPallet(), code)
  expect(refused.status()).toBe(409)
  expect((await refused.json()).detail).toContain('battery is empty')
  expect((await api.cell(code)).pallet).toBeNull()

  // The auditor's open map shows the "battery drained" popup without a reload.
  const auditorPopup = auditorPage.getByRole('dialog', { name: 'Shuttle battery drained' })
  await expect(auditorPopup).toContainText('A technician or admin needs to charge it', { timeout: 5_000 })

  // The technician gets the popup on opening the map. After closing it the
  // Load dialog explains the refusal too, and the alert stays on the page.
  const technicianPage = await (await browser.newContext()).newPage()
  await signInAs(technicianPage, 'technician')
  const popup = technicianPage.getByRole('dialog', { name: 'Shuttle battery drained' })
  await expect(popup).toContainText('Loading and unloading are stopped until it is charged')
  await popup.getByRole('button', { name: 'Close' }).click()
  await expect(popup).toHaveCount(0)
  const alert = technicianPage.getByTestId('low-battery-alert')
  await expect(alert).toContainText('Shuttle battery is empty')

  await technicianPage.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(technicianPage, newPallet(), code)
  await technicianPage.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()
  await expect(technicianPage.getByTestId('load-error')).toContainText('Charge the shuttle before loading or unloading')
  await technicianPage.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  // "Go to shuttle" in the popup takes the user to the Shuttle page...
  await technicianPage.reload()
  await popup.getByRole('button', { name: 'Go to shuttle' }).click()
  await expect(technicianPage).toHaveURL(/\/shuttle$/)
  // ...and so does the link in the alert on the map.
  await technicianPage.getByRole('tab', { name: 'Map' }).click()
  await popup.getByRole('button', { name: 'Close' }).click()
  await alert.getByRole('link', { name: 'View shuttle' }).click()
  await expect(technicianPage).toHaveURL(/\/shuttle$/)
  await expect(technicianPage.getByTestId('shuttle-battery')).toHaveText('0%')
  await technicianPage.getByRole('button', { name: 'Charge to 100%' }).click()
  await expect(technicianPage.getByTestId('shuttle-battery')).toHaveText('100%')
  await expect(alert).toHaveCount(0)
  // Once charged, the popup and the alert go away for everyone.
  await expect(auditorPopup).toHaveCount(0, { timeout: 5_000 })
  await expect(auditorAlert).toHaveCount(0)

  // Charged: logged, and loading works again.
  const [latest] = await (await api.call('auditor', 'GET', '/api/shuttle/activity/')).json()
  expect(latest.kind).toBe('charge')
  expect((await api.load(newPallet(), code)).status()).toBe(201)

  await auditorPage.context().close()
  await technicianPage.context().close()
})
