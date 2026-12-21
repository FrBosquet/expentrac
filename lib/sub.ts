import { centsToEuros, holderAmount as sharedAmount } from './money'
import { PERIODICITY, paymentDate } from './dates'
import {
  type Contract,
  type Period,
  type Provider,
  type RawPeriod
} from './models'

export type SubFormData = {
  id?: string
  name: string
  fee: string
  initial: string
  vendorId?: string
  platformId?: string
  startDate: string
  endDate: string
  link: string
  isYearly: boolean
  yearly: 'on' | 'off'
  payday?: string
  paymonth?: string
  periodicity?: string
} & Record<`sharedWith:${string}`, string>

const getIsPaidThisMonth = (period: Period) => {
  const now = new Date()
  return now >= getPeriodPaymentDate(period, now)
}

const getPeriodPaymentDate = (period: Period, date = new Date()) => {
  const { periodicity } = period

  const payday = period.payday ?? 1
  const paymonth = period.paymonth ?? 0

  return paymentDate(
    date.getFullYear(),
    periodicity === PERIODICITY.YEARLY ? paymonth : date.getMonth(),
    payday
  )
}

const getNextPaymentDate = (period: Period) => {
  const now = new Date()
  const periodPaymentDate = getPeriodPaymentDate(period)

  if (now.getTime() > periodPaymentDate.getTime()) {
    const yearly = period.periodicity === PERIODICITY.YEARLY
    return paymentDate(
      now.getFullYear() + (yearly ? 1 : 0),
      yearly ? (period.paymonth ?? 0) : now.getMonth() + 1,
      period.payday ?? 1
    )
  } else {
    return periodPaymentDate
  }
}

const startOfDay = (value: Date) => {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date
}

// Charges already due in a period. Both ends are inclusive calendar days.
const countCharges = (period: RawPeriod, now: Date) => {
  const from = startOfDay(period.from)
  const to = period.to ? startOfDay(period.to) : now
  const end = to < now ? to : now
  const isYearly = period.periodicity === PERIODICITY.YEARLY
  let charges = 0

  for (
    let month = new Date(from.getFullYear(), from.getMonth(), 1);
    month <= end;
    month = new Date(month.getFullYear(), month.getMonth() + 1, 1)
  ) {
    if (isYearly && month.getMonth() !== (period.paymonth ?? 0)) continue
    const charge = paymentDate(
      month.getFullYear(),
      month.getMonth(),
      period.payday ?? 1
    )
    if (charge >= from && charge <= end) charges++
  }

  return charges
}

export const unwrapSub = (
  rawSub: Contract,
  date = new Date(),
  viewerId = rawSub.userId
) => {
  const now = new Date()
  const { shares, periods, resources, providers } = rawSub

  const activePeriods = periods.filter((period) => {
    return period.to === null
  })

  if (activePeriods.length > 1) {
    throw new Error('More than one ongoing period')
  }

  const isActive = activePeriods.length === 1
  const activePeriod: RawPeriod | undefined = activePeriods[0]
  const isInactive = !isActive

  const sharesAccepted = shares.reduce(
    (acc, cur) => acc + (cur.accepted ? 1 : 0),
    0
  )
  const sharesPending = shares.reduce(
    (acc, cur) => acc + (cur.accepted === undefined ? 0 : 1),
    0
  )

  const isOngoing = activePeriods.length === 1

  // The period happening in the current reference date
  const referencePeriod: RawPeriod | undefined = periods.find((period) => {
    // date is between period from and period to
    const from = new Date(period.from)
    const to = period.to ? new Date(period.to) : null

    return to
      ? date.getTime() >= from.getTime() && date.getTime() <= to.getTime()
      : date.getTime() >= from.getTime()
  })

  const wasOngoing = referencePeriod !== undefined

  const periodicity = referencePeriod?.periodicity
  const isYearly = periodicity === 'YEARLY'

  const monthlyFee = wasOngoing
    ? isYearly
      ? 0
      : centsToEuros(referencePeriod.feeCents)
    : 0

  const yearlyFee = wasOngoing
    ? isYearly
      ? centsToEuros(referencePeriod.feeCents)
      : centsToEuros(referencePeriod.feeCents * 12)
    : 0

  const holderAmount = sharesAccepted + 1

  const startDate: Date = periods.reduce((acc, cur) => {
    const currentFrom = new Date(cur.from)

    if (acc.getTime() > currentFrom.getTime()) {
      return currentFrom
    } else {
      return acc
    }
  }, new Date())
  const hasShares = shares.length > 0
  const hasAcceptedShares = sharesAccepted > 0

  const monthlyHolderFee = sharedAmount(
    Math.round(monthlyFee * 100),
    rawSub,
    viewerId
  )
  const yearlyHolderFee = isYearly
    ? sharedAmount(Math.round(yearlyFee * 100), rawSub, viewerId)
    : centsToEuros(Math.round(monthlyHolderFee * 100) * 12)

  // Each period keeps its own price, so past price changes and pauses count as they were.
  const holderPaid = centsToEuros(
    periods.reduce(
      (total, period) =>
        total +
        countCharges(period, now) *
          Math.round(100 * sharedAmount(period.feeCents, rawSub, viewerId)),
      0
    )
  )

  const link = resources.find((r) => r.type === 'LINK')?.url

  const isPaidThisMonth = wasOngoing && getIsPaidThisMonth(referencePeriod)
  const currentMonthPaymentDate = wasOngoing
    ? getPeriodPaymentDate(referencePeriod, date)
    : null
  const currentPaymentDate = wasOngoing
    ? getPeriodPaymentDate(referencePeriod, date)
    : null
  const isPaidThisPeriod =
    currentPaymentDate && now.getTime() > currentPaymentDate.getTime()
  const nextPaymentDate = wasOngoing
    ? getNextPaymentDate(referencePeriod)
    : null

  const hasPayday =
    referencePeriod?.payday !== null && referencePeriod?.payday !== undefined

  const isPayday = currentPaymentDate?.toDateString() === now.toDateString()

  const { vendor, platform } = providers.reduce<{
    vendor?: Provider
    platform?: Provider
  }>((acc, cur) => {
    switch (cur.as) {
      case 'VENDOR':
        return {
          ...acc,
          vendor: cur.provider
        }
      case 'PLATFORM':
        return {
          ...acc,
          platform: cur.provider
        }
      case 'LENDER':
        return {
          ...acc,
          lender: cur.provider
        }
      default:
        return acc
    }
  }, {})

  return {
    contract: rawSub,
    viewerId,
    startDate,
    ...rawSub,
    providers: {
      vendor,
      platform
    },
    fee: {
      periodicity,
      monthly: monthlyFee,
      holder: isYearly ? yearlyHolderFee : monthlyHolderFee,
      yearly: yearlyFee,
      holderMonthly: monthlyHolderFee,
      holderYearly: yearlyHolderFee
    },
    payments: {
      holderPaid,
      isPaidThisMonth,
      isPaidThisPeriod
    },
    periods: {
      reference: referencePeriod,
      active: activePeriod,
      all: periods,
      isActive,
      isInactive
    },
    shares: {
      data: shares,
      holders: holderAmount,
      accepted: sharesAccepted,
      pending: sharesPending,
      rejected: shares.length - sharesAccepted - sharesPending,
      total: shares.length,
      hasAny: hasShares,
      isShared: hasAcceptedShares
    },
    time: {
      isOngoing,
      isYearly,
      isPayday,
      hasPayday,
      periodicity,
      payday: referencePeriod?.payday,
      paymonth: referencePeriod?.paymonth,
      currentMonthPaymentDate,
      currentPaymentDate,
      nextPaymentDate
    },
    resources: {
      link
    }
  }
}

export type Subscription = ReturnType<typeof unwrapSub>
