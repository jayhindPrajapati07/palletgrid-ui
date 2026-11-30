import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { ApiError, api } from '../api/client'
import type { PalletWithTrip } from '../api/types'

const IDENTIFIER = /^[A-Za-z0-9._-]+$/
const IDENTIFIER_HINT = "Letters, digits, '.', '_' or '-' only"

interface Props {
  /** Free storage locations the pallet can go to. */
  freeCodes: string[]
  initialLocation: string | null
  onClose: () => void
  onLoaded: (pallet: PalletWithTrip) => void
  /** Called when the server reports a conflict, so the map can refresh. */
  onConflict: () => void
}

// Input limits. The API enforces the same ones; these give instant feedback.
const MAX_IDENTIFIER_LENGTH = 32 // pallet number and barcode
const MAX_NAME_LENGTH = 120
const MAX_QUANTITY = 1_000_000

/** The Load form. Mounted only while open, so it always starts empty. */
export default function LoadDialog({ freeCodes, initialLocation, onClose, onLoaded, onConflict }: Props) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'))
  const [form, setForm] = useState({
    pallet_number: '',
    barcode: '',
    product_name: '',
    quantity: '',
    location: initialLocation && freeCodes.includes(initialLocation) ? initialLocation : '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  const mutation = useMutation({
    mutationFn: api.loadPallet,
    onSuccess: onLoaded,
    onError: (error) => {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        setFormError(error.message)
        if (error.status === 409) onConflict()
      } else {
        setFormError('Loading failed. Please try again.')
      }
    },
  })

  // The map keeps polling while the dialog is open. If another session fills the
  // chosen location in the meantime, say so instead of letting the submit fail.
  const locationTaken = form.location !== '' && !freeCodes.includes(form.location)
  const takenMessage = `${form.location} is no longer free. Choose another destination.`

  const setField = (name: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [name]: event.target.value }))

  /** Same rules as the API, checked first so the user gets instant feedback. */
  function validate(): Record<string, string> {
    const found: Record<string, string> = {}
    const pallet = form.pallet_number.trim()
    const barcode = form.barcode.trim()
    const name = form.product_name.trim()
    const quantity = form.quantity.trim()

    if (!pallet) found.pallet_number = 'Pallet number is required.'
    else if (!IDENTIFIER.test(pallet)) found.pallet_number = IDENTIFIER_HINT + '.'
    else if (pallet.length > MAX_IDENTIFIER_LENGTH)
      found.pallet_number = `Pallet number can be at most ${MAX_IDENTIFIER_LENGTH} characters.`

    if (!barcode) found.barcode = 'Barcode is required.'
    else if (!IDENTIFIER.test(barcode)) found.barcode = IDENTIFIER_HINT + '.'
    else if (barcode.length > MAX_IDENTIFIER_LENGTH)
      found.barcode = `Barcode can be at most ${MAX_IDENTIFIER_LENGTH} characters.`

    if (!name) found.product_name = 'Item name is required.'
    else if (name.length > MAX_NAME_LENGTH) found.product_name = `Item name can be at most ${MAX_NAME_LENGTH} characters.`

    if (!/^\d+$/.test(quantity) || Number(quantity) < 1) found.quantity = 'Quantity must be a whole number of at least 1.'
    else if (Number(quantity) > MAX_QUANTITY) found.quantity = `Quantity can be at most ${MAX_QUANTITY.toLocaleString()}.`

    if (!form.location) found.location = 'Choose a destination.'
    else if (locationTaken) found.location = takenMessage
    return found
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError('')
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0) return
    mutation.mutate({
      pallet_number: form.pallet_number.trim(),
      barcode: form.barcode.trim(),
      product_name: form.product_name.trim(),
      quantity: Number(form.quantity),
      location: form.location,
    })
  }

  return (
    <Dialog open onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="xs" aria-labelledby="load-title">
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle id="load-title">Load pallet</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {formError && (
              <Alert severity="error" data-testid="load-error">
                {formError}
              </Alert>
            )}
            {freeCodes.length === 0 && <Alert severity="warning">The warehouse is full. Unload a pallet first.</Alert>}
            <TextField
              label="Pallet number"
              value={form.pallet_number}
              onChange={setField('pallet_number')}
              error={!!errors.pallet_number}
              helperText={errors.pallet_number || `${IDENTIFIER_HINT}; up to ${MAX_IDENTIFIER_LENGTH} characters`}
              slotProps={{ htmlInput: { maxLength: MAX_IDENTIFIER_LENGTH } }}
              autoFocus
              required
            />
            <TextField
              label="Barcode"
              value={form.barcode}
              onChange={setField('barcode')}
              error={!!errors.barcode}
              helperText={errors.barcode || `${IDENTIFIER_HINT}; up to ${MAX_IDENTIFIER_LENGTH} characters`}
              slotProps={{ htmlInput: { maxLength: MAX_IDENTIFIER_LENGTH } }}
              required
            />
            <TextField
              label="Item name"
              value={form.product_name}
              onChange={setField('product_name')}
              error={!!errors.product_name}
              helperText={errors.product_name || `Up to ${MAX_NAME_LENGTH} characters`}
              slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
              required
            />
            <TextField
              label="Quantity"
              type="number"
              value={form.quantity}
              onChange={setField('quantity')}
              error={!!errors.quantity}
              helperText={errors.quantity || `Whole number from 1 to ${MAX_QUANTITY.toLocaleString()}`}
              slotProps={{ htmlInput: { min: 1, max: MAX_QUANTITY, step: 1, inputMode: 'numeric' } }}
              required
            />
            <TextField
              label="Destination"
              select
              value={form.location}
              onChange={setField('location')}
              error={!!errors.location || locationTaken}
              helperText={locationTaken ? takenMessage : errors.location || 'Only free storage locations are listed'}
              slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
              required
            >
              <option value="">Select…</option>
              {locationTaken && <option value={form.location}>{form.location} (taken)</option>}
              {freeCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'Loading…' : 'Load pallet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
