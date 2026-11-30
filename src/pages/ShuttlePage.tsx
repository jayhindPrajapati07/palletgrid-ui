import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import LinearProgress from '@mui/material/LinearProgress'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'

import { api } from '../api/client'
import { formatDateTime } from '../format'
import { POLL_INTERVAL_MS } from '../theme'

const STATUS_COLOR: Record<string, 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  idle: 'success',
  moving: 'info',
  charging: 'warning',
  fault: 'error',
}

export default function ShuttlePage() {
  const { data: shuttle, isPending, error } = useQuery({
    queryKey: ['shuttle'],
    queryFn: api.shuttle,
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
            Stored value, last updated {formatDateTime(shuttle.updated_at)}. This page is read-only.
          </Typography>
        </Stack>
      </Paper>
    </Stack>
  )
}
