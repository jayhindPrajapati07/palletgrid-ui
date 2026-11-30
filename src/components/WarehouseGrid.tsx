import TaskAltIcon from '@mui/icons-material/TaskAlt'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import SwapHorizIcon from '@mui/icons-material/SwapHoriz'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Typography from '@mui/material/Typography'
import { keyframes } from '@mui/material/styles'
import type { ReactNode } from 'react'

import type { LocationCell } from '../api/types'
import { cellColors } from '../theme'

const COLUMNS = ['A', 'B', 'C', 'D', 'E']
const ROWS = [1, 2, 3, 4, 5]

export type CellState = 'free' | 'occupied' | 'transfer'

export function cellState(cell: LocationCell): CellState {
  if (cell.is_transfer_point) return 'transfer'
  return cell.pallet ? 'occupied' : 'free'
}

// Text + icon for every state, so the map works without relying on colour.
export const stateDisplay = {
  free: { label: 'Free', Icon: TaskAltIcon },
  occupied: { label: 'Occupied', Icon: Inventory2Icon },
  transfer: { label: 'Transfer', Icon: SwapHorizIcon },
}

// A short flash on a cell whose content has just changed.
const flash = keyframes({ from: { backgroundColor: 'rgba(255, 255, 255, 0.9)' }, to: { backgroundColor: 'rgba(255, 255, 255, 0)' } })

const ROUTE_COLOR = '#f9a825'

interface Props {
  locations: LocationCell[]
  selectedCode: string | null
  onSelect: (code: string) => void
  /** Cells of the shuttle route currently shown, if any. */
  routeCodes?: string[]
  /** Cells whose content changed in the latest refresh; they flash once. */
  changedCodes?: string[]
  /** The moving shuttle marker, drawn on top of the cells. */
  children?: ReactNode
}

export default function WarehouseGrid({ locations, selectedCode, onSelect, routeCodes = [], changedCodes = [], children }: Props) {
  const byCode = new Map(locations.map((cell) => [cell.code, cell]))
  const axisLabel = { display: 'grid', placeItems: 'center', fontWeight: 700, color: 'text.secondary' }

  return (
    <Box
      data-testid="warehouse-grid"
      sx={{
        display: 'grid',
        gridTemplateColumns: 'auto repeat(5, minmax(0, 1fr))',
        // The gap is a CSS variable because the shuttle marker needs it too.
        '--cell-gap': { xs: '4px', sm: '8px' },
        gap: 'var(--cell-gap)',
        maxWidth: 620,
        position: 'relative',
      }}
    >
      <span />
      {COLUMNS.map((column) => (
        <Box key={column} sx={axisLabel} aria-hidden>
          {column}
        </Box>
      ))}

      {ROWS.map((row) => [
        <Box key={`row-${row}`} sx={{ ...axisLabel, px: 0.5 }} aria-hidden>
          {row}
        </Box>,
        ...COLUMNS.map((column) => {
          const cell = byCode.get(`${column}${row}`)
          if (!cell) return <span key={column + row} />
          const state = cellState(cell)
          const colors = cellColors[state]
          const { label, Icon } = stateDisplay[state]
          const selected = cell.code === selectedCode
          const onRoute = routeCodes.includes(cell.code)
          const description =
            state === 'occupied'
              ? `${cell.code}, occupied, pallet ${cell.pallet!.pallet_number}`
              : state === 'free'
                ? `${cell.code}, free`
                : `${cell.code}, transfer point`

          return (
            <ButtonBase
              key={cell.code}
              onClick={() => onSelect(cell.code)}
              aria-label={description}
              aria-pressed={selected}
              data-testid={`location-${cell.code}`}
              data-state={state}
              data-on-route={onRoute || undefined}
              sx={{
                aspectRatio: '1',
                display: 'flex',
                flexDirection: 'column',
                gap: { xs: 0, sm: 0.25 },
                borderRadius: 1.5,
                bgcolor: colors.background,
                color: colors.text,
                border: `2px ${state === 'transfer' ? 'dashed' : 'solid'} ${colors.border}`,
                outline: selected ? '3px solid #111' : 'none',
                outlineOffset: 2,
                boxShadow: onRoute ? `inset 0 0 0 4px ${ROUTE_COLOR}` : 'none',
                overflow: 'hidden',
                '&:focus-visible': { outline: '3px solid #111' },
              }}
            >
              <Typography sx={{ fontWeight: 800, fontSize: { xs: '0.9rem', sm: '1.1rem' }, lineHeight: 1.1 }}>
                {cell.code}
              </Typography>
              <Icon sx={{ fontSize: { xs: 16, sm: 22 } }} />
              <Typography sx={{ fontSize: { xs: '0.62rem', sm: '0.78rem' }, fontWeight: 600, lineHeight: 1.1 }}>
                {label}
              </Typography>
              {cell.pallet && (
                <Typography
                  noWrap
                  sx={{ display: { xs: 'none', sm: 'block' }, fontSize: '0.7rem', maxWidth: '100%', px: 0.5 }}
                >
                  {cell.pallet.pallet_number}
                </Typography>
              )}
              {changedCodes.includes(cell.code) && (
                // The key changes with the pallet, so a new change replays the flash.
                <Box
                  key={cell.pallet?.id ?? 'free'}
                  aria-hidden
                  sx={{
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    animation: `${flash} 1.2s ease-out`,
                    '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                  }}
                />
              )}
            </ButtonBase>
          )
        }),
      ])}
      {children}
    </Box>
  )
}

export function MapLegend() {
  return (
    <Box component="ul" aria-label="Legend" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, p: 0, m: 0, listStyle: 'none' }}>
      {(['free', 'occupied', 'transfer'] as const).map((state) => {
        const { Icon } = stateDisplay[state]
        const text = { free: 'Free storage', occupied: 'Occupied storage', transfer: 'Transfer point (A1)' }[state]
        return (
          <Box component="li" key={state} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box
              sx={{
                width: 26,
                height: 26,
                display: 'grid',
                placeItems: 'center',
                borderRadius: 1,
                bgcolor: cellColors[state].background,
                color: cellColors[state].text,
                border: `2px ${state === 'transfer' ? 'dashed' : 'solid'} ${cellColors[state].border}`,
              }}
            >
              <Icon sx={{ fontSize: 16 }} />
            </Box>
            <Typography variant="body2">{text}</Typography>
          </Box>
        )
      })}
    </Box>
  )
}
