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

test('diagnoses node context-menu event and action dispatch', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.goto('/packages/renderer-web/tests/e2e/playground.html')

  const node = page.locator('.tg-node-context').filter({
    has: page.getByText('Prepare the application', { exact: true }),
  })
  await expect(node, 'Stage 1: the context-trigger wrapper must exist').toHaveCount(1)

  await node.evaluate((element) => {
    element.addEventListener('contextmenu', () => {
      element.setAttribute('data-e2e-contextmenu-seen', 'true')
    }, { once: true })
  })
  await node.click({ button: 'right' })

  await expect(node, 'Stage 2: the native contextmenu event must reach MenuContextTrigger')
    .toHaveAttribute('data-e2e-contextmenu-seen', 'true')

  const menu = page.getByRole('menu')
  await expect(menu, 'Stage 3: MenuContextTrigger must open the menu').toBeVisible()
  await expect(menu.getByRole('menuitem'), 'Stage 4: all three menu actions must render')
    .toHaveCount(3)

  await test.step('Compare action reaches the renderer handler', async () => {
    await menu.getByRole('menuitem', { name: 'Compare related steps' }).click()
    await expect(page.getByRole('dialog'), 'Stage 5a: compare must open its dialog').toBeVisible()
    await expect(page.getByText('No other related steps at this level.')).toBeVisible()
    await page.getByRole('button', { name: 'Done' }).click()
  })

  await test.step('Expand action emits the node event', async () => {
    await node.click({ button: 'right' })
    await expect(menu, 'Expand: context menu failed to reopen').toBeVisible()
    await menu.getByRole('menuitem', { name: 'Break down this step' }).click()
    await expect(
      page.getByTestId('node-action-status'),
      'Stage 5b: expand must emit nodeExpand with the selected node ID',
    ).toHaveText('expand:prepare')
  })

  await test.step('Reference action emits the node event', async () => {
    await node.click({ button: 'right' })
    await expect(menu, 'Reference: context menu failed to reopen').toBeVisible()
    await menu.getByRole('menuitem', { name: 'Reference this step' }).click()
    await expect(
      page.getByTestId('node-action-status'),
      'Stage 5c: reference must emit nodeReference with the selected node ID',
    ).toHaveText('reference:prepare')
  })

  expect(pageErrors, 'Browser runtime errors occurred during the diagnostic').toEqual([])
})
