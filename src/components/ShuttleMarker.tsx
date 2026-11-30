import Inventory2Icon from '@mui/icons-material/Inventory2'
import Box from '@mui/material/Box'
import { useEffect, useState } from 'react'

/** "C4" -> { column: 2, row: 3 } (zero-based). */
function cellPosition(code: string): { column: number; row: number } {
  return { column: 'ABCDE'.indexOf(code[0]), row: Number(code.slice(1)) - 1 }
}

/** Time the marker takes to cross one cell. */
const STEP_MS = 260
/** How long the highlighted route stays on screen after the marker arrives. */
const LINGER_MS = 2500

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface Props {
  /** Cells to travel through, in order. */
  path: string[]
  onDone: () => void
}

/**
 * The pallet marker that travels along a route on the map. Purely visual: the
 * load or unload is already saved before it starts moving.
 *
 * A timer advances `step` through the path; a CSS transition slides the marker
 * from one cell to the next. Must be rendered inside the WarehouseGrid.
 */
export default function ShuttleMarker({ path, onDone }: Props) {
  const last = path.length - 1
  // With reduced motion the marker does not travel; only the route is shown.
  const [step, setStep] = useState(() => (prefersReducedMotion() ? last : 0))
  const arrived = step >= last

  useEffect(() => {
    const timer = arrived ? setTimeout(onDone, LINGER_MS) : setTimeout(() => setStep(step + 1), STEP_MS)
    return () => clearTimeout(timer)
  }, [step, arrived, onDone])

  const { column, row } = cellPosition(path[Math.min(step, last)])

  return (
    <Box
      aria-hidden
      data-testid="shuttle-marker"
      sx={{
        // Sits exactly on A1's grid slot, then is shifted by whole cells:
        // one cell = the marker's own size (100%) plus the gap between cells.
        position: 'absolute',
        gridColumn: '2 / 3',
        gridRow: '2 / 3',
        inset: 0,
        transform: `translate(calc(${column} * (100% + var(--cell-gap))), calc(${row} * (100% + var(--cell-gap))))`,
        transition: `transform ${STEP_MS}ms linear, opacity 400ms ease ${STEP_MS}ms`,
        opacity: arrived ? 0 : 1,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none', // never blocks clicks on the cells underneath
        zIndex: 1,
      }}
    >
      <Box
        sx={{
          width: '62%',
          aspectRatio: '1',
          display: 'grid',
          placeItems: 'center',
          borderRadius: '50%',
          bgcolor: 'primary.main',
          color: '#fff',
          border: '2px solid #fff',
          boxShadow: 3,
        }}
      >
        <Inventory2Icon sx={{ fontSize: { xs: 18, sm: 26 } }} />
      </Box>
    </Box>
  )
}
