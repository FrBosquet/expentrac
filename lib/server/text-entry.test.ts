import { baseContract, basePeriod } from '@lib/mocks'

import { ApiError } from './errors'
import {
  draftFromText,
  limitCalls,
  proposeFromText,
  readText
} from './text-entry'
import { extractFacts, textEntryEnabled } from './text-entry-model'

const mockUser = jest.fn()
const mockContract = jest.fn()
const mockContracts = jest.fn()
jest.mock('./api', () => ({
  ApiError: jest.requireActual('./errors').ApiError,
  requireUser: () => mockUser()
}))
jest.mock('@lib/prisma', () => ({
  prisma: {
    provider: { findMany: async () => [] },
    contract: {
      findUnique: () => mockContract(),
      findMany: (query: unknown) => mockContracts(query)
    }
  }
}))
jest.mock('./text-entry-model', () => ({
  extractFacts: jest.fn(),
  modelDeadline: () => 'deadline',
  textEntryEnabled: jest.fn()
}))

const extract = jest.mocked(extractFacts)
const today = () => new Date().toISOString().slice(0, 10)
const request = (body: unknown) =>
  new Request('http://localhost/api/text-entry', {
    method: 'POST',
    body: JSON.stringify(body)
  })
const status = (code: number) =>
  expect.objectContaining({ status: code }) as unknown as ApiError

beforeEach(() => {
  jest.clearAllMocks()
  mockUser.mockResolvedValue('owner')
  jest.mocked(textEntryEnabled).mockReturnValue(true)
})

test('nothing reaches the model without a session, a model or a valid text', async () => {
  mockUser.mockRejectedValueOnce(new ApiError(401, 'Authentication required'))
  await expect(
    draftFromText(request({ text: 'Netflix', today: today() }))
  ).rejects.toEqual(status(401))
  jest.mocked(textEntryEnabled).mockReturnValueOnce(false)
  await expect(
    draftFromText(request({ text: 'Netflix', today: today() }))
  ).rejects.toEqual(status(404))
  for (const body of [
    { text: ' ', today: today() },
    { text: 'a'.repeat(501), today: today() },
    { text: 'Netflix', today: '2020-01-01' },
    { text: 'Netflix' }
  ])
    await expect(draftFromText(request(body))).rejects.toEqual(status(400))
  expect(extract).not.toHaveBeenCalled()
})

test('only the owner of a loan or subscription gets a proposal', async () => {
  const body = { text: 'It is now 14 euros', today: today() }
  mockContract.mockResolvedValueOnce(null)
  await expect(proposeFromText(request(body), 'x')).rejects.toEqual(status(404))
  mockContract.mockResolvedValueOnce({ type: 'WORK', userId: 'owner' })
  await expect(proposeFromText(request(body), 'x')).rejects.toEqual(status(404))
  mockContract.mockResolvedValueOnce({ type: 'LOAN', userId: 'other' })
  await expect(proposeFromText(request(body), 'x')).rejects.toEqual(status(403))
  expect(extract).not.toHaveBeenCalled()
})

describe('a text that does not say where it goes', () => {
  const read = (text: string) => readText(request({ text, today: today() }))
  const expense = (id: string, name: string) => ({
    ...baseContract,
    id,
    name,
    periods: [
      { ...basePeriod, from: new Date('2025-01-01'), to: null, feeCents: 1250 }
    ]
  })
  const intent = (values: object) =>
    extract.mockResolvedValueOnce({
      action: 'change',
      item: null,
      several: false,
      ...values
    })

  test('a new expense comes back as a draft', async () => {
    intent({ action: 'new' })
    extract.mockResolvedValueOnce({
      kind: 'subscription',
      name: 'Netflix',
      fee: 14
    })
    await expect(read('Netflix, 14 euros')).resolves.toMatchObject({
      action: 'new',
      draft: { kind: 'subscription', values: { name: 'Netflix', fee: '14.00' } }
    })
    expect(mockContracts).not.toHaveBeenCalled()
  })

  test('a change goes to the expense it names, among those of the user', async () => {
    intent({ item: 'netflix' })
    extract.mockResolvedValueOnce({ feeMode: 'add', feeValue: 2 })
    mockContracts.mockResolvedValueOnce([
      expense('a', 'Netflix'),
      expense('b', 'Spotify')
    ])
    await expect(read('Netflix went up 2 euros')).resolves.toMatchObject({
      action: 'change',
      proposal: { id: 'a', name: 'Netflix', price: { fee: '14.50' } }
    })
    expect(mockContracts.mock.calls[0][0].where).toEqual({
      userId: 'owner',
      type: { in: ['LOAN', 'SUBSCRIPTION'] }
    })
    // Neither the other expenses nor the price ever reach the model, and both
    // calls share the time there is.
    for (const call of extract.mock.calls) {
      expect(JSON.stringify(call.slice(1))).not.toMatch(/Spotify|1250/)
      expect(call[3]).toBe('deadline')
    }
  })

  test('asks which one it is when none or several fit', async () => {
    const contracts = [
      expense('a', 'Car insurance'),
      expense('b', 'Home insurance'),
      expense('c', 'Spotify')
    ]
    mockContracts.mockResolvedValue(contracts)
    intent({ item: 'insurance' })
    const several = await read('The insurance went up 2 euros')
    expect(several).toMatchObject({ action: 'choose', wanted: null })
    expect(several).toHaveProperty('options.length', 2)
    intent({ item: 'disney' })
    const none = await read('Disney went up 2 euros')
    expect(none).toMatchObject({ action: 'choose', wanted: 'disney' })
    expect(none).toHaveProperty('options.length', 3)
    expect(extract).toHaveBeenCalledTimes(2)
  })

  test('says what it cannot do', async () => {
    intent({ action: 'unknown' })
    await expect(read('Nice day')).rejects.toEqual(status(422))
    intent({ several: true })
    await expect(read('Netflix and Spotify went up')).rejects.toMatchObject({
      status: 422,
      message: expect.stringMatching(/one at a time/)
    })
    mockContracts.mockResolvedValueOnce([])
    intent({ item: 'netflix' })
    await expect(read('Netflix went up')).rejects.toEqual(status(422))
  })
})

test('calls are limited per user and hour', () => {
  const now = Date.now()
  for (let i = 0; i < 40; i++) limitCalls('eager', now)
  expect(() => limitCalls('eager', now)).toThrow(/Too many/)
  expect(() => limitCalls('someone-else', now)).not.toThrow()
  expect(() => limitCalls('eager', now + 3_600_001)).not.toThrow()
})
