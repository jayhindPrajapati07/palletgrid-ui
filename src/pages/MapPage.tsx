import AddIcon from '@mui/icons-material/Add'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import Paper from '@mui/material/Paper'
import Snackbar from '@mui/material/Snackbar'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiError, api } from '../api/client'
import type { LocationCell } from '../api/types'
import { can, useAuth } from '../auth/AuthContext'
import LoadDialog from '../components/LoadDialog'
import ShuttleMarker from '../components/ShuttleMarker'
import WarehouseGrid, { MapLegend } from '../components/WarehouseGrid'
import { formatDateTime } from '../format'
import { shortestRoute } from '../route'
import { POLL_INTERVAL_MS } from '../theme'

type Notice = { severity: 'success' | 'error'; text: string }

/** One shuttle trip being shown on the map after the user's own load or unload. */
interface Movement {
  id: number
  kind: 'load' | 'unload'
  /** Cells in travel order: A1 -> location for a load, location -> A1 for an unload. */
  path: string[]
  throughOccupied: boolean
}

/** Codes of the cells whose pallet differs from the previous refresh. */
function useChangedCodes(locations: LocationCell[] | undefined): string[] {
  const previous = useRef<Map<string, number | null> | null>(null)
  const [changed, setChanged] = useState<string[]>([])

  useEffect(() => {
    if (!locations) return
    const current = new Map(locations.map((cell) => [cell.code, cell.pallet?.id ?? null]))
    const before = previous.current
    previous.current = current
    if (!before) return // first load: nothing to compare with
    const codes = [...current.keys()].filter((code) => before.get(code) !== current.get(code))
    if (codes.length > 0) setChanged(codes)
  }, [locations])

  return changed
}

export default function MapPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canOperate = can.operateStock(user!.role)

  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [confirmUnload, setConfirmUnload] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [movement, setMovement] = useState<Movement | null>(null)
  const clearMovement = useCallback(() => setMovement(null), [])

  // Polling keeps the map in step with changes made in other sessions.
  const locationsQuery = useQuery({
    queryKey: ['locations'],
    queryFn: api.locations,
    refetchInterval: POLL_INTERVAL_MS,
  })
  const refreshMap = () => queryClient.invalidateQueries({ queryKey: ['locations'] })
  const changedCodes = useChangedCodes(locationsQuery.data)

  // Show the shuttle's shortest route for a load or unload that has just been saved.
  const showMovement = (kind: Movement['kind'], code: string) => {
    const occupied = (locationsQuery.data ?? []).filter((cell) => cell.pallet).map((cell) => cell.code)
    const route = shortestRoute(code, occupied)
    const path = kind === 'load' ? route.path : [...route.path].reverse()
    setMovement({ id: Date.now(), kind, path, throughOccupied: route.throughOccupied })
  }

  const unload = useMutation({
    mutationFn: api.unloadPallet,
    onSuccess: (pallet) => {
      setNotice({ severity: 'success', text: `Pallet ${pallet.pallet_number} unloaded from ${pallet.location}.` })
      showMovement('unload', pallet.location)
    },
    onError: (error) =>
      setNotice({ severity: 'error', text: error instanceof ApiError ? error.message : 'Unload failed.' }),
    // Success or failure, show what the warehouse really looks like now.
    onSettled: () => {
      setConfirmUnload(false)
      return refreshMap()
    },
  })

  if (locationsQuery.isPending) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Loading map" />
      </Box>
    )
  }
  if (locationsQuery.isError && !locationsQuery.data) {
    return <Alert severity="error">Could not load the warehouse map. {locationsQuery.error.message}</Alert>
  }

  const locations = locationsQuery.data ?? []
  const storage = locations.filter((cell) => !cell.is_transfer_point)
  const freeCodes = storage.filter((cell) => !cell.pallet).map((cell) => cell.code)
  const occupiedCount = storage.length - freeCodes.length
  const selected = locations.find((cell) => cell.code === selectedCode) ?? null

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <div>
          <Typography variant="h5" component="h2">
            Warehouse map
          </Typography>
          <Typography color="text.secondary" data-testid="occupancy-summary">
            {occupiedCount} occupied · {freeCodes.length} free of {storage.length} storage locations
          </Typography>
        </div>
        {canOperate && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setLoadOpen(true)}>
            Load
          </Button>
        )}
      </Stack>

      {locationsQuery.isError && (
        <Alert severity="warning">Live updates are failing; the map may be out of date.</Alert>
      )}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 620px) minmax(260px, 1fr)' } }}>
        <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
          <Stack spacing={2}>
            <WarehouseGrid
              locations={locations}
              selectedCode={selectedCode}
              onSelect={setSelectedCode}
              routeCodes={movement?.path}
              changedCodes={changedCodes}
            >
              {movement && <ShuttleMarker key={movement.id} path={movement.path} onDone={clearMovement} />}
            </WarehouseGrid>
            <MapLegend />
            {movement && (
              <Typography variant="body2" role="status" data-testid="route-info">
                <strong>{movement.kind === 'load' ? 'Load' : 'Unload'} route:</strong> {movement.path.join(' → ')} (
                {movement.path.length - 1} {movement.path.length === 2 ? 'step' : 'steps'})
                {movement.throughOccupied
                  ? '. No free route exists, so the direct route through occupied locations is shown.'
                  : ', the shortest route around occupied locations.'}
              </Typography>
            )}
          </Stack>
        </Paper>

        <Paper sx={{ p: 2, alignSelf: 'start' }} data-testid="location-details" aria-live="polite">
          <LocationDetails
            cell={selected}
            canOperate={canOperate}
            onLoadHere={() => setLoadOpen(true)}
            onUnload={() => setConfirmUnload(true)}
          />
        </Paper>
      </Box>

      {loadOpen && (
        <LoadDialog
          freeCodes={freeCodes}
          initialLocation={selectedCode}
          onClose={() => setLoadOpen(false)}
          onConflict={refreshMap}
          onLoaded={(pallet) => {
            setLoadOpen(false)
            setSelectedCode(pallet.location)
            setNotice({ severity: 'success', text: `Pallet ${pallet.pallet_number} loaded to ${pallet.location}.` })
            showMovement('load', pallet.location)
            return refreshMap()
          }}
        />
      )}

      <Dialog open={confirmUnload && !!selected?.pallet} onClose={() => setConfirmUnload(false)}>
        <DialogTitle>Unload {selected?.code}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Pallet {selected?.pallet?.pallet_number} will be returned to A1 and leave warehouse stock. This cannot be
            undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmUnload(false)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            disabled={unload.isPending}
            onClick={() => selected && unload.mutate(selected.code)}
          >
            Confirm unload
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!notice}
        autoHideDuration={6000}
        onClose={(_, reason) => reason !== 'clickaway' && setNotice(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={notice?.severity} variant="filled" onClose={() => setNotice(null)} data-testid="notice">
          {notice?.text}
        </Alert>
      </Snackbar>
    </Stack>
  )
}

interface DetailsProps {
  cell: LocationCell | null
  canOperate: boolean
  onLoadHere: () => void
  onUnload: () => void
}

function LocationDetails({ cell, canOperate, onLoadHere, onUnload }: DetailsProps) {
  if (!cell) {
    return <Typography color="text.secondary">Select a location on the map to see its details.</Typography>
  }

  if (cell.is_transfer_point) {
    return (
      <Stack spacing={1}>
        <Typography variant="h6" component="h3">
          {cell.code} · Transfer point
        </Typography>
        <Typography color="text.secondary">
          Pallets enter and leave the warehouse here. Nothing is stored at A1.
        </Typography>
      </Stack>
    )
  }

  if (!cell.pallet) {
    return (
      <Stack spacing={1.5}>
        <Typography variant="h6" component="h3">
          {cell.code} · Free
        </Typography>
        <Typography color="text.secondary">This storage location is empty.</Typography>
        {canOperate && (
          <Button variant="outlined" onClick={onLoadHere} sx={{ alignSelf: 'start' }}>
            Load a pallet here
          </Button>
        )}
      </Stack>
    )
  }

  const pallet = cell.pallet
  const rows: [string, string][] = [
    ['Pallet number', pallet.pallet_number],
    ['Barcode', pallet.barcode],
    ['Item', pallet.product_name],
    ['Quantity', pallet.quantity.toLocaleString()],
    ['Loaded', formatDateTime(pallet.loaded_at)],
    ['Loaded by', pallet.loaded_by],
  ]
  return (
    <Stack spacing={1.5}>
      <Typography variant="h6" component="h3">
        {cell.code} · Occupied
      </Typography>
      <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.75, m: 0 }}>
        {rows.map(([label, value]) => [
          <Typography key={label} component="dt" variant="body2" color="text.secondary">
            {label}
          </Typography>,
          <Typography key={label + '-value'} component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>
            {value}
          </Typography>,
        ])}
      </Box>
      {canOperate && (
        <Button variant="contained" color="error" onClick={onUnload} sx={{ alignSelf: 'start' }}>
          Unload
        </Button>
      )}
    </Stack>
  )
}
