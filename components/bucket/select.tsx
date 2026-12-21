'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@components/ui/select'
import { useBuckets, useBucketWrites } from '@hooks/resources'
import { SELECT_OPTIONS } from '@types'

// Keyboard and touch counterpart of dropping a contract on the sidebar.
export const BucketSelect = ({ contractId }: { contractId: string }) => {
  const { buckets } = useBuckets()
  const { assign } = useBucketWrites()

  if (!buckets.length) return null

  const current = buckets.find((bucket) =>
    bucket.items.some((item) => item.contractId === contractId)
  )

  return (
    <Select
      disabled={assign.isPending}
      value={current?.id ?? SELECT_OPTIONS.NONE}
      onValueChange={(value) => {
        assign.mutate({
          contractId,
          bucketId: value === SELECT_OPTIONS.NONE ? null : value
        })
      }}
    >
      <SelectTrigger
        aria-label="Bucket"
        className="h-auto w-40 shrink-0 gap-2 p-2 text-xs [&>span]:truncate"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={SELECT_OPTIONS.NONE}>No bucket</SelectItem>
        {buckets.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
