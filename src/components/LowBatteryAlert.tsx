import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'

import { ApiError, api } from '../api/client'
import { can, useAuth } from '../auth/AuthContext'
import { POLL_INTERVAL_MS } from '../theme'

/** Charge the shuttle, then refresh its status and log. Shared by the alert and the Shuttle page. */
export function useChargeShuttle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.chargeShuttle,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['shuttle'] }),
  })
}

/**
 * Shown while the shuttle battery is under 10% (a warning) or at 0% (an error:
 * the API refuses load and unload until it is charged). Technicians and admins
 * get a Charge button; everyone gets a link to the Shuttle page. Renders
 * nothing while the battery is fine.
 */
export default function LowBatteryAlert() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const charge = useChargeShuttle()
  const { data: shuttle } = useQuery({ queryKey: ['shuttle'], queryFn: api.shuttle, refetchInterval: POLL_INTERVAL_MS })

  if (!shuttle?.low_battery) return null
  const canCharge = can.operateStock(user!.role)
  const who = canCharge ? 'Please charge the shuttle.' : 'A technician or admin needs to charge it.'

  return (
    <Alert
      severity={shuttle.battery_empty ? 'error' : 'warning'}
      data-testid="low-battery-alert"
      action={
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={0.5}>
          {pathname !== '/shuttle' && (
            <Button component={Link} to="/shuttle" color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }}>
              View shuttle
            </Button>
          )}
          {canCharge && (
            <Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} disabled={charge.isPending} onClick={() => charge.mutate()}>
              Charge shuttle
            </Button>
          )}
        </Stack>
      }
    >
      {shuttle.battery_empty
        ? `Shuttle battery is empty. Loading and unloading are stopped until it is charged. ${who}`
        : `Shuttle battery is low (${shuttle.battery_percent}%). ${who}`}
      {charge.isError && ` ${charge.error instanceof ApiError ? charge.error.message : 'Charging failed.'}`}
    </Alert>
  )
}
