// The route the shuttle takes between the transfer point (A1) and a storage
// location. Display only: the API does not know about routes.
//
// Rule: the shuttle moves one cell at a time (up, down, left or right) and
// goes around occupied locations. The shortest such route is found with a
// breadth-first search (BFS), which explores cells in order of distance from
// A1, so the first time it reaches the target it has used the fewest steps.

const COLUMNS = 'ABCDE'
const SIZE = 5

export const TRANSFER_POINT = 'A1'

export interface Route {
  /** Cells from A1 to the target, both included. */
  path: string[]
  /** True when every free route was blocked and the direct route is shown instead. */
  throughOccupied: boolean
}

/** "C4" -> { column: 2, row: 3 } (zero-based). */
export function cellPosition(code: string): { column: number; row: number } {
  return { column: COLUMNS.indexOf(code[0]), row: Number(code.slice(1)) - 1 }
}

const cellCode = (column: number, row: number) => `${COLUMNS[column]}${row + 1}`

function neighbours(code: string): string[] {
  const { column, row } = cellPosition(code)
  const candidates = [
    [column + 1, row],
    [column, row + 1],
    [column - 1, row],
    [column, row - 1],
  ]
  return candidates
    .filter(([c, r]) => c >= 0 && c < SIZE && r >= 0 && r < SIZE)
    .map(([c, r]) => cellCode(c, r))
}

/** Along row 1 to the target's column, then down that column. */
function directRoute(target: string): string[] {
  const { column, row } = cellPosition(target)
  const path: string[] = []
  for (let c = 0; c <= column; c++) path.push(cellCode(c, 0))
  for (let r = 1; r <= row; r++) path.push(cellCode(column, r))
  return path
}

/**
 * Shortest route from A1 to `target` that avoids the `occupied` locations.
 * The target itself never counts as blocked (on unload it holds the pallet).
 */
export function shortestRoute(target: string, occupied: Iterable<string>): Route {
  const blocked = new Set(occupied)
  blocked.delete(target)

  const cameFrom = new Map<string, string>() // cell -> the cell it was reached from
  const visited = new Set([TRANSFER_POINT])
  const queue = [TRANSFER_POINT]

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current === target) break
    for (const next of neighbours(current)) {
      if (visited.has(next) || blocked.has(next)) continue
      visited.add(next)
      cameFrom.set(next, current)
      queue.push(next)
    }
  }

  // The target is walled in by occupied locations: no free route exists.
  if (!visited.has(target)) return { path: directRoute(target), throughOccupied: true }

  // Walk back from the target to A1 to recover the route.
  const path = [target]
  while (path[0] !== TRANSFER_POINT) path.unshift(cameFrom.get(path[0])!)
  return { path, throughOccupied: false }
}
