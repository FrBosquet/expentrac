'use client'

import { Button } from '@components/ui/button'
import { useLoanWrites, useSubscriptionWrites } from '@hooks/resources'
import { type LoanFormData } from '@lib/loan'
import { type SubFormData } from '@lib/sub'
import { type EntryProposal } from '@lib/text-entry'
import { Loader2 } from 'lucide-react'

import { EntryNotes, EntryQuote } from './text-step'

export function useProposalWrite() {
  const loans = useLoanWrites()
  const subs = useSubscriptionWrites()
  const writes = [loans.update, subs.update, subs.price]
  return {
    saving: writes.some((write) => write.isPending),
    error: writes.find((write) => write.error)?.error,
    reset: () => {
      writes.forEach((write) => {
        write.reset()
      })
    },
    // Both writes can be repeated: if the second one fails, applying again
    // leaves the same result. False when it fails: the proposal stays.
    apply: async ({ id, kind, update, price }: EntryProposal) => {
      try {
        if (update && kind === 'loan')
          await loans.update.mutateAsync({
            id,
            body: update as unknown as LoanFormData
          })
        if (update && kind === 'subscription')
          await subs.update.mutateAsync({
            id,
            body: update as unknown as SubFormData
          })
        if (price) {
          const form = new FormData()
          form.set('id', id)
          form.set('date', price.date)
          form.set('fee', price.fee)
          await subs.price.mutateAsync(form)
        }
        return true
      } catch {
        return false
      }
    }
  }
}

interface Props {
  proposal: EntryProposal
  text: string
  write: ReturnType<typeof useProposalWrite>
  onBack: () => void
  onApplied: () => void
}

export const ProposalStep = ({
  proposal,
  text,
  write,
  onBack,
  onApplied
}: Props) => (
  <>
    <EntryQuote>{text}</EntryQuote>
    <dl className="flex flex-col gap-3">
      {proposal.changes.map(({ label, before, after }) => (
        <div key={label}>
          <dt className="text-xs text-theme-light">{label}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <del className="text-theme-light">
              <span className="sr-only">Before: </span>
              {before}
            </del>
            <span aria-hidden="true">→</span>
            <ins className="font-semibold no-underline">
              <span className="sr-only">After: </span>
              {after}
            </ins>
          </dd>
        </div>
      ))}
    </dl>
    <EntryNotes notes={proposal.notes} />
    {write.error && <p role="alert">{write.error.message}</p>}
    <div className="flex justify-end gap-2">
      <Button disabled={write.saving} variant="ghost" onClick={onBack}>
        Change the text
      </Button>
      <Button
        disabled={write.saving}
        variant="outline"
        onClick={() => {
          void write.apply(proposal).then((applied) => {
            if (applied) onApplied()
          })
        }}
      >
        {write.saving && <Loader2 className="mr-2 animate-spin" size={16} />}
        Apply changes
      </Button>
    </div>
  </>
)
