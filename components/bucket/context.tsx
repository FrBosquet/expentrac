'use client'

import { useLoans } from '@components/loan/context'
import { useSubs } from '@components/subscription/context'
import { useBuckets } from '@hooks/resources'

export const useBucketList = () => {
  const { buckets, isPending, error } = useBuckets()
  const { everyLoan, sharedLoans } = useLoans()
  const { allSubs } = useSubs()

  return {
    // Grouping is not tied to the selected month: ended loans and paused subs stay.
    buckets: buckets.map((bucket) => {
      const contractIds = new Set(bucket.items.map((item) => item.contractId))
      return {
        bucket,
        loans: [...everyLoan, ...sharedLoans].filter((loan) =>
          contractIds.has(loan.id)
        ),
        subs: allSubs.filter((sub) => contractIds.has(sub.id))
      }
    }),
    isLoading: isPending,
    error
  }
}

export const useBucket = (id: string) => {
  const { buckets, isLoading, error } = useBucketList()
  return {
    entry: buckets.find(({ bucket }) => bucket.id === id),
    isLoading,
    error
  }
}
