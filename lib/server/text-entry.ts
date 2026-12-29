import { CONTRACT_TYPE, subscriptionInclude } from '@lib/contract'
import { type Contract } from '@lib/models'
import { prisma } from '@lib/prisma'
import {
  type EntryDraft,
  type EntryProposal,
  type EntryReading,
  TEXT_ENTRY_MAX
} from '@lib/text-entry'

import { ApiError, requireUser } from './api'
import {
  entryDraft,
  entryProposal,
  expenseOptions,
  findExpenses
} from './text-entry-draft'
import {
  extractFacts,
  modelDeadline,
  textEntryEnabled
} from './text-entry-model'
import {
  CHANGE_INSTRUCTIONS,
  changeSchema,
  ENTRY_INSTRUCTIONS,
  entrySchema,
  INTENT_INSTRUCTIONS,
  intentSchema
} from './text-entry-schema'
import { dateInput, identifier, jsonObject, text } from './validation'

const HOUR = 3_600_000
const HOURLY_LIMIT = 40
const calls = new Map<string, number[]>()

// Per server instance: it stops a loop or an eager user. The budget set in the
// AI Gateway is what caps the spending.
export function limitCalls(userId: string, now = Date.now()) {
  for (const [id, times] of calls)
    if (times[times.length - 1] <= now - HOUR) calls.delete(id)
  const recent = (calls.get(userId) ?? []).filter((time) => time > now - HOUR)
  if (recent.length >= HOURLY_LIMIT)
    throw new ApiError(429, 'Too many texts in an hour; use the form for now')
  calls.set(userId, [...recent, now])
}

async function entryInput(req: Request) {
  const raw = await jsonObject(req)
  const today = dateInput(raw.today)
  // Any time zone is within a day of the server.
  if (Math.abs(today.getTime() - Date.now()) > 2 * 24 * HOUR)
    throw new ApiError(400, 'Invalid date')
  return {
    text: text(raw.text, 'text', TEXT_ENTRY_MAX),
    today: today.toISOString().slice(0, 10)
  }
}

const assertEnabled = () => {
  if (!textEntryEnabled())
    throw new ApiError(404, 'Text entry is not available')
}
const providerNames = () =>
  prisma.provider.findMany({ select: { id: true, name: true } })

export async function draftFromText(req: Request): Promise<EntryDraft> {
  const userId = await requireUser(req)
  assertEnabled()
  const input = await entryInput(req)
  limitCalls(userId)
  const [facts, providers] = await Promise.all([
    extractFacts(entrySchema, ENTRY_INSTRUCTIONS, input),
    providerNames()
  ])
  return entryDraft(facts, providers, input.today)
}

// A text that does not say where it goes: first what it is about, then its
// facts. The model never gets the list of expenses; the match is made here.
export async function readText(req: Request): Promise<EntryReading> {
  const userId = await requireUser(req)
  assertEnabled()
  const input = await entryInput(req)
  limitCalls(userId)
  const deadline = modelDeadline()
  const { action, item, several } = await extractFacts(
    intentSchema,
    INTENT_INSTRUCTIONS,
    input,
    deadline
  )
  if (action === 'unknown')
    throw new ApiError(
      422,
      'Say what you bought or signed up for, or what changed in a loan or subscription you already have.'
    )
  if (several)
    throw new ApiError(
      422,
      'That is about more than one expense. Write them one at a time.'
    )
  if (action === 'new') {
    const [facts, providers] = await Promise.all([
      extractFacts(entrySchema, ENTRY_INSTRUCTIONS, input, deadline),
      providerNames()
    ])
    return { action, draft: entryDraft(facts, providers, input.today) }
  }

  const contracts = (await prisma.contract.findMany({
    where: {
      userId,
      type: { in: [CONTRACT_TYPE.LOAN, CONTRACT_TYPE.SUBSCRIPTION] }
    },
    include: subscriptionInclude
  })) as Contract[]
  if (!contracts.length)
    throw new ApiError(
      422,
      'You have no loans or subscriptions of your own to change yet.'
    )
  const found = findExpenses(item, contracts, input.today)
  if (found.length !== 1)
    return {
      action: 'choose',
      // Several fit: there is nothing to report as missing.
      wanted: found.length ? null : item,
      options: expenseOptions(found.length ? found : contracts, input.today)
    }
  const [facts, providers] = await Promise.all([
    extractFacts(changeSchema, CHANGE_INSTRUCTIONS, input, deadline),
    providerNames()
  ])
  return {
    action,
    proposal: entryProposal(facts, found[0], providers, input.today)
  }
}

export async function proposeFromText(
  req: Request,
  rawId: string
): Promise<EntryProposal> {
  const userId = await requireUser(req)
  assertEnabled()
  const id = identifier(rawId)
  const input = await entryInput(req)
  const contract = await prisma.contract.findUnique({
    where: { id },
    include: subscriptionInclude
  })
  if (!contract || contract.type === CONTRACT_TYPE.WORK)
    throw new ApiError(404, 'Expense not found')
  if (contract.userId !== userId) throw new ApiError(403, 'Forbidden')
  limitCalls(userId)
  // The model never sees the expense: only what the user wrote about it.
  const [facts, providers] = await Promise.all([
    extractFacts(changeSchema, CHANGE_INSTRUCTIONS, input),
    providerNames()
  ])
  return entryProposal(facts, contract as Contract, providers, input.today)
}
