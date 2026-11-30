import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    primary: { main: '#1f3a5f' },
    background: { default: '#f4f6f8' },
  },
  shape: { borderRadius: 10 },
  typography: {
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
})

// Map colours required by the brief: green = free, red = occupied.
// Each state also has its own text label and icon, so colour is never the only cue.
export const cellColors = {
  free: { background: '#e3f4e4', border: '#2e7d32', text: '#1b5e20' },
  occupied: { background: '#fde4e4', border: '#c62828', text: '#8e1b1b' },
  transfer: { background: '#e6ecf5', border: '#1f3a5f', text: '#1f3a5f' },
}

/** How often live pages re-fetch, comfortably inside the 5-second requirement. */
export const POLL_INTERVAL_MS = 3000
