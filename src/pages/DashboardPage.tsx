import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import { formatDateTime, formatDay } from '../format'
import { POLL_INTERVAL_MS, cellColors } from '../theme'

export default function DashboardPage() {
  const { data, isPending, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    refetchInterval: POLL_INTERVAL_MS,
  })

  if (isPending) return <CircularProgress aria-label="Loading dashboard" />
  if (!data) return <Alert severity="error">Could not load the dashboard. {error?.message}</Alert>

  const { current, history, pallets, recent_activity: activity } = data
  const chartData = history.map((day) => ({ ...day, label: formatDay(day.date) }))
  const stats = [
    { label: 'Occupied locations', value: current.occupied, testId: 'stat-occupied' },
    { label: 'Free locations', value: current.free, testId: 'stat-free' },
    { label: 'Occupancy', value: `${current.occupancy_percent}%`, testId: 'stat-percent' },
    { label: 'Units in stock', value: current.total_quantity.toLocaleString(), testId: 'stat-units' },
  ]

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h2">
        Auditor dashboard
      </Typography>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
        {stats.map((stat) => (
          <Paper key={stat.label} sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              {stat.label}
            </Typography>
            <Typography variant="h4" component="p" sx={{ fontWeight: 700 }} data-testid={stat.testId}>
              {stat.value}
            </Typography>
          </Paper>
        ))}
      </Box>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h3">
          Occupancy over the past 7 days
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Each bar is the number of occupied and free storage locations (of {current.capacity}) at the end of that day
          ({data.time_zone} time). Today is still in progress and shows the current state.
        </Typography>
        <Box sx={{ height: 300 }} data-testid="occupancy-chart" role="img" aria-label="Stacked bar chart of occupied and free storage locations for the past seven days. The same values are in the table below.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" />
              <YAxis domain={[0, current.capacity]} allowDecimals={false} />
              <Tooltip />
              <Legend />
              {/* Animation is off: the page re-fetches every few seconds and bars must not re-grow each time. */}
              <Bar dataKey="occupied" name="Occupied" stackId="capacity" fill={cellColors.occupied.border} isAnimationActive={false} />
              <Bar dataKey="free" name="Free" stackId="capacity" fill={cellColors.free.border} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Box>
        <TableContainer>
          <Table size="small" aria-label="Daily occupancy values" data-testid="history-table">
            <TableHead>
              <TableRow>
                <TableCell>Day</TableCell>
                <TableCell align="right">Occupied</TableCell>
                <TableCell align="right">Free</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {history.map((day) => (
                <TableRow key={day.date}>
                  <TableCell>{formatDay(day.date)}</TableCell>
                  <TableCell align="right">{day.occupied}</TableCell>
                  <TableCell align="right">{day.free}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
          Pallets in stock ({pallets.length})
        </Typography>
        <TableContainer>
          <Table size="small" data-testid="stock-table">
            <TableHead>
              <TableRow>
                <TableCell>Location</TableCell>
                <TableCell>Pallet</TableCell>
                <TableCell>Barcode</TableCell>
                <TableCell>Item</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Loaded</TableCell>
                <TableCell>By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {pallets.map((pallet) => (
                <TableRow key={pallet.id}>
                  <TableCell sx={{ fontWeight: 700 }}>{pallet.location}</TableCell>
                  <TableCell>{pallet.pallet_number}</TableCell>
                  <TableCell>{pallet.barcode}</TableCell>
                  <TableCell>{pallet.product_name}</TableCell>
                  <TableCell align="right">{pallet.quantity.toLocaleString()}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(pallet.loaded_at)}</TableCell>
                  <TableCell>{pallet.loaded_by}</TableCell>
                </TableRow>
              ))}
              {pallets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>The warehouse is empty.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
          Recent activity
        </Typography>
        <TableContainer>
          <Table size="small" data-testid="activity-table">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Pallet</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {activity.map((event) => (
                <TableRow key={`${event.type}-${event.pallet_number}-${event.at}`}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(event.at)}</TableCell>
                  <TableCell>{event.type === 'load' ? 'Loaded' : 'Unloaded'}</TableCell>
                  <TableCell>{event.pallet_number}</TableCell>
                  <TableCell>{event.location}</TableCell>
                  <TableCell>{event.by ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Stack>
  )
}
