import { generateText } from 'ai'

import { extractFacts } from './text-entry-model'
import { ENTRY_INSTRUCTIONS, entrySchema } from './text-entry-schema'

jest.mock('ai', () => ({
  generateText: jest.fn(),
  Output: { object: (options: unknown) => options }
}))
const generate = generateText as unknown as jest.Mock
const read = () =>
  extractFacts(entrySchema, ENTRY_INSTRUCTIONS, {
    text: 'Netflix, 14 euros',
    today: '2026-12-29'
  })

beforeEach(() => {
  generate.mockReset()
  process.env.TEXT_ENTRY_MODEL = 'test/model'
  delete process.env.TEXT_ENTRY_REGION
})
afterAll(() => {
  delete process.env.TEXT_ENTRY_MODEL
  delete process.env.TEXT_ENTRY_REGION
})

test('every call demands Bedrock without retention or training', async () => {
  generate.mockResolvedValue({ output: { kind: 'subscription' } })
  await expect(read()).resolves.toEqual({ kind: 'subscription' })
  const [call] = generate.mock.calls[0]
  expect(call.providerOptions.gateway).toEqual({
    only: ['bedrock'],
    zeroDataRetention: true,
    disallowPromptTraining: true
  })
  expect(call.prompt).toBe('Netflix, 14 euros')
  expect(call.system).toContain('Current date: 2026-12-29, Tuesday.')

  process.env.TEXT_ENTRY_REGION = 'eu'
  await read()
  expect(
    generate.mock.calls[1][0].providerOptions.gateway.inferenceRegion
  ).toEqual({ scope: 'zone', geoRegion: 'eu' })
})

test('failures say what to do without passing on the provider message', async () => {
  generate.mockRejectedValueOnce(
    Object.assign(new Error('private detail'), { statusCode: 402 })
  )
  await expect(read()).rejects.toMatchObject({
    status: 503,
    message: 'Text entry is not available right now'
  })
  generate.mockRejectedValueOnce(new Error('private detail'))
  await expect(read()).rejects.toMatchObject({
    status: 502,
    message: 'Unable to read the text; try again or use the form'
  })
  delete process.env.TEXT_ENTRY_MODEL
  await expect(read()).rejects.toMatchObject({ status: 404 })
})
