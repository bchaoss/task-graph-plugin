import { expect, test } from '@playwright/test'

test('renders the graph and confirms a node selection', async ({ page }) => {
  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  await expect(page.getByRole('heading', { name: 'Prepare a project for release' })).toBeVisible()

  const node = page.getByRole('button', {
    name: 'Prepare the application, open step actions',
  })
  await expect(node).toBeVisible()
  await node.click()
  await expect(node.locator('article')).toHaveClass(/is-selected/)

  const confirmButton = page.getByRole('button', { name: 'Confirm selection' })
  await expect(confirmButton).toBeEnabled()
  await confirmButton.click()

  await expect(page.getByTestId('confirmation-status')).toHaveText('1 selected')
})
