'use client'

import { FieldSet, LegacyFormField, Root, SubmitButton } from '@components/Form'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@components/ui/dialog'
import { useBucketWrites } from '@hooks/resources'
import { type Bucket } from '@lib/models'
import { type FormEventHandler, type ReactNode, useState } from 'react'

interface Props {
  bucket?: Bucket
  children: ReactNode
}

export const BucketForm = ({ bucket, children }: Props) => {
  const [open, setOpen] = useState(false)
  const { create, rename } = useBucketWrites()
  const mutation = bucket ? rename : create
  const loading = mutation.isPending

  const handleSubmit: FormEventHandler<HTMLFormElement> = async (e) => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name'))

    try {
      if (bucket) await rename.mutateAsync({ id: bucket.id, name })
      else await create.mutateAsync(name)

      setOpen(false)
    } catch {
      /* Keep the draft; the mutation displays the error. */
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!loading) {
          mutation.reset()
          setOpen(value)
        }
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        {mutation.isError && <p role="alert">{mutation.error.message}</p>}
        <DialogHeader>
          <DialogTitle>{bucket ? 'Rename bucket' : 'New bucket'}</DialogTitle>
          <DialogDescription>
            Group related loans and subscriptions. Only you can see your buckets
          </DialogDescription>
        </DialogHeader>
        <Root onSubmit={handleSubmit}>
          <FieldSet disabled={loading}>
            <LegacyFormField
              required
              defaultValue={bucket?.name}
              label="Name"
              maxLength={50}
              name="name"
            />
            <div className="col-span-2 flex justify-end">
              <SubmitButton submitting={loading} />
            </div>
          </FieldSet>
        </Root>
      </DialogContent>
    </Dialog>
  )
}
