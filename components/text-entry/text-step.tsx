'use client'

import { Button } from '@components/ui/button'
import { Label } from '@components/ui/label'
import { TEXT_ENTRY_MAX } from '@lib/text-entry'
import { ArrowRight, Loader2, Sparkles } from 'lucide-react'
import { type FormEvent, type Ref } from 'react'
import { twMerge } from 'tailwind-merge'

interface Props {
  label: string
  placeholder: string
  text: string
  setText: (text: string) => void
  onSubmit: () => void
  pending: boolean
  error: Error | null
  // Part of a page instead of a dialog: one line that grows with the text, no
  // visible label and without taking the focus.
  inline?: boolean
  fieldRef?: Ref<HTMLTextAreaElement>
}

export const TextStep = ({
  label,
  placeholder,
  text,
  setText,
  onSubmit,
  pending,
  error,
  inline = false,
  fieldRef
}: Props) => {
  const disabled = pending || !text.trim()

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <Label className={inline ? 'sr-only' : undefined} htmlFor="entry-text">
        {label}
      </Label>
      <div className={inline ? 'relative' : 'contents'}>
        {inline && (
          <Sparkles
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-4 hidden text-theme-accent sm:block"
            size={16}
          />
        )}
        <textarea
          ref={fieldRef}
          required
          autoFocus={!inline}
          className={twMerge(
            'min-h-24 w-full resize-y rounded-md border bg-white px-3 py-2 text-base placeholder:text-slate-500 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50 sm:text-sm dark:border-slate-800 dark:bg-slate-950 dark:placeholder:text-slate-400',
            inline &&
              'field-sizing-content block min-h-12 resize-none py-2.5 pr-12 shadow-md sm:py-3.5 sm:pl-10'
          )}
          disabled={pending}
          id="entry-text"
          rows={inline ? 1 : undefined}
          maxLength={TEXT_ENTRY_MAX}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
          }}
          onKeyDown={(e) => {
            // One sentence: Enter sends it, unless it is accepting an accent or a
            // suggestion from the keyboard.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing)
              return
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }}
        />
        {inline && (
          <Button
            aria-label={pending ? 'Reading…' : 'Continue'}
            className="absolute bottom-1.5 right-1.5 size-9 p-0"
            disabled={disabled}
            type="submit"
            variant="ghost"
          >
            {pending ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <ArrowRight size={16} />
            )}
          </Button>
        )}
      </div>
      {error && (
        <p className="text-sm" role="alert">
          {error.message}
        </p>
      )}
      {!inline && (
        <Button
          className="self-end"
          disabled={disabled}
          type="submit"
          variant="outline"
        >
          {pending ? (
            <>
              <Loader2 className="mr-2 animate-spin" size={16} /> Reading…
            </>
          ) : (
            'Continue'
          )}
        </Button>
      )}
    </form>
  )
}

export const EntryQuote = ({ children }: { children: string }) => (
  <blockquote className="border-l-2 pl-3 text-sm text-theme-light">
    {children}
  </blockquote>
)

export const EntryNotes = ({ notes }: { notes: string[] }) =>
  notes.length ? (
    <ul
      aria-label="Check before saving"
      className="flex list-disc flex-col gap-1 rounded-md border py-2 pl-7 pr-3 text-xs dark:border-slate-800"
    >
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  ) : null
