// Changes made in another session must appear within five seconds, without a reload.

import { cellLocator, expect, fillLoadDialog, newPallet, signInAs, test } from './helpers'

const WITHIN_FIVE_SECONDS = { timeout: 5_000 }

test("an auditor's open map follows a technician's load and unload", async ({ browser, api }) => {
  const [code] = await api.freeLocations(1)
  const pallet = newPallet()

  // Two independent browser sessions.
  const auditorPage = await (await browser.newContext()).newPage()
  const technicianPage = await (await browser.newContext()).newPage()
  await signInAs(auditorPage, 'auditor')
  await signInAs(technicianPage, 'technician')
  await expect(cellLocator(auditorPage, code)).toHaveAttribute('data-state', 'free')

  // The technician loads through the UI...
  await technicianPage.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(technicianPage, pallet, code)
  await technicianPage.getByRole('dialog').getByRole('button', { name: 'Load pallet' }).click()
  await expect(technicianPage.getByTestId('notice')).toContainText('loaded')

  // ...and the auditor, who has not touched the page, sees it.
  await expect(cellLocator(auditorPage, code)).toHaveAttribute('data-state', 'occupied', WITHIN_FIVE_SECONDS)
  await cellLocator(auditorPage, code).click()
  await expect(auditorPage.getByTestId('location-details')).toContainText(pallet.pallet_number)

  // The same in reverse for unload.
  await technicianPage.getByTestId('location-details').getByRole('button', { name: 'Unload' }).click()
  await technicianPage.getByRole('button', { name: 'Confirm unload' }).click()
  await expect(technicianPage.getByTestId('notice')).toContainText('unloaded')
  await expect(cellLocator(auditorPage, code)).toHaveAttribute('data-state', 'free', WITHIN_FIVE_SECONDS)

  await auditorPage.context().close()
  await technicianPage.context().close()
})

test('the Load dialog warns when another session takes the chosen destination', async ({ page, api }) => {
  const [code] = await api.freeLocations(1)

  await signInAs(page, 'technician')
  await page.getByRole('button', { name: 'Load', exact: true }).click()
  await fillLoadDialog(page, newPallet(), code)

  // Someone else fills the location while the dialog is still open.
  expect((await api.load(newPallet(), code)).status()).toBe(201)

  await expect(page.getByRole('dialog')).toContainText(`${code} is no longer free`, WITHIN_FIVE_SECONDS)
})
