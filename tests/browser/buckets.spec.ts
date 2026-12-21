import { expect, test } from '@playwright/test'

test('group expenses by dragging, file them in several from the detail page and delete the bucket', async ({
  page,
  context
}, testInfo) => {
  await context.addCookies([
    {
      name: 'next-auth.session-token',
      value: 'browser-session-owner',
      url: 'http://127.0.0.1:3100'
    }
  ])
  // Below the xl breakpoint the sidebar is collapsed until a drag opens it.
  await page.setViewportSize({ width: 1100, height: 800 })
  await page.goto('/dashboard/loans')
  const sidebar = page.locator('aside').first()
  for (const name of ['Furniture', 'Streaming']) {
    await sidebar.getByRole('button', { name: 'New bucket' }).click()
    await page.getByLabel('Name', { exact: true }).fill(name)
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(sidebar.getByRole('link', { name })).toBeVisible()
  }

  const furniture = sidebar.getByRole('link', { name: 'Furniture' })
  const row = page.getByRole('link', { name: /Private owner loan/ })
  await page.mouse.move(700, 20)
  await expect(sidebar).toHaveCSS('width', '80px')
  await row.hover()
  await page.mouse.down()
  await page.mouse.move(600, 500, { steps: 5 })
  await expect(sidebar).toHaveCSS('width', '224px')
  await furniture.hover()
  await furniture.hover()
  await expect(furniture).toHaveCSS(
    'box-shadow',
    /rgb\(42, 164, 94\) 0px 0px 0px 2px inset/
  )
  await page.screenshot({ path: testInfo.outputPath('dragging.png') })
  await page.mouse.up()
  await expect(page.getByText('Added to Furniture')).toBeVisible()

  await furniture.click()
  await expect(
    page.getByRole('heading', { name: 'Furniture', level: 1 })
  ).toBeVisible()
  await expect(row).toBeVisible()
  await page.mouse.move(700, 20)
  await page.screenshot({ path: testInfo.outputPath('bucket.png') })

  await page.goto('/dashboard/subscriptions/browser-sub')
  const picker = page.getByRole('button', { name: 'Buckets' })
  await picker.click()
  for (const name of ['Furniture', 'Streaming']) {
    const option = page.getByRole('menuitemcheckbox', { name })
    await option.click()
    await expect(option).toBeChecked()
  }
  await page.screenshot({ path: testInfo.outputPath('detail.png') })
  await page.keyboard.press('Escape')
  await expect(picker).toHaveText('2 buckets')
  await furniture.click()
  const sub = page.getByRole('link', { name: /Fixture streaming/ })
  await expect(sub).toBeVisible()
  await page
    .getByRole('button', { name: 'Remove Private owner loan from bucket' })
    .click()
  await expect(row).toHaveCount(0)
  await expect(sub).toBeVisible()
  // 12.50 € a month from a subscription that is not shared.
  await expect(page.getByRole('heading', { name: '150,00 €' })).toBeVisible()
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your buckets' })
  ).toBeVisible()
  const listed = page.locator('section').getByRole('link', {
    name: /Furniture.*150,00 €/
  })
  await expect(listed).toContainText('1 subscription')
  await listed.click()
  await expect(sub).toBeVisible()

  await page.setViewportSize({ width: 390, height: 800 })
  await page.screenshot({ path: testInfo.outputPath('mobile.png') })
  await page.setViewportSize({ width: 1400, height: 800 })
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.screenshot({ path: testInfo.outputPath('delete.png') })
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.waitForURL('**/dashboard/buckets')
  await expect(furniture).toHaveCount(0)
  await page.goto('/dashboard/subscriptions/browser-sub')
  // Deleting one bucket leaves the other assignment in place.
  await expect(picker).toHaveText('Streaming')
  await picker.click()
  await page.getByRole('menuitemcheckbox', { name: 'Streaming' }).click()
  await page.keyboard.press('Escape')
  await expect(picker).toHaveText('No bucket')
})
