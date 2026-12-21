'use client'

import { SubmitButton } from '@components/Form'
import { Button } from '@components/ui/button'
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
import { Trash } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export const BucketDelete = ({ bucket }: { bucket: Bucket }) => {
  const { push } = useRouter()
  const [open, setOpen] = useState(false)
  const { remove } = useBucketWrites()
  const loading = remove.isPending

  const handleDelete = async () => {
    try {
      await remove.mutateAsync(bucket.id)
      push('/dashboard/buckets')
    } catch {
      /* The mutation displays the error. */
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!loading) {
          remove.reset()
          setOpen(value)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button className="h-auto gap-2 p-2 text-xs" variant="destructive">
          <Trash size={12} /> Delete
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        {remove.isError && <p role="alert">{remove.error.message}</p>}
        <DialogHeader>
          <DialogTitle>Delete bucket</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete <strong>{bucket.name}</strong>? Its
            loans and subscriptions will not be deleted
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <SubmitButton submitting={loading} onClick={handleDelete}>
            Delete
          </SubmitButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
