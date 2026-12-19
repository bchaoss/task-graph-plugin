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

test('renders dependency edges between nodes', async ({ page }) => {
  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  const edges = page.locator('.vue-flow__edge')

  await expect(page.locator('.vue-flow__node')).toHaveCount(3)
  await expect(edges).toHaveCount(2)

  await expect(edges.nth(0).locator('path').first()).toHaveAttribute('d', /\S+/)
  await expect(edges.nth(1).locator('path').first()).toHaveAttribute('d', /\S+/)
})


test('selects both endpoint nodes when a dependency edge is clicked', async ({ page }) => {
  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  const prepare = page.getByRole('button', {
    name: 'Prepare the application, open step actions',
  })
  const build = page.getByRole('button', {
    name: 'Build the application, open step actions',
  })
  const release = page.getByRole('button', {
    name: 'Release the application, open step actions',
  })

  await page.locator('.vue-flow__edge').first().locator('.vue-flow__edge-interaction').click({ force: true })

  await expect(prepare).toHaveAttribute('aria-pressed', 'true')
  await expect(build).toHaveAttribute('aria-pressed', 'true')
  await expect(release).toHaveAttribute('aria-pressed', 'false')

  await page.getByRole('button', { name: 'Confirm selection' }).click()
  await expect(page.getByTestId('confirmation-status')).toHaveText('2 selected')
})
