import {
  type EntryDraft,
  type EntryProposal,
  type EntryReading,
  type TextEntryInput
} from '@lib/text-entry'

import { isObject, request } from './http'

const isKind = (value: unknown) => value === 'loan' || value === 'subscription'

const draft = (value: unknown) => {
  if (
    !isObject(value) ||
    !isKind(value.kind) ||
    !isObject(value.values) ||
    !Array.isArray(value.notes)
  )
    throw new Error('Invalid draft')
  return value as unknown as EntryDraft
}
const proposal = (value: unknown) => {
  if (
    !isObject(value) ||
    !isKind(value.kind) ||
    !Array.isArray(value.changes) ||
    !Array.isArray(value.notes)
  )
    throw new Error('Invalid proposal')
  return value as unknown as EntryProposal
}

const reading = (value: unknown): EntryReading => {
  if (isObject(value)) {
    if (value.action === 'new')
      return { action: 'new', draft: draft(value.draft) }
    if (value.action === 'change')
      return { action: 'change', proposal: proposal(value.proposal) }
    if (value.action === 'choose' && Array.isArray(value.options))
      return value as unknown as EntryReading
  }
  throw new Error('Invalid reading')
}

export const textEntrySdk = {
  read: (body: TextEntryInput) =>
    request(
      'text-entry/read',
      { method: 'POST', body: JSON.stringify(body) },
      reading
    ),
  draft: (body: TextEntryInput) =>
    request(
      'text-entry',
      { method: 'POST', body: JSON.stringify(body) },
      draft
    ),
  propose: ({ id, ...body }: TextEntryInput & { id: string }) =>
    request(
      `text-entry/${encodeURIComponent(id)}`,
      { method: 'POST', body: JSON.stringify(body) },
      proposal
    )
}
