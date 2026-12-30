'use client'

import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@components/ui/dialog'
import { useTextProposal, useTextReading } from '@hooks/resources'
import { toHTMLInputFormat } from '@lib/dates'
import { Loader2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { useTextEntryEnabled } from './context'
import { DraftStep, useDraftWrite } from './draft-step'
import { ProposalStep, useProposalWrite } from './proposal-step'
import { EntryQuote, TextStep } from './text-step'

// New expenses and changes to existing ones, without going to them first. The
// text stays on the page and the dialog shows what was made of it.
export const AnythingFromText = ({ className }: { className?: string }) => {
  const enabled = useTextEntryEnabled()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const reading = useTextReading()
  const chosen = useTextProposal()
  const draftWrite = useDraftWrite()
  const proposalWrite = useProposalWrite()

  if (!enabled) return null

  const result = reading.data
  const draft = result?.action === 'new' ? result.draft : null
  const choice = result?.action === 'choose' ? result : null
  const proposal =
    chosen.data ?? (result?.action === 'change' ? result.proposal : null)
  const busy = chosen.isPending || draftWrite.saving || proposalWrite.saving
  const today = () => toHTMLInputFormat(new Date())

  // The answer is left in place so that the dialog does not change while it
  // fades out; the next text replaces it.
  const close = () => {
    setOpen(false)
  }
  const read = () => {
    chosen.reset()
    draftWrite.reset()
    proposalWrite.reset()
    reading.mutate(
      { text, today: today() },
      {
        onSuccess: () => {
          setOpen(true)
        }
      }
    )
  }
  const done = (message: string) => {
    toast.success(message)
    setText('')
    close()
  }

  return (
    <div className={className}>
      <TextStep
        inline
        error={reading.error}
        fieldRef={field}
        label="What's going on?"
        pending={reading.isPending}
        placeholder="Netflix went up two euros…"
        setText={setText}
        text={text}
        onSubmit={read}
      />
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value && !busy) close()
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto sm:max-w-[425px]"
          onCloseAutoFocus={(e) => {
            // No trigger to go back to: the text is where it started.
            e.preventDefault()
            field.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {draft
                ? draft.kind === 'loan'
                  ? 'New loan'
                  : 'New subscription'
                : proposal
                  ? 'Confirm the changes'
                  : 'Which one is it?'}
            </DialogTitle>
            <DialogDescription>
              {draft ? (
                'This is what the text says. Check it and submit it.'
              ) : proposal ? (
                <>
                  This is what the text says about{' '}
                  <strong className="font-semibold">{proposal.name}</strong>.
                </>
              ) : choice?.wanted ? (
                `“${choice.wanted}” is not the name of any of your expenses.`
              ) : (
                'Choose the expense that has changed.'
              )}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <DraftStep
              draft={draft}
              text={text}
              write={draftWrite}
              onBack={close}
              onSaved={(name) => {
                done(`${name} added`)
              }}
            />
          )}
          {proposal && (
            <ProposalStep
              proposal={proposal}
              text={text}
              write={proposalWrite}
              onApplied={() => {
                done(`${proposal.name} updated`)
              }}
              onBack={close}
            />
          )}
          {choice && !proposal && (
            <>
              <EntryQuote>{text}</EntryQuote>
              {chosen.error && <p role="alert">{chosen.error.message}</p>}
              <ul className="flex flex-col gap-2">
                {choice.options.map(({ id, name, price }) => (
                  <li key={id}>
                    <Button
                      className="h-auto w-full justify-between gap-4 whitespace-normal text-left"
                      disabled={busy}
                      variant="outline"
                      onClick={() => {
                        chosen.mutate({ id, text, today: today() })
                      }}
                    >
                      <span>{name}</span>
                      {chosen.isPending && chosen.variables.id === id ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <span className="shrink-0 text-xs text-theme-light">
                          {price}
                        </span>
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
              <Button
                className="h-auto self-start p-0 text-xs"
                disabled={busy}
                variant="link"
                onClick={close}
              >
                Change the text
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
