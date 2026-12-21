import { type Loan } from '@lib/loan'
import { sumMoney } from '@lib/money'
import { type Subscription } from '@lib/sub'

import { usePayplan } from '../payplan/use-payplan'

// The viewer's share. Annual covers the twelve months from the selected one, so
// each yearly charge counts once and loans only add the fees still to come.
export const useBucketCost = (
  date: Date,
  contracts: { loans: Loan[]; subs: Subscription[] }
) => {
  const payplan = usePayplan(date, contracts)
  const [current] = payplan

  return {
    from: current.date,
    to: payplan[payplan.length - 1].date,
    monthly: current.monthlyHolderFee,
    owed: current.holderOwed,
    annual: sumMoney(...payplan.map((month) => month.monthlyHolderFee))
  }
}

export const monthLabel = (date: Date) =>
  date.toLocaleDateString('default', { month: 'short', year: 'numeric' })
