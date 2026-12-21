'use client'

import { useBuckets, useBucketWrites } from '@hooks/resources'
import { type Bucket } from '@lib/models'
import { cn } from '@lib/utils'
import { Package, PackagePlus } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type DragEvent, useState } from 'react'
import { toast } from 'sonner'

import { CONTRACT_DRAG_TYPE, isContractDrag } from './drag'
import { BucketForm } from './form'

interface Props {
  itemClassName: string
  iconClassName?: string
  labelClassName?: string
  onNavigate?: () => void
}

const BucketLink = ({
  bucket,
  itemClassName,
  iconClassName,
  labelClassName,
  onNavigate
}: Props & { bucket: Bucket }) => {
  const [isOver, setIsOver] = useState(false)
  const { assign } = useBucketWrites()
  const href = `/dashboard/buckets/${bucket.id}`
  const isSelected = usePathname() === href

  const handleDragOver = (event: DragEvent) => {
    if (!isContractDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setIsOver(true)
  }

  const handleDrop = (event: DragEvent) => {
    setIsOver(false)
    if (!isContractDrag(event)) return
    event.preventDefault()
    const contractId = event.dataTransfer.getData(CONTRACT_DRAG_TYPE)
    if (bucket.items.some((item) => item.contractId === contractId)) return
    assign.mutate(
      { contractId, bucketId: bucket.id, assigned: true },
      { onSuccess: () => toast.success(`Added to ${bucket.name}`) }
    )
  }

  // The selected bucket stays a drop target, so it keeps its pointer events.
  return (
    <Link
      aria-current={isSelected ? 'page' : undefined}
      className={cn(
        itemClassName,
        isSelected &&
          'bg-theme-back text-expentrac-800 dark:text-expentrac-300',
        isOver && 'bg-theme-back ring-2 ring-inset ring-expentrac-800'
      )}
      draggable={false}
      href={href}
      title={bucket.name}
      onClick={onNavigate}
      onDragLeave={() => {
        setIsOver(false)
      }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <Package className={cn('pointer-events-none shrink-0', iconClassName)} />
      <p className={cn('pointer-events-none truncate', labelClassName)}>
        {bucket.name}
      </p>
    </Link>
  )
}

export const BucketNav = (props: Props) => {
  const { buckets, isError } = useBuckets()
  const { itemClassName, iconClassName, labelClassName } = props

  return (
    <>
      {buckets.map((bucket) => (
        <BucketLink key={bucket.id} bucket={bucket} {...props} />
      ))}
      {isError && !buckets.length ? (
        <p className={cn('px-6 text-xs text-theme-light', labelClassName)}>
          Buckets are unavailable
        </p>
      ) : (
        <BucketForm>
          <button className={cn(itemClassName, 'text-left')} type="button">
            <PackagePlus className={cn('shrink-0', iconClassName)} />
            <p className={labelClassName}>New bucket</p>
          </button>
        </BucketForm>
      )}
    </>
  )
}
