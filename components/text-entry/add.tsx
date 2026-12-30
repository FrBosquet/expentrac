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
import { useTextDraft } from '@hooks/resources'
import { toHTMLInputFormat } from '@lib/dates'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'

import { useTextEntryEnabled } from './context'
import { DraftStep, useDraftWrite } from './draft-step'
import { TextStep } from './text-step'

export const AddFromText = () => {
  const enabled = useTextEntryEnabled()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const reading = useTextDraft()
  const write = useDraftWrite()

  if (!enabled) return null

  const draft = reading.data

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
        <Button className="h-auto gap-2 text-xs" variant="outline">
          <Sparkles size={12} /> Describe it
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {!draft
              ? 'Describe an expense'
              : draft.kind === 'loan'
                ? 'New loan'
                : 'New subscription'}
          </DialogTitle>
          <DialogDescription>
            {draft
              ? 'This is what the text says. Check it and submit it.'
              : 'Write it as you would tell a friend and the form fills itself in.'}
          </DialogDescription>
        </DialogHeader>
        {draft ? (
          <DraftStep
            draft={draft}
            text={text}
            write={write}
            onBack={backToText}
            onSaved={() => {
              setOpen(false)
              setText('')
              backToText()
            }}
          />
        ) : (
          <TextStep
            error={reading.error}
            label="What are you paying for?"
            pending={reading.isPending}
            placeholder="I bought a blender on Amazon, 80 euros in three payments, the first one today"
            setText={setText}
            text={text}
            onSubmit={() => {
              reading.mutate({ text, today: toHTMLInputFormat(new Date()) })
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
