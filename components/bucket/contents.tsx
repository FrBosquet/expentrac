'use client'

import { useDate } from '@components/date/context'
import { COLUMN as LOAN_COLUMN, LoanFee } from '@components/loan/item'
import { COLUMN as SUB_COLUMN, SubItem } from '@components/subscription/item'
import { Button } from '@components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@components/ui/card'
import { useBucketWrites } from '@hooks/resources'
import { euroFormatter } from '@lib/currency'
import { type Loan } from '@lib/loan'
import { type Subscription } from '@lib/sub'
import { X } from 'lucide-react'
import { type ReactNode } from 'react'

import { monthLabel, useBucketCost } from './use-bucket-cost'

const Row = ({
  bucketId,
  contract: { id, name },
  children
}: {
  bucketId: string
  contract: { id: string; name: string }
  children: ReactNode
}) => {
  const { assign } = useBucketWrites()

  return (
    <li className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{children}</div>
      <Button
        aria-label={`Remove ${name} from bucket`}
        className="h-auto p-2"
        disabled={assign.isPending}
        variant="ghost"
        onClick={() => {
          assign.mutate({ contractId: id, bucketId, assigned: false })
        }}
      >
        <X size={14} />
      </Button>
    </li>
  )
}

const Section = ({
  title,
  children
}: {
  title: string
  children: ReactNode
}) => (
  <Card className="col-span-2 xl:col-span-4">
    <CardHeader>
      <CardTitle>{title}</CardTitle>
    </CardHeader>
    <CardContent>
      <ul className="flex flex-col gap-3">{children}</ul>
    </CardContent>
  </Card>
)

export const BucketContents = ({
  bucketId,
  loans,
  subs
}: {
  bucketId: string
  loans: Loan[]
  subs: Subscription[]
}) => {
  const { date } = useDate()
  const { from, to, monthly, owed, annual } = useBucketCost(date, {
    loans,
    subs
  })

  if (!loans.length && !subs.length)
    return (
      <p className="col-span-2 p-6 text-center text-sm text-theme-light xl:col-span-4">
        This bucket is empty. Drag a loan or subscription onto it in the
        sidebar, or pick the bucket from the loan or subscription page
      </p>
    )

  return (
    <>
      <Card className="col-span-2">
        <CardHeader>
          <CardDescription>Annual cost</CardDescription>
          <CardTitle className="text-4xl">
            {euroFormatter.format(annual)}
          </CardTitle>
          <CardDescription>
            Your share, {monthLabel(from)} to {monthLabel(to)}
          </CardDescription>
        </CardHeader>
      </Card>
      <Card className="col-span-2">
        <CardHeader>
          <CardDescription>{monthLabel(from)}</CardDescription>
          <CardTitle className="text-4xl">
            {euroFormatter.format(monthly)}
          </CardTitle>
          <CardDescription>
            Your share
            {loans.length > 0 && ` · ${euroFormatter.format(owed)} left to pay`}
          </CardDescription>
        </CardHeader>
      </Card>
      {loans.length > 0 && (
        <Section title="Loans">
          {loans.map((loan) => (
            <Row key={loan.id} bucketId={bucketId} contract={loan}>
              <LoanFee activeColumn={LOAN_COLUMN.FEE} loan={loan} />
            </Row>
          ))}
        </Section>
      )}
      {subs.length > 0 && (
        <Section title="Subscriptions">
          {subs.map((sub) => (
            <Row key={sub.id} bucketId={bucketId} contract={sub}>
              <SubItem activeColumn={SUB_COLUMN.FEE} sub={sub} />
            </Row>
          ))}
        </Section>
      )}
    </>
  )
}
