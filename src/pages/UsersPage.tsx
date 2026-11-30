import PersonAddIcon from '@mui/icons-material/PersonAdd'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Paper from '@mui/material/Paper'
import Snackbar from '@mui/material/Snackbar'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { ApiError, api } from '../api/client'
import type { Role, User } from '../api/types'

type Notice = { severity: 'success' | 'error'; text: string }
type AssignableRole = Exclude<Role, 'admin'>

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : 'The request failed.')

export default function UsersPage() {
  const queryClient = useQueryClient()
  const usersQuery = useQuery({ queryKey: ['users'], queryFn: api.users })
  const [createOpen, setCreateOpen] = useState(false)
  const [passwordUser, setPasswordUser] = useState<User | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users'] })

  const update = useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: { role?: Role; is_active?: boolean } }) =>
      api.updateUser(id, changes),
    onSuccess: (user) => setNotice({ severity: 'success', text: `Updated ${user.username}.` }),
    onError: (error) => setNotice({ severity: 'error', text: errorText(error) }),
    onSettled: refresh,
  })

  if (usersQuery.isPending) return <CircularProgress aria-label="Loading users" />
  if (!usersQuery.data) return <Alert severity="error">Could not load users. {usersQuery.error?.message}</Alert>

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5" component="h2">
          Users
        </Typography>
        <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => setCreateOpen(true)}>
          New user
        </Button>
      </Stack>

      <Paper>
        <TableContainer>
          {/* On narrow screens the table scrolls sideways inside its card. */}
          <Table size="small" data-testid="users-table" sx={{ minWidth: 620 }}>
            <TableHead>
              <TableRow>
                <TableCell>Username</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Access</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {usersQuery.data.map((user) => {
                const locked = user.role === 'admin' // admin accounts are not editable in the app
                return (
                  <TableRow key={user.id} data-testid={`user-row-${user.username}`}>
                    <TableCell sx={{ fontWeight: 600 }}>{user.username}</TableCell>
                    <TableCell>
                      {locked ? (
                        'Admin'
                      ) : (
                        <TextField
                          select
                          size="small"
                          variant="standard"
                          value={user.role}
                          onChange={(e) => update.mutate({ id: user.id, changes: { role: e.target.value as Role } })}
                          sx={{ minWidth: 120 }}
                          slotProps={{ select: { native: true }, htmlInput: { 'aria-label': `Role for ${user.username}` } }}
                        >
                          <option value="auditor">Auditor</option>
                          <option value="technician">Technician</option>
                        </TextField>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={user.is_active ? 'Active' : 'Removed'}
                        color={user.is_active ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {locked ? (
                        <Typography variant="caption" color="text.secondary">
                          Managed outside the app
                        </Typography>
                      ) : (
                        <>
                          <Button size="small" onClick={() => setPasswordUser(user)}>
                            Reset password
                          </Button>
                          <Button
                            size="small"
                            color={user.is_active ? 'error' : 'primary'}
                            onClick={() => update.mutate({ id: user.id, changes: { is_active: !user.is_active } })}
                          >
                            {user.is_active ? 'Remove access' : 'Restore access'}
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {createOpen && (
        <CreateUserDialog
          onClose={() => setCreateOpen(false)}
          onCreated={(user) => {
            setCreateOpen(false)
            setNotice({ severity: 'success', text: `Created ${user.username}.` })
            return refresh()
          }}
        />
      )}
      {passwordUser && (
        <PasswordDialog
          user={passwordUser}
          onClose={() => setPasswordUser(null)}
          onDone={() => {
            setNotice({ severity: 'success', text: `Password reset for ${passwordUser.username}.` })
            setPasswordUser(null)
          }}
        />
      )}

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

function CreateUserDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (user: User) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<AssignableRole>('technician')
  const mutation = useMutation({ mutationFn: api.createUser, onSuccess: onCreated })
  const fieldErrors = mutation.error instanceof ApiError ? mutation.error.fieldErrors : {}

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate({ username: username.trim(), password, role })
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="create-user-title">
      <form onSubmit={handleSubmit}>
        <DialogTitle id="create-user-title">New user</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {mutation.isError && (
              <Alert severity="error" data-testid="user-form-error">
                {errorText(mutation.error)}
              </Alert>
            )}
            <TextField
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={!!fieldErrors.username}
              helperText={fieldErrors.username}
              autoFocus
              required
            />
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!fieldErrors.password}
              helperText={fieldErrors.password || 'At least 8 characters, not a common password'}
              autoComplete="new-password"
              required
            />
            <TextField
              label="Role"
              select
              value={role}
              onChange={(e) => setRole(e.target.value as AssignableRole)}
              slotProps={{ select: { native: true } }}
            >
              <option value="technician">Technician</option>
              <option value="auditor">Auditor</option>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            Create user
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

function PasswordDialog({ user, onClose, onDone }: { user: User; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const mutation = useMutation({
    mutationFn: () => api.setPassword(user.id, password),
    onSuccess: onDone,
  })
  const fieldError = mutation.error instanceof ApiError ? mutation.error.fieldErrors.password : undefined

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate()
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="password-title">
      <form onSubmit={handleSubmit}>
        <DialogTitle id="password-title">Reset password for {user.username}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {mutation.isError && !fieldError && <Alert severity="error">{errorText(mutation.error)}</Alert>}
            <TextField
              label="New password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!fieldError}
              helperText={fieldError || 'The user is signed out everywhere and must use the new password.'}
              autoComplete="new-password"
              autoFocus
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            Set password
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
