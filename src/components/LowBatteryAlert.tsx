import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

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
 * Shown while the shuttle battery is under 10%. Technicians and admins get a
 * Charge button; auditors are told who can charge it. Renders nothing otherwise.
 */
export default function LowBatteryAlert() {
  const { user } = useAuth()
  const charge = useChargeShuttle()
  const { data: shuttle } = useQuery({ queryKey: ['shuttle'], queryFn: api.shuttle, refetchInterval: POLL_INTERVAL_MS })

  if (!shuttle?.low_battery) return null
  const canCharge = can.operateStock(user!.role)

  return (
    <Alert
      severity="warning"
      data-testid="low-battery-alert"
      action={
        canCharge && (
          <Button color="inherit" size="small" disabled={charge.isPending} onClick={() => charge.mutate()}>
            Charge shuttle
          </Button>
        )
      }
    >
      Shuttle battery is low ({shuttle.battery_percent}%).{' '}
      {canCharge ? 'Please charge the shuttle.' : 'A technician or admin needs to charge it.'}
      {charge.isError && ` ${charge.error instanceof ApiError ? charge.error.message : 'Charging failed.'}`}
    </Alert>
  )
}
