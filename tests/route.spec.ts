// The shuttle route shown on the map: the shortest path between A1 and a
// location, going around occupied locations.

import { shortestRoute } from '../src/route'
import { cellLocator, expect, fillLoadDialog, newPallet, signInAs, test } from './helpers'

/** True when two cells share a side. */
function adjacent(a: string, b: string): boolean {
  const columns = Math.abs(a.charCodeAt(0) - b.charCodeAt(0))
  const rows = Math.abs(Number(a[1]) - Number(b[1]))
  return columns + rows === 1
}

test.describe('route search', () => {
  test('in an empty warehouse the route is the direct distance', () => {
    expect(shortestRoute('B1', []).path).toEqual(['A1', 'B1'])
    const far = shortestRoute('E5', [])
    expect(far.path).toHaveLength(9) // 4 columns + 4 rows = 8 steps
    expect(far.path[0]).toBe('A1')
    expect(far.path.at(-1)).toBe('E5')
    expect(far.throughOccupied).toBe(false)
  })

  test('the route goes around occupied locations and stays the shortest', () => {
    // A wall across row 2 with its only opening at E2.
    const occupied = ['A2', 'B2', 'C2', 'D2']
    const { path, throughOccupied } = shortestRoute('A3', occupied)

    expect(throughOccupied).toBe(false)
    expect(path).toEqual(['A1', 'B1', 'C1', 'D1', 'E1', 'E2', 'E3', 'D3', 'C3', 'B3', 'A3'])
    for (const code of path) expect(occupied).not.toContain(code)
    for (let i = 1; i < path.length; i++) expect(adjacent(path[i - 1], path[i])).toBe(true)
  })

  test('an occupied target is still reachable (unload)', () => {
    const { path, throughOccupied } = shortestRoute('C1', ['C1', 'B1'])
    expect(throughOccupied).toBe(false)
    expect(path).toEqual(['A1', 'A2', 'B2', 'C2', 'C1'])
  })

  test('a walled-in location falls back to the direct route and says so', () => {
    const { path, throughOccupied } = shortestRoute('E5', ['D5', 'E4'])
    expect(throughOccupied).toBe(true)
    expect(path).toEqual(['A1', 'B1', 'C1', 'D1', 'E1', 'E2', 'E3', 'E4', 'E5'])
  })
})

test('loading and unloading show the shuttle route on the map', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)
  const occupied = (await api.locations()).filter((cell) => cell.pallet).map((cell) => cell.code)
  const expected = shortestRoute(code, occupied)

  await signInAs(page, 'technician')
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(page, newPallet(), code)
  await page.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()

  // Load: A1 -> location, with every cell of the route marked on the map.
  const routeInfo = page.getByTestId('route-info')
  await expect(routeInfo).toContainText(`Load route: ${expected.path.join(' → ')}`)
  await expect(page.locator('[data-on-route]')).toHaveCount(expected.path.length)
  await expect(cellLocator(page, code)).toHaveAttribute('data-on-route', 'true')
  await expect(page.getByTestId('shuttle-marker')).toBeAttached()
  // The animation is display only: the location is already occupied.
  await expect(cellLocator(page, code)).toHaveAttribute('data-state', 'occupied')

  // Unload: the same route in the opposite direction.
  await page.getByTestId('location-details').getByRole('button', { name: 'Unload' }).click()
  await page.getByRole('button', { name: 'Confirm unload' }).click()
  await expect(routeInfo).toContainText(`Unload route: ${[...expected.path].reverse().join(' → ')}`)

  // The route clears by itself once the trip is over.
  await expect(routeInfo).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator('[data-on-route]')).toHaveCount(0)
})
