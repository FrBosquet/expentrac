import { expect, test, type Page } from '@playwright/test'

const signIn = (page: Page, role = 'owner') =>
  page.context().addCookies([
    {
      name: 'next-auth.session-token',
      value: `browser-session-${role}`,
      url: 'http://127.0.0.1:3100'
    }
  ])
const day = (date: Date) => date.toISOString().slice(0, 10)

test('a described loan fills in the form and is saved only on submit', async ({
  page
}, testInfo) => {
  await signIn(page)
  let sent: Record<string, string> = {}
  await page.route('**/api/text-entry', async (route) => {
    sent = route.request().postDataJSON()
    await route.fulfill({
      json: {
        kind: 'loan',
        values: {
          name: 'Blender from text',
          vendorId: 'browser-provider',
          fee: '26.67',
          initial: '26.66',
          startDate: '2026-12-29',
          endDate: '2027-02-28'
        },
        notes: ['The first payment goes in Initial and the rest in Fee.']
      }
    })
  })
  await page.goto('/dashboard/loans')
  await page.getByRole('button', { name: 'Describe it' }).click()
  const text = 'I bought a blender, 80 euros in three payments from today'
  await page.getByLabel('What are you paying for?').fill(text)
  await page.screenshot({ path: testInfo.outputPath('describe.png') })
  await page.getByRole('button', { name: 'Continue' }).click()

  const dialog = page.getByRole('dialog', { name: 'New loan' })
  await expect(dialog.getByLabel('Name')).toHaveValue('Blender from text')
  await expect(dialog.getByLabel('Fee')).toHaveValue('26.67')
  await expect(dialog.getByLabel('Initial')).toHaveValue('26.66')
  await expect(dialog.getByLabel('End date')).toHaveValue('2027-02-28')
  await expect(dialog.getByText('Fixture employer').first()).toBeVisible()
  await expect(dialog.getByText(/The first payment goes in/)).toBeVisible()
  expect(sent.text).toBe(text)
  expect(sent.today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await page.screenshot({ path: testInfo.outputPath('draft.png') })

  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/loan') &&
      response.request().method() === 'POST'
  )
  await dialog.getByRole('button', { name: 'Submit' }).click()
  const contract = (await (await saved).json()).data
  expect(contract.feeCents).toBe(2666)
  expect(contract.periods[0].feeCents).toBe(2667)
  await expect(dialog).toBeHidden()
  await page.request.delete(`/api/contract/${contract.id}`)
})

test('a failed reading keeps the text', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/text-entry', (route) =>
    route.fulfill({ status: 422, json: { message: 'Not an expense' } })
  )
  await page.goto('/dashboard/subscriptions')
  await page.getByRole('button', { name: 'Describe it' }).click()
  const field = page.getByLabel('What are you paying for?')
  await field.fill('Hello there')
  await field.press('ControlOrMeta+Enter')
  await expect(
    page.getByRole('dialog').getByText('Not an expense')
  ).toBeVisible()
  await expect(field).toHaveValue('Hello there')
})

test('a described change is shown before it is applied', async ({
  page
}, testInfo) => {
  await signIn(page)
  const created = await page.request.post('/api/subscription', {
    data: { name: 'Text change fixture', fee: '12.50', payday: '14', link: '' }
  })
  expect(created.status()).toBe(201)
  const { id } = (await created.json()).data
  const tomorrow = day(new Date(Date.now() + 86_400_000))
  await page.route(`**/api/text-entry/${id}`, (route) =>
    route.fulfill({
      json: {
        id,
        kind: 'subscription',
        changes: [
          { label: 'Price', before: '12,50 €/month', after: '14,00 €/month' }
        ],
        notes: [],
        price: { date: tomorrow, fee: '14.00' }
      }
    })
  )
  const fees = async () => {
    const list = await (
      await page.request.get('/api/subscription?limit=100')
    ).json()
    return list
      .find((contract: { id: string }) => contract.id === id)
      .periods.map((period: { feeCents: number }) => period.feeCents)
      .sort()
  }
  await page.goto(`/dashboard/subscriptions/${id}`)
  await page.getByRole('button', { name: 'Describe a change' }).click()
  await page
    .getByLabel('What has changed?')
    .fill('It has gone up to 14 euros a month')
  await page.getByRole('button', { name: 'Continue' }).click()
  const dialog = page.getByRole('dialog', { name: 'Confirm the changes' })
  await expect(dialog.getByText('14,00 €/month')).toBeVisible()
  expect(await fees()).toEqual([1250])
  await page.screenshot({ path: testInfo.outputPath('proposal.png') })
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(dialog).toBeHidden()
  expect(await fees()).toEqual([1250, 1400])
  await page.request.delete(`/api/contract/${id}`)
})

test('the dashboard takes a new expense or a change to any of them', async ({
  page
}, testInfo) => {
  await signIn(page)
  const created = await page.request.post('/api/subscription', {
    data: { name: 'Anything fixture', fee: '12.50', payday: '14', link: '' }
  })
  const { id } = (await created.json()).data
  const proposal = {
    id,
    name: 'Anything fixture',
    kind: 'subscription',
    changes: [
      { label: 'Price', before: '12,50 €/month', after: '14,50 €/month' }
    ],
    notes: [],
    price: { date: day(new Date(Date.now() + 86_400_000)), fee: '14.50' }
  }
  let answer: object = {
    action: 'choose',
    wanted: 'fixtures',
    options: [{ id, name: 'Anything fixture', price: '12,50 €/month' }]
  }
  await page.route('**/api/text-entry/read', (route) =>
    route.fulfill({ json: answer })
  )
  await page.route(`**/api/text-entry/${id}`, (route) =>
    route.fulfill({ json: proposal })
  )
  await page.goto('/dashboard')
  const field = page.getByLabel("What's going on?")
  await field.fill('Fixtures went up two euros')
  await page.screenshot({ path: testInfo.outputPath('dashboard.png') })
  await field.press('Enter')
  const choose = page.getByRole('dialog', { name: 'Which one is it?' })
  await expect(choose.getByText(/“fixtures” is not the name/)).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('choose.png') })
  await choose.getByRole('button', { name: /Anything fixture/ }).click()
  const confirm = page.getByRole('dialog', { name: 'Confirm the changes' })
  await expect(confirm.getByText('Anything fixture')).toBeVisible()

  // Going back keeps the text and forgets the choice.
  await confirm.getByRole('button', { name: 'Change the text' }).click()
  await expect(confirm).toBeHidden()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('Fixtures went up two euros')
  answer = { action: 'change', proposal }
  await field.press('Enter')
  await confirm.getByRole('button', { name: 'Apply changes' }).click()
  await expect(page.getByText('Anything fixture updated')).toBeVisible()
  await expect(field).toHaveValue('')
  const list = await (
    await page.request.get('/api/subscription?limit=100')
  ).json()
  expect(
    list
      .find((contract: { id: string }) => contract.id === id)
      .periods.map((period: { feeCents: number }) => period.feeCents)
      .sort()
  ).toEqual([1250, 1450])

  answer = {
    action: 'new',
    draft: {
      kind: 'subscription',
      values: { name: 'Anything new', fee: '5.00', yearly: 'off', payday: '3' },
      notes: []
    }
  }
  await field.fill('Anything new, 5 euros a month on the 3rd')
  await field.press('Enter')
  const form = page.getByRole('dialog', { name: 'New subscription' })
  await expect(form.getByLabel('Name')).toHaveValue('Anything new')
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/subscription') &&
      response.request().method() === 'POST'
  )
  await form.getByRole('button', { name: 'Submit' }).click()
  const added = (await (await saved).json()).data
  await expect(page.getByText('Anything new added')).toBeVisible()
  await page.request.delete(`/api/contract/${id}`)
  await page.request.delete(`/api/contract/${added.id}`)
})

test('changes are for the owner only', async ({ page }) => {
  await signIn(page, 'third')
  const today = day(new Date())
  const denied = await page.request.post('/api/text-entry/browser-sub', {
    data: { text: 'It is now 14 euros', today }
  })
  expect(denied.status()).toBe(403)
})
