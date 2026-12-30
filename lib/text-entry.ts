import { type LoanFormData } from './loan'
import { type SubFormData } from './sub'

export const TEXT_ENTRY_MAX = 500

export interface TextEntryInput {
  text: string
  // The day it is for the user, who may be ahead of or behind the server.
  today: string
}

// What the form is filled in with. Notes tell the user what was assumed or
// left out, so they know what to check before saving.
export type EntryDraft = { notes: string[] } & (
  | { kind: 'loan'; values: Partial<LoanFormData> }
  | { kind: 'subscription'; values: Partial<SubFormData> }
)

export interface EntryChange {
  label: string
  before: string
  after: string
}

// Nothing is written until the user accepts: `update` is the body the edit form
// would send and `price` is what "Change price" would send.
export interface EntryProposal {
  id: string
  name: string
  kind: 'loan' | 'subscription'
  changes: EntryChange[]
  notes: string[]
  update?: Record<string, string>
  price?: { date: string; fee: string }
}

export interface EntryOption {
  id: string
  name: string
  price: string
}

// What a text written without saying where it goes turns out to be. `choose`
// asks which expense it is about; `wanted` is what the text calls it.
export type EntryReading =
  | { action: 'new'; draft: EntryDraft }
  | { action: 'change'; proposal: EntryProposal }
  | { action: 'choose'; wanted: string | null; options: EntryOption[] }
