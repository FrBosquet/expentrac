'use client'

import { useBucketList } from '@components/bucket/context'
import { BucketList } from '@components/bucket/list'
import { PageSkeleton } from '@components/dashboard/skeletons'

export default function Page() {
  const { buckets, isLoading, error } = useBucketList()

  if (isLoading) return <PageSkeleton kind="list" />
  if (error && !buckets.length) return <p role="alert">{error.message}</p>

  return <BucketList className="col-span-2 xl:col-span-4" />
}
