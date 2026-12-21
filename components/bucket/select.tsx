'use client'

import { Button } from '@components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@components/ui/dropdown-menu'
import { useBuckets, useBucketWrites } from '@hooks/resources'
import { ChevronDown } from 'lucide-react'

// Keyboard and touch counterpart of dropping a contract on the sidebar.
export const BucketSelect = ({ contractId }: { contractId: string }) => {
  const { buckets } = useBuckets()
  const { assign } = useBucketWrites()

  if (!buckets.length) return null

  const isIn = (bucket: (typeof buckets)[number]) =>
    bucket.items.some((item) => item.contractId === contractId)
  const selected = buckets.filter(isIn)
  const label =
    selected.length > 1
      ? `${selected.length} buckets`
      : (selected[0]?.name ?? 'No bucket')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`Buckets: ${label}`}
          className="h-auto w-40 shrink-0 justify-between gap-2 p-2 text-xs"
          title={selected.map(({ name }) => name).join(', ') || undefined}
          variant="outline"
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="shrink-0 opacity-50" size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-72 w-56 overflow-y-auto"
      >
        {buckets.map((bucket) => (
          <DropdownMenuCheckboxItem
            key={bucket.id}
            checked={isIn(bucket)}
            onCheckedChange={(assigned) => {
              assign.mutate({ contractId, bucketId: bucket.id, assigned })
            }}
            // Stay open so several buckets can be ticked in one go.
            onSelect={(event) => {
              event.preventDefault()
            }}
          >
            <span className="truncate">{bucket.name}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
