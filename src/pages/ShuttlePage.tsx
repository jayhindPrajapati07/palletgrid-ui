import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import LinearProgress from '@mui/material/LinearProgress'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'

import { api } from '../api/client'
import type { ShuttleActivity } from '../api/types'
import { can, useAuth } from '../auth/AuthContext'
import LowBatteryAlert, { useChargeShuttle } from '../components/LowBatteryAlert'
import { formatDateTime } from '../format'
import { POLL_INTERVAL_MS } from '../theme'

const STATUS_COLOR: Record<string, 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  idle: 'success',
  moving: 'info',
  charging: 'warning',
  fault: 'error',
}

export default function ShuttlePage() {
  const { user } = useAuth()
  const charge = useChargeShuttle()
  const { data: shuttle, isPending, error } = useQuery({
    queryKey: ['shuttle'],
    queryFn: api.shuttle,
    refetchInterval: POLL_INTERVAL_MS,
  })
  // The key starts with 'shuttle', so refreshing the shuttle also refreshes the log.
  const activityQuery = useQuery({
    queryKey: ['shuttle', 'activity'],
    queryFn: api.shuttleActivity,
    refetchInterval: POLL_INTERVAL_MS,
  })

  if (isPending) return <CircularProgress aria-label="Loading shuttle" />
  if (!shuttle) return <Alert severity="error">Could not load shuttle status. {error?.message}</Alert>

  const battery = shuttle.battery_percent
  const batteryColor = battery >= 50 ? 'success' : battery >= 20 ? 'warning' : 'error'

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h2">
        Shuttle status
      </Typography>
      <LowBatteryAlert />
      <Paper sx={{ p: 3, maxWidth: 480 }} data-testid="shuttle-card">
        <Stack spacing={2.5}>
          <div>
            <Typography variant="body2" color="text.secondary">
              Identifier
            </Typography>
            <Typography variant="h6" component="p" data-testid="shuttle-identifier">
              {shuttle.identifier}
            </Typography>
          </div>
          <div>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
              Status
            </Typography>
            <Chip
              label={shuttle.status_label}
              color={STATUS_COLOR[shuttle.status] ?? 'default'}
              data-testid="shuttle-status"
            />
          </div>
          <div>
            <Typography variant="body2" color="text.secondary" id="battery-label">
              Battery
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <LinearProgress
                variant="determinate"
                value={battery}
                color={batteryColor}
                aria-labelledby="battery-label"
                sx={{ flexGrow: 1, height: 12, borderRadius: 6 }}
              />
              <Typography sx={{ fontWeight: 700 }} data-testid="shuttle-battery">
                {battery}%
              </Typography>
            </Box>
          </div>
          <Typography variant="caption" color="text.secondary">
            Each load or unload uses 5% of the battery; at 0% the shuttle stops until it is charged. Last updated {formatDateTime(shuttle.updated_at)}.
          </Typography>
          {can.operateStock(user!.role) && (
            <Button
              variant="outlined"
              sx={{ alignSelf: 'start' }}
              disabled={battery >= 100 || charge.isPending}
              onClick={() => charge.mutate()}
            >
              Charge to 100%
            </Button>
          )}
        </Stack>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
          Shuttle activity
        </Typography>
        <ActivityTable entries={activityQuery.data ?? []} />
      </Paper>
    </Stack>
  )
}

/** The shuttle log, newest first: every trip with the route it took, and every charge. */
function ActivityTable({ entries }: { entries: ShuttleActivity[] }) {
  if (entries.length === 0) {
    return <Typography color="text.secondary">No shuttle activity yet. Loads, unloads and charges appear here.</Typography>
  }
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small" data-testid="shuttle-activity-table" sx={{ minWidth: 720 }}>
        <TableHead>
          <TableRow>
            <TableCell>Time</TableCell>
            <TableCell>Action</TableCell>
            <TableCell>Pallet</TableCell>
            <TableCell>Route</TableCell>
            <TableCell align="right">Steps</TableCell>
            <TableCell>Battery</TableCell>
            <TableCell>By</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(entry.at)}</TableCell>
              <TableCell>{entry.kind_label}</TableCell>
              <TableCell>{entry.pallet_number ?? '–'}</TableCell>
              <TableCell>
                {entry.route.length > 0 ? entry.route.join(' → ') : '–'}
                {entry.through_occupied && ' (through occupied locations)'}
              </TableCell>
              <TableCell align="right">{entry.kind === 'charge' ? '–' : entry.steps}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {entry.battery_before}% → {entry.battery_after}%
              </TableCell>
              <TableCell>{entry.by}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  )
}
