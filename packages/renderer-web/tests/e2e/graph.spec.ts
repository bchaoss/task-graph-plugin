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

test('pans and zooms the graph canvas', async ({ page }) => {
  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  const canvas = page.locator('.tg-canvas')
  const viewport = page.locator('.vue-flow__viewport')
  await expect(viewport).toBeVisible()

  const bounds = await canvas.boundingBox()
  if (!bounds)
    throw new Error('Graph canvas is not measurable')

  const initialTransform = await viewport.evaluate(element => getComputedStyle(element).transform)
  await page.mouse.move(bounds.x + 12, bounds.y + 12)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 72, bounds.y + 52, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => viewport.evaluate(element => getComputedStyle(element).transform))
    .not
    .toBe(initialTransform)

  const pannedTransform = await viewport.evaluate(element => getComputedStyle(element).transform)
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.wheel(0, -500)
  await expect.poll(() => viewport.evaluate(element => getComputedStyle(element).transform))
    .not
    .toBe(pannedTransform)
})

test('runs all node context-menu actions', async ({ page }) => {
  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  const node = page.getByRole('button', {
    name: 'Prepare the application, open step actions',
  })

  await node.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Compare related steps' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText('No other related steps at this level.')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()

  await node.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Break down this step' }).click()
  await expect(page.getByTestId('node-action-status')).toHaveText('expand:prepare')

  await node.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Reference this step' }).click()
  await expect(page.getByTestId('node-action-status')).toHaveText('reference:prepare')
})
