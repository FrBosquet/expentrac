import { CONTRACT_TYPE } from '@lib/contract'
import { PERIODICITY } from '@lib/dates'
import { type RawContract, type RawPeriod, type RawShare } from '@lib/models'
import { holderAmount, sumMoney } from '@lib/money'

import { madridDay, paymentDayMatches } from './payment-day'

export type SummaryContract = Pick<
  RawContract,
  'id' | 'userId' | 'name' | 'type' | 'feeCents'
> & {
  periods: RawPeriod[]
  shares: Array<Pick<RawShare, 'toId' | 'accepted'>>
}

export interface MonthlySubscription {
  id: string
  name: string
  /** The viewer's share of the price, per month or per year */
  price: number
  /** What the viewer is charged this month; 0 for annual plans due another month */
  due: number
  isYearly: boolean
}

export interface MonthlyLoan {
  id: string
  name: string
  /** What the viewer pays this month; the first month only charges the initial payment */
  due: number
  /** Monthly payments remaining after this month */
  paymentsLeft: number
  startsThisMonth: boolean
  endsThisMonth: boolean
}

export interface MonthlySummary {
  subs: MonthlySubscription[]
  loans: MonthlyLoan[]
  subsTotal: number
  loansTotal: number
  total: number
}

const monthIndex = (day: string) => {
  const [year, month] = day.split('-').map(Number)
  return year * 12 + month - 1
}

const paymentDayIn = (period: RawPeriod, month: string) => {
  const [year, monthNumber] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const payday = period.payday ?? Number(madridDay(period.from).slice(-2))
  return `${month}-${String(Math.min(payday, lastDay)).padStart(2, '0')}`
}

const summarizeSub = (
  contract: SummaryContract,
  month: string,
  viewerId: string
): MonthlySubscription | undefined => {
  const firstDay = `${month}-01`
  const paying = contract.periods.filter((period) =>
    paymentDayMatches(period, paymentDayIn(period, month))
  )
  const current =
    paying.at(-1) ??
    contract.periods.find(
      (period) =>
        madridDay(period.from) <= firstDay &&
        (!period.to || madridDay(period.to) >= firstDay)
    )
  if (!current) return undefined

  return {
    id: contract.id,
    name: contract.name,
    price: holderAmount(current.feeCents, contract, viewerId),
    due: sumMoney(
      ...paying.map((period) =>
        holderAmount(period.feeCents, contract, viewerId)
      )
    ),
    isYearly: current.periodicity === PERIODICITY.YEARLY
  }
}

// Mirrors unwrapLoan, which the dashboard uses, but on Europe/Madrid calendar months.
const summarizeLoan = (
  contract: SummaryContract,
  month: string,
  viewerId: string
): MonthlyLoan | undefined => {
  const period = contract.periods[0]
  if (!period?.to) return undefined

  const current = monthIndex(month)
  const start = monthIndex(madridDay(period.from))
  const end = monthIndex(madridDay(period.to))
  if (current < start || current > end) return undefined

  const startsThisMonth = current === start
  return {
    id: contract.id,
    name: contract.name,
    due: holderAmount(
      startsThisMonth ? (contract.feeCents ?? 0) : period.feeCents,
      contract,
      viewerId
    ),
    paymentsLeft: end - current,
    startsThisMonth,
    endsThisMonth: current === end
  }
}

/** `month` is a Europe/Madrid calendar month, as YYYY-MM. */
export function monthlySummary(
  contracts: SummaryContract[],
  month: string,
  viewerId: string
): MonthlySummary {
  const subs = contracts
    .filter(({ type }) => type === CONTRACT_TYPE.SUBSCRIPTION)
    .flatMap((contract) => summarizeSub(contract, month, viewerId) ?? [])
  const loans = contracts
    .filter(({ type }) => type === CONTRACT_TYPE.LOAN)
    .flatMap((contract) => summarizeLoan(contract, month, viewerId) ?? [])
  const subsTotal = sumMoney(...subs.map(({ due }) => due))
  const loansTotal = sumMoney(...loans.map(({ due }) => due))

  return {
    subs,
    loans,
    subsTotal,
    loansTotal,
    total: sumMoney(subsTotal, loansTotal)
  }
}
