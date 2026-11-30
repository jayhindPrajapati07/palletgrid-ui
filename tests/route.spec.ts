// The shuttle route shown on the map after a load or unload. The route itself
// (shortest path around occupied locations) is computed and unit-tested in the
// API; here we check that the map shows exactly the trip the API recorded.

import { cellLocator, expect, fillLoadDialog, newPallet, signInAs, test } from './helpers'

test('loading and unloading show the shuttle route on the map', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)

  await signInAs(page, 'technician')
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(page, newPallet(), code)
  await page.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()
  await expect(page.getByTestId('notice')).toContainText('loaded')

  // The trip the API logged for this load: A1 -> location.
  const [trip] = await (await api.call('auditor', 'GET', '/api/shuttle/activity/')).json()
  expect(trip.kind).toBe('load')
  expect(trip.route[0]).toBe('A1')
  expect(trip.route.at(-1)).toBe(code)

  // The map shows that route: as text, and with every cell of it marked.
  const routeInfo = page.getByTestId('route-info')
  await expect(routeInfo).toContainText(`Load route: ${trip.route.join(' → ')}`)
  await expect(page.locator('[data-on-route]')).toHaveCount(trip.route.length)
  await expect(cellLocator(page, code)).toHaveAttribute('data-on-route', 'true')
  await expect(page.getByTestId('shuttle-marker')).toBeAttached()
  // The animation is display only: the location is already occupied.
  await expect(cellLocator(page, code)).toHaveAttribute('data-state', 'occupied')

  // Unload: the same route in the opposite direction.
  await page.getByTestId('location-details').getByRole('button', { name: 'Unload' }).click()
  await page.getByRole('button', { name: 'Confirm unload' }).click()
  await expect(routeInfo).toContainText(`Unload route: ${[...trip.route].reverse().join(' → ')}`)

  // The route clears by itself once the trip is over.
  await expect(routeInfo).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator('[data-on-route]')).toHaveCount(0)
})
