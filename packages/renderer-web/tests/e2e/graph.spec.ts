import { expect, test } from '@playwright/test'

test('renders the graph and confirms a node selection', async ({ page }) => {
  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  await expect(page.getByRole('heading', { name: 'Prepare a project for release' })).toBeVisible()

  const node = page.locator('.tg-node')
  await expect(node).toContainText('Prepare the application')
  await node.click()
  await expect(node).toHaveClass(/is-selected/)

  const confirmButton = page.locator('.tg-confirm-button').first()
  await expect(confirmButton).toBeEnabled()
  await confirmButton.click()

  await expect(page.getByTestId('confirmation-status')).toHaveText('1 selected')
})
