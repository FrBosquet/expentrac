'use client'

import { LoanForm } from '@components/loan/form'
import { SubscriptionForm } from '@components/subscription/form'
import { Button } from '@components/ui/button'
import { useLoanWrites, useSubscriptionWrites } from '@hooks/resources'
import { type LoanFormData } from '@lib/loan'
import { type SubFormData } from '@lib/sub'
import { type EntryDraft } from '@lib/text-entry'
import { type FormEvent } from 'react'

import { EntryNotes, EntryQuote } from './text-step'

export function useDraftWrite() {
  const { create: loan } = useLoanWrites()
  const { create: sub } = useSubscriptionWrites()
  return {
    saving: loan.isPending || sub.isPending,
    error: loan.error ?? sub.error,
    reset: () => {
      loan.reset()
      sub.reset()
    },
    // False when it fails: the draft stays and `error` says why.
    save: async (kind: EntryDraft['kind'], body: unknown) => {
      try {
        if (kind === 'loan') await loan.mutateAsync(body as LoanFormData)
        else await sub.mutateAsync(body as SubFormData)
        return true
      } catch {
        return false
      }
    }
  }
}

interface Props {
  draft: EntryDraft
  text: string
  write: ReturnType<typeof useDraftWrite>
  onBack: () => void
  onSaved: (name: string) => void
}

export const DraftStep = ({ draft, text, write, onBack, onSaved }: Props) => {
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (await write.save(draft.kind, body)) onSaved(String(body.name))
  }
  const form = { disabled: write.saving, onSubmit: handleSubmit }

  return (
    <>
      <EntryQuote>{text}</EntryQuote>
      <EntryNotes notes={draft.notes} />
      {write.error && <p role="alert">{write.error.message}</p>}
      {draft.kind === 'loan' ? (
        <LoanForm draft={draft.values} {...form} />
      ) : (
        <SubscriptionForm draft={draft.values} {...form} />
      )}
      <Button
        className="h-auto self-start p-0 text-xs"
        disabled={write.saving}
        variant="link"
        onClick={onBack}
      >
        Change the text
      </Button>
    </>
  )
}
