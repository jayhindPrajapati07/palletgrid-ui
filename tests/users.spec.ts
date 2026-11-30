// Admin user administration: create, change role, reset password, remove access.
//
// Users are never deleted (history refers to them), so each run creates one
// uniquely named account and leaves it with access removed.

import { expect, signIn, signInAs, test } from './helpers'

test('admin manages the full life of a user account', async ({ page, browser, api }) => {
  const username = `e2e_user_${Date.now().toString(36)}`
  const firstPassword = `First-${Date.now()}-pw`
  const secondPassword = `Second-${Date.now()}-pw`

  /** Try to sign in as the new user in a separate browser session. */
  async function tryLogin(password: string) {
    const context = await browser.newContext()
    const userPage = await context.newPage()
    await signIn(userPage, username, password)
    return { context, userPage }
  }

  await signInAs(page, 'admin')
  await page.getByRole('tab', { name: 'Users' }).click()
  const row = page.getByTestId(`user-row-${username}`)

  try {
    // --- Create as technician ---
    await page.getByRole('button', { name: 'New user' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Username').fill(username)
    await dialog.getByLabel('Password').fill(firstPassword)
    await dialog.getByLabel('Role').selectOption('technician')
    await dialog.getByRole('button', { name: 'Create user' }).click()
    await expect(row).toContainText('Active')

    // The new technician can sign in and is offered Load.
    let session = await tryLogin(firstPassword)
    await expect(session.userPage.getByTestId('current-user')).toContainText('technician')
    await expect(session.userPage.getByRole('button', { name: 'Load', exact: true })).toBeVisible()
    await session.context.close()

    // --- Change role to auditor ---
    await row.getByLabel(`Role for ${username}`).selectOption('auditor')
    await expect(page.getByTestId('notice')).toContainText(`Updated ${username}`)
    session = await tryLogin(firstPassword)
    await expect(session.userPage.getByTestId('current-user')).toContainText('auditor')
    await expect(session.userPage.getByRole('button', { name: 'Load', exact: true })).toHaveCount(0)
    await session.context.close()

    // --- Reset password: the old one stops working, the new one works ---
    await row.getByRole('button', { name: 'Reset password' }).click()
    await page.getByRole('dialog').getByLabel('New password').fill(secondPassword)
    await page.getByRole('dialog').getByRole('button', { name: 'Set password' }).click()
    await expect(page.getByTestId('notice')).toContainText(`Password reset for ${username}`)

    session = await tryLogin(firstPassword)
    await expect(session.userPage.getByRole('alert')).toContainText('Invalid username or password')
    await session.context.close()

    session = await tryLogin(secondPassword)
    await expect(session.userPage.getByTestId('warehouse-grid')).toBeVisible()

    // --- Remove access: the session that is still open is cut off... ---
    await row.getByRole('button', { name: 'Remove access' }).click()
    await expect(row).toContainText('Removed')
    await expect(session.userPage).toHaveURL(/\/login$/, { timeout: 5_000 })
    await session.context.close()

    // ...and signing in again is refused.
    session = await tryLogin(secondPassword)
    await expect(session.userPage.getByRole('alert')).toContainText('Invalid username or password')
    await session.context.close()
  } finally {
    // Leave no usable test account behind, even if an assertion above failed.
    const users = await (await api.call('admin', 'GET', '/api/users/')).json()
    const created = users.find((user: { username: string }) => user.username === username)
    if (created?.is_active) await api.call('admin', 'PATCH', `/api/users/${created.id}/`, { is_active: false })
  }
})

test('admin cannot create a user with a weak password or an admin role', async ({ page, api }) => {
  await signInAs(page, 'admin')
  await page.getByRole('tab', { name: 'Users' }).click()
  await page.getByRole('button', { name: 'New user' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Username').fill(`e2e_weak_${Date.now().toString(36)}`)
  await dialog.getByLabel('Password').fill('12345')
  await dialog.getByRole('button', { name: 'Create user' }).click()
  await expect(dialog).toContainText('This password is too short')

  // Only auditor and technician can be assigned; admin is refused by the API.
  await expect(dialog.getByLabel('Role').locator('option')).toHaveText(['Technician', 'Auditor'])
  const response = await api.call('admin', 'POST', '/api/users/', {
    username: `e2e_admin_${Date.now().toString(36)}`,
    password: 'a-Strong-password-42',
    role: 'admin',
  })
  expect(response.status()).toBe(400)
})
