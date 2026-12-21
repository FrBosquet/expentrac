'use client'

import { useDate } from '@components/date/context'
import { Button } from '@components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@components/ui/card'
import { euroFormatter } from '@lib/currency'
import { type Loan } from '@lib/loan'
import { type Bucket } from '@lib/models'
import { type Subscription } from '@lib/sub'
import { Package, PlusIcon } from 'lucide-react'
import Link from 'next/link'

import { useBucketList } from './context'
import { BucketForm } from './form'
import { monthLabel, useBucketCost } from './use-bucket-cost'

const count = (amount: number, noun: string) =>
  `${amount} ${noun}${amount === 1 ? '' : 's'}`

const BucketRow = ({
  bucket,
  loans,
  subs
}: {
  bucket: Bucket
  loans: Loan[]
  subs: Subscription[]
}) => {
  const { date } = useDate()
  const { from, monthly, annual } = useBucketCost(date, { loans, subs })
  const contents = [
    loans.length > 0 && count(loans.length, 'loan'),
    subs.length > 0 && count(subs.length, 'subscription')
  ].filter(Boolean)

  return (
    <Link
      className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-md p-1 hover:bg-theme-back"
      href={`/dashboard/buckets/${bucket.id}`}
    >
      <Package className="row-span-2" />
      <h3 className="truncate">{bucket.name}</h3>
      <p className="text-right font-semibold text-theme-accent">
        {euroFormatter.format(annual)}
        <span className="text-xs font-normal"> / year</span>
      </p>
      <p className="text-xs uppercase text-theme-light">
        {contents.join(' · ') || 'Empty'}
      </p>
      <p className="text-right text-xs text-theme-light">
        {euroFormatter.format(monthly)} in {monthLabel(from)}
      </p>
    </Link>
  )
}

export const BucketList = ({ className }: { className?: string }) => {
  const { buckets } = useBucketList()

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Your buckets</CardTitle>
        <CardDescription>
          Your share of each bucket over the next 12 months and in the selected
          month
        </CardDescription>
      </CardHeader>
      <CardContent>
        {buckets.length > 0 ? (
          <div className="flex flex-col gap-3">
            {buckets.map((entry) => (
              <BucketRow key={entry.bucket.id} {...entry} />
            ))}
          </div>
        ) : (
          <p className="p-6 text-center text-sm text-theme-light">
            You have no buckets yet. Create one to group related loans and
            subscriptions
          </p>
        )}
        <footer className="flex justify-end pt-8">
          <BucketForm>
            <Button className="h-auto w-fit gap-2 text-xs" variant="outline">
              <PlusIcon size={12} /> NEW BUCKET
            </Button>
          </BucketForm>
        </footer>
      </CardContent>
    </Card>
  )
}
