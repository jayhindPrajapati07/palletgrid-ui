// Load and unload through the UI, verified both on screen and through the API.

import { cellLocator, expect, fillLoadDialog, newPallet, readSummary, signInAs, test } from './helpers'

test('technician loads a pallet, inspects it, then unloads it', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)
  const pallet = newPallet()

  await signInAs(page, 'technician')
  const cell = cellLocator(page, code)
  await expect(cell).toHaveAttribute('data-state', 'free')
  await expect(cell).toContainText('Free')
  const before = await readSummary(page)

  // --- Load ---
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(page, pallet, code)
  await page.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()

  await expect(page.getByTestId('notice')).toContainText(`Pallet ${pallet.pallet_number} loaded to ${code}`)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(cell).toHaveAttribute('data-state', 'occupied')
  await expect(cell).toContainText('Occupied') // state is readable without colour
  expect(await readSummary(page)).toEqual({ occupied: before.occupied + 1, free: before.free - 1 })

  // The newly loaded location is selected and shows the pallet's details.
  const details = page.getByTestId('location-details')
  await expect(details).toContainText(pallet.pallet_number)
  await expect(details).toContainText(pallet.barcode)
  await expect(details).toContainText(pallet.product_name)
  await expect(details).toContainText(String(pallet.quantity))

  // The database agrees with the screen.
  expect((await api.cell(code)).pallet).toMatchObject(pallet)

  // --- Unload ---
  await details.getByRole('button', { name: 'Unload' }).click()
  await page.getByRole('button', { name: 'Confirm unload' }).click()

  await expect(page.getByTestId('notice')).toContainText(`Pallet ${pallet.pallet_number} unloaded from ${code}`)
  await expect(cell).toHaveAttribute('data-state', 'free')
  expect(await readSummary(page)).toEqual(before)
  expect((await api.cell(code)).pallet).toBeNull()
})

test('the transfer point A1 is distinct and cannot be a destination', async ({ page, api }) => {
  await signInAs(page, 'technician')
  const a1 = cellLocator(page, 'A1')
  await expect(a1).toHaveAttribute('data-state', 'transfer')
  await expect(a1).toContainText('Transfer')
  await expect(page.getByRole('list', { name: 'Legend' })).toContainText('Transfer point (A1)')

  await page.getByRole('button', { name: 'Load', exact: true }).click()
  const options = await page.getByRole('dialog').getByLabel('Destination').locator('option').allTextContents()
  expect(options).not.toContain('A1')

  // The API refuses A1 even when asked directly.
  const response = await api.load(newPallet(), 'A1')
  expect(response.status()).toBe(400)
  expect(JSON.stringify(await response.json())).toContain('transfer point')
})

test('a pallet number already in the warehouse is refused and nothing changes', async ({ page, api }) => {
  const [occupiedCode, freeCode] = await api.freeLocations(2)
  const existing = newPallet()
  expect((await api.load(existing, occupiedCode)).status()).toBe(201)

  await signInAs(page, 'technician')
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(page, { ...newPallet(), pallet_number: existing.pallet_number }, freeCode)
  await page.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()

  await expect(page.getByTestId('load-error')).toContainText(`Pallet ${existing.pallet_number} is already in the warehouse`)
  await expect(page.getByRole('dialog')).toBeVisible() // the form stays open so it can be corrected
  expect((await api.cell(freeCode)).pallet).toBeNull()
})

test('invalid input is caught in the form and by the API', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)

  await signInAs(page, 'technician')
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(page, { ...newPallet(), quantity: 0 }, code)
  await page.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()
  await expect(page.getByRole('dialog')).toContainText('Quantity must be a whole number of at least 1')

  // The same rule holds when the form is bypassed.
  const response = await api.load({ ...newPallet(), quantity: 0 }, code)
  expect(response.status()).toBe(400)
  expect(await response.json()).toHaveProperty('quantity')
  expect((await api.cell(code)).pallet).toBeNull()
})

test('length and quantity limits are enforced in the form and by the API', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)
  const tooLong = 'B'.repeat(33)

  await signInAs(page, 'technician')
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  const dialog = page.getByRole('dialog')
  // The barcode field cannot hold more than 32 characters: the extra one is dropped.
  await fillLoadDialog(page, { ...newPallet(), barcode: tooLong, quantity: 1_000_001 }, code)
  await expect(dialog.getByLabel('Barcode')).toHaveValue('B'.repeat(32))
  await expect(dialog.getByLabel('Pallet number')).toHaveAttribute('maxlength', '32')

  // An over-large quantity is reported under its field and nothing is loaded.
  await dialog.getByRole('button', { name: 'Load pallet' }).click()
  await expect(dialog).toContainText('Quantity can be at most 1,000,000.')
  expect((await api.cell(code)).pallet).toBeNull()

  // The API applies the same limits when the form is bypassed.
  const response = await api.load({ ...newPallet(), barcode: tooLong }, code)
  expect(response.status()).toBe(400)
  expect((await response.json()).barcode).toEqual(['Barcode can be at most 32 characters.'])
  expect((await api.cell(code)).pallet).toBeNull()
})

test('an occupied location cannot be loaded or double-unloaded', async ({ api }) => {
  const [code] = await api.freeLocations(1)
  const first = newPallet()
  expect((await api.load(first, code)).status()).toBe(201)

  const second = await api.load(newPallet(), code)
  expect(second.status()).toBe(409)
  expect((await second.json()).detail).toContain('already occupied')
  expect((await api.cell(code)).pallet?.pallet_number).toBe(first.pallet_number)

  expect((await api.call('technician', 'POST', `/api/locations/${code}/unload/`)).status()).toBe(200)
  const again = await api.call('technician', 'POST', `/api/locations/${code}/unload/`)
  expect(again.status()).toBe(409)
})
