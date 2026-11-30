import LogoutIcon from '@mui/icons-material/Logout'
import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Container from '@mui/material/Container'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { can, useAuth } from '../auth/AuthContext'

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  if (!user) return null

  // Only show the pages this role can use.
  const pages = [
    { path: '/', label: 'Map', visible: true },
    { path: '/shuttle', label: 'Shuttle', visible: true },
    { path: '/dashboard', label: 'Dashboard', visible: can.viewDashboard(user.role) },
    { path: '/users', label: 'Users', visible: can.manageUsers(user.role) },
  ].filter((page) => page.visible)
  const currentTab = pages.some((page) => page.path === pathname) ? pathname : false

  return (
    <Box sx={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 1 }}>
          <Typography variant="h6" component="h1" sx={{ flexGrow: 1 }} noWrap>
            PalletGrid
          </Typography>
          <Typography variant="body2" data-testid="current-user" sx={{ textAlign: 'right', lineHeight: 1.2 }}>
            {user.username}
            <Box component="span" sx={{ display: 'block', opacity: 0.8, textTransform: 'capitalize' }}>
              {user.role}
            </Box>
          </Typography>
          <Button color="inherit" onClick={logout} startIcon={<LogoutIcon />}>
            Log out
          </Button>
        </Toolbar>
        <Box component="nav" aria-label="Main navigation">
          <Tabs
            value={currentTab}
            variant="scrollable"
            scrollButtons={false}
            textColor="inherit"
            indicatorColor="secondary"
          >
            {pages.map((page) => (
              <Tab
                key={page.path}
                label={page.label}
                value={page.path}
                component={Link}
                to={page.path}
                sx={{ minWidth: { xs: 0, sm: 90 }, px: { xs: 1.5, sm: 2 } }}
              />
            ))}
          </Tabs>
        </Box>
      </AppBar>
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 2, sm: 3 }, flexGrow: 1 }}>
        {children}
      </Container>
    </Box>
  )
}
