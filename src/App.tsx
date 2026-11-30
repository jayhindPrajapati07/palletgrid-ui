import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import type { Role } from './api/types'
import { can, useAuth } from './auth/AuthContext'
import Layout from './components/Layout'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import MapPage from './pages/MapPage'
import ShuttlePage from './pages/ShuttlePage'
import UsersPage from './pages/UsersPage'

/** Shows the page only if the role is allowed; the API enforces the same rule. */
function RequireRole({ allowed, children }: { allowed: (role: Role) => boolean; children: ReactNode }) {
  const { user } = useAuth()
  if (!user || !allowed(user.role)) {
    return <Alert severity="error">You do not have access to this page.</Alert>
  }
  return children
}

export default function App() {
  const { user } = useAuth()

  if (user === undefined) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    )
  }

  if (user === null) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<MapPage />} />
        <Route path="/shuttle" element={<ShuttlePage />} />
        <Route
          path="/dashboard"
          element={
            <RequireRole allowed={can.viewDashboard}>
              <DashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/users"
          element={
            <RequireRole allowed={can.manageUsers}>
              <UsersPage />
            </RequireRole>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
