import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { api } from '../api/client'
import { can, useAuth } from '../auth/AuthContext'
import { POLL_INTERVAL_MS } from '../theme'

/**
 * Popup shown on the map when the shuttle battery is drained (0%): load and
 * unload are stopped, and the user is sent to the Shuttle page to charge.
 *
 * Closing it hides it for this drain only. The shuttle's `updated_at` changes
 * whenever the battery changes, so if the battery is charged and drained
 * again the popup comes back.
 */
export default function BatteryEmptyDialog() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [dismissedAt, setDismissedAt] = useState<string | null>(null)
  const { data: shuttle } = useQuery({ queryKey: ['shuttle'], queryFn: api.shuttle, refetchInterval: POLL_INTERVAL_MS })

  const open = !!shuttle?.battery_empty && shuttle.updated_at !== dismissedAt
  const canCharge = can.operateStock(user!.role)

  return (
    <Dialog open={open} onClose={() => setDismissedAt(shuttle!.updated_at)} aria-labelledby="battery-empty-title">
      <DialogTitle id="battery-empty-title">Shuttle battery drained</DialogTitle>
      <DialogContent>
        <DialogContentText data-testid="battery-empty-text">
          The shuttle battery is at 0%. Loading and unloading are stopped until it is charged.{' '}
          {canCharge
            ? 'Go to the Shuttle page to charge it.'
            : 'A technician or admin needs to charge it on the Shuttle page.'}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setDismissedAt(shuttle!.updated_at)}>Close</Button>
        <Button variant="contained" onClick={() => navigate('/shuttle')}>
          Go to shuttle
        </Button>
      </DialogActions>
    </Dialog>
  )
}
