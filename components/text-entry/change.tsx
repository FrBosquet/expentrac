'use client'

import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@components/ui/dialog'
import { useTextProposal } from '@hooks/resources'
import { toHTMLInputFormat } from '@lib/dates'
import { useQueryScope } from '@store'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'

import { useTextEntryEnabled } from './context'
import { ProposalStep, useProposalWrite } from './proposal-step'
import { TextStep } from './text-step'

interface Props {
  contract: { id: string; name: string; userId: string }
}

export const ChangeFromText = ({ contract }: Props) => {
  const enabled = useTextEntryEnabled()
  const viewerId = useQueryScope()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const reading = useTextProposal()
  const write = useProposalWrite()

  if (!enabled || contract.userId !== viewerId) return null

  const proposal = reading.data

  const backToText = () => {
    reading.reset()
    write.reset()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (write.saving || reading.isPending) return
        backToText()
        setOpen(value)
      }}
    >
      <DialogTrigger asChild>
        <Button className="h-auto gap-2 p-2 text-xs" variant="outline">
          <Sparkles size={12} /> Describe a change
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {proposal ? 'Confirm the changes' : 'Describe a change'}
          </DialogTitle>
          <DialogDescription>
            {proposal
              ? 'This is what the text says about '
              : 'Say what is different in '}
            <strong className="font-semibold">{contract.name}</strong>.
          </DialogDescription>
        </DialogHeader>
        {proposal ? (
          <ProposalStep
            proposal={proposal}
            text={text}
            write={write}
            onApplied={() => {
              setOpen(false)
              setText('')
              backToText()
            }}
            onBack={backToText}
          />
        ) : (
          <TextStep
            error={reading.error}
            label="What has changed?"
            pending={reading.isPending}
            placeholder="It has gone up to 14 euros a month"
            setText={setText}
            text={text}
            onSubmit={() => {
              reading.mutate({
                id: contract.id,
                text,
                today: toHTMLInputFormat(new Date())
              })
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
