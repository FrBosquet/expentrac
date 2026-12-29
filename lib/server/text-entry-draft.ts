import { CONTRACT_TYPE } from '@lib/contract'
import { euroFormatter } from '@lib/currency'
import { PERIODICITY } from '@lib/dates'
import { type Contract } from '@lib/models'
import { centsToEuros, eurosToCents, MAX_CENTS } from '@lib/money'
import {
  type EntryChange,
  type EntryDraft,
  type EntryOption,
  type EntryProposal
} from '@lib/text-entry'

import { ApiError } from './errors'
import { type ChangeFacts, type EntryFacts } from './text-entry-schema'

const NONE = 'NONE'
const MAX_INSTALLMENTS = 600

type ProviderRef = { id: string; name: string }

// The model's answer has the right shape, not necessarily valid values: anything
// out of range counts as not said.
const toCents = (value: number | null) => {
  if (value === null || !Number.isFinite(value) || value < 0) return null
  try {
    return eurosToCents(value)
  } catch {
    return null
  }
}
const toDay = (value: string | null) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : null
}
const toInteger = (value: number | null, min: number, max: number) =>
  value !== null && Number.isInteger(value) && value >= min && value <= max
    ? value
    : null
const toName = (value: string | null) => value?.trim().slice(0, 200) || null

const input = (cents: number) => centsToEuros(cents).toFixed(2)
const money = (cents: number) => euroFormatter.format(centsToEuros(cents))
const isoDay = (date: Date | string) =>
  new Date(date).toISOString().slice(0, 10)
const dayOf = (iso: string) => Number(iso.slice(8))

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
})
const monthFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  timeZone: 'UTC'
})
const day = (iso: string) => dayFormat.format(new Date(iso))

export const addMonths = (iso: string, months: number) => {
  const [year, month, date] = iso.split('-').map(Number)
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate()
  return isoDay(
    new Date(Date.UTC(year, month - 1 + months, Math.min(date, last)))
  )
}
const monthsBetween = (from: string, to: string) => {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}

const comparable = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

const findProvider = (
  name: string | null,
  providers: ProviderRef[],
  notes: string[]
) => {
  const wanted = toName(name)
  if (!wanted) return undefined
  const found = providers.find(
    (provider) => comparable(provider.name) === comparable(wanted)
  )
  if (!found)
    notes.push(
      `“${wanted}” is not in the provider list yet. Choose Create in the form to add it.`
    )
  return found
}

const currencyNote = (currency: string | null, notes: string[]) => {
  const code = currency?.trim().toUpperCase().slice(0, 20)
  if (code && !['EUR', 'EURO', 'EUROS', '€'].includes(code))
    notes.push(`Amounts are kept in euros. Convert them from ${code}.`)
}

export function entryDraft(
  facts: EntryFacts,
  providers: ProviderRef[],
  today: string
): EntryDraft {
  if (facts.kind === 'unknown')
    throw new ApiError(
      422,
      'That does not look like a loan or a subscription. Say what it is and how much you pay.'
    )
  const notes: string[] = []
  const name = toName(facts.name)
  const common = {
    ...(name ? { name } : {}),
    vendorId: findProvider(facts.vendor, providers, notes)?.id,
    platformId: findProvider(facts.platform, providers, notes)?.id
  }
  currencyNote(facts.otherCurrency, notes)

  if (facts.kind === 'loan') {
    const lenderId = findProvider(facts.lender, providers, notes)?.id
    return {
      kind: 'loan',
      values: { ...common, lenderId, ...loanTerms(facts, today, notes) },
      notes
    }
  }

  const total = toCents(facts.fee) ?? toCents(facts.total)
  const first = toDay(facts.firstPayment)
  const yearly = facts.period === 'yearly'
  const payday = toInteger(facts.payday, 1, 31) ?? dayOf(first ?? today)
  const paymonth =
    toInteger(facts.paymonth, 1, 12) ?? Number((first ?? today).slice(5, 7))
  if (facts.period === 'other')
    notes.push(
      'Only monthly and yearly payments are supported. Enter the monthly equivalent.'
    )
  if (total === null) notes.push('The price is missing.')
  if (first && first < today)
    notes.push('It counts from today: earlier payments are not added.')
  return {
    kind: 'subscription',
    values: {
      ...common,
      ...(total !== null && facts.period !== 'other'
        ? { fee: input(total) }
        : {}),
      yearly: yearly ? 'on' : 'off',
      payday: String(payday),
      // The form counts months from zero.
      ...(yearly ? { paymonth: String(paymonth - 1) } : {})
    },
    notes
  }
}

// A loan charges `initial` on its first month and `fee` on each month after it,
// up to the end date. So N instalments with no down payment are the first one as
// `initial`, which also takes the cents left over, plus N-1 fees.
function loanTerms(facts: EntryFacts, today: string, notes: string[]) {
  const down = toCents(facts.downPayment) || null
  const total = toCents(facts.total)
  const statedFee = toCents(facts.fee) || null
  const first = toDay(facts.firstPayment)
  const last = toDay(facts.lastPayment)
  const financed = total === null ? null : Math.max(0, total - (down ?? 0))

  if (facts.period === 'yearly' || facts.period === 'other')
    notes.push('Loans are paid monthly. Check the payment and the end date.')
  if (!first && !down)
    notes.push('You did not say when the first payment is, so it starts today.')

  // With a down payment the instalments start the month after it.
  const start = first ? (down ? addMonths(first, -1) : first) : today
  const offset = down ? 1 : 0

  let count = toInteger(facts.installments, 1, MAX_INSTALLMENTS)
  if (count === null && last && last >= start)
    count = toInteger(
      monthsBetween(start, last) + 1 - offset,
      1,
      MAX_INSTALLMENTS
    )
  if (count === null && financed && statedFee)
    count = toInteger(Math.round(financed / statedFee), 1, MAX_INSTALLMENTS)

  const fee =
    statedFee ??
    (financed !== null && count ? Math.round(financed / count) : null)
  if (fee === null) notes.push('The monthly payment is missing.')

  let initial = down ?? fee ?? 0
  if (count === 1 && !down) initial = 0
  else if (!down && !statedFee && financed !== null && count && fee !== null)
    initial = Math.max(0, financed - fee * (count - 1))
  if (
    statedFee &&
    financed !== null &&
    count &&
    Math.abs(statedFee * count - financed) > count
  )
    notes.push(
      `${count} payments of ${money(statedFee)} add up to ${money(statedFee * count)}, not ${money(financed)}.`
    )
  if (!down && initial > 0 && count !== 1)
    notes.push('The first payment goes in Initial and the rest in Fee.')
  if (count === null)
    notes.push('The number of payments is missing. Pick the end date.')

  const end =
    count === null
      ? null
      : first
        ? addMonths(first, count - 1)
        : addMonths(start, count - 1 + offset)
  return {
    ...(fee !== null ? { fee: input(fee) } : {}),
    initial: input(Math.min(initial, MAX_CENTS)),
    startDate: start,
    ...(end ? { endDate: end } : {})
  }
}

const words = (name: string) => {
  const all = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
  // Leaves out "la", "de", "my"… unless there is nothing else, like "O2".
  const long = all?.filter((word) => word.length > 2)
  return long?.length ? long : (all ?? [])
}
const sharesWords = (a: string, b: string) => {
  const [one, other] = [words(a), words(b)]
  if (!one.length || !other.length) return false
  return (
    one.every((word) => other.includes(word)) ||
    other.every((word) => one.includes(word))
  )
}
const isCurrent = ({ type, periods }: Contract, today: string) =>
  periods.some(({ to }) =>
    type === CONTRACT_TYPE.LOAN
      ? to !== null && isoDay(to) >= today
      : to === null
  )

// The expenses a text may be about: those with that name, or else those whose
// name shares its words, or else those of that provider. Finished and paused
// ones only count when no current one fits.
export function findExpenses(
  item: string | null,
  contracts: Contract[],
  today: string
): Contract[] {
  const wanted = toName(item)
  if (!wanted) return []
  const rules = [
    ({ name }: Contract) => comparable(name) === comparable(wanted),
    ({ name }: Contract) => sharesWords(name, wanted),
    ({ providers }: Contract) =>
      providers.some(({ provider }) => sharesWords(provider.name, wanted))
  ]
  const current = contracts.filter((contract) => isCurrent(contract, today))
  for (const candidates of [current, contracts])
    for (const rule of rules) {
      const found = candidates.filter(rule)
      if (found.length) return found
    }
  return []
}

export const expenseOptions = (
  contracts: Contract[],
  today: string
): EntryOption[] => {
  const current = contracts.filter((contract) => isCurrent(contract, today))
  return (current.length ? current : contracts)
    .map((contract) => {
      const period =
        contract.periods.find(({ to }) => to === null) ??
        contract.periods[contract.periods.length - 1]
      const yearly =
        contract.type !== CONTRACT_TYPE.LOAN &&
        period?.periodicity === PERIODICITY.YEARLY
      return {
        id: contract.id,
        name: contract.name,
        price: period
          ? `${money(period.feeCents)}${yearly ? '/year' : '/month'}`
          : ''
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

const providerAs = (contract: Contract, as: string) =>
  contract.providers.find((provider) => provider.as === as)

export function entryProposal(
  facts: ChangeFacts,
  contract: Contract,
  providers: ProviderRef[],
  today: string
): EntryProposal {
  const isLoan = contract.type === CONTRACT_TYPE.LOAN
  const period = isLoan
    ? contract.periods[0]
    : contract.periods.find(({ to }) => to === null)
  if (!period)
    throw new ApiError(409, 'Resume the subscription before changing it')

  const changes: EntryChange[] = []
  const notes: string[] = []
  const wasYearly = period.periodicity === PERIODICITY.YEARLY
  const every = (yearly: boolean) => (isLoan || !yearly ? '/month' : '/year')
  currencyNote(facts.otherCurrency, notes)

  // The body the edit form would send with nothing touched.
  const body: Record<string, string> = {
    name: contract.name,
    fee: input(period.feeCents),
    initial: input(contract.feeCents ?? 0),
    link: contract.resources.find(({ type }) => type === 'LINK')?.url ?? '',
    vendorId: providerAs(contract, 'VENDOR')?.providerId ?? NONE,
    platformId: providerAs(contract, 'PLATFORM')?.providerId ?? NONE,
    ...Object.fromEntries(
      contract.shares.map(({ toId }) => [`sharedWith:${toId}`, toId])
    )
  }
  let updated = false
  const change = (
    label: string,
    before: string,
    after: string,
    fields: Record<string, string>
  ) => {
    if (before === after) return
    changes.push({ label, before, after })
    Object.assign(body, fields)
    updated = true
  }

  const name = toName(facts.name)
  if (name) change('Name', contract.name, name, { name })

  for (const [as, label, field, value] of [
    ['VENDOR', 'Vendor', 'vendorId', facts.vendor],
    ['PLATFORM', 'Platform', 'platformId', facts.platform],
    ['LENDER', 'Lender', 'lenderId', isLoan ? facts.lender : null]
  ] as const) {
    const current = providerAs(contract, as)
    if (isLoan && as === 'LENDER') body.lenderId = current?.providerId ?? NONE
    const found = findProvider(value, providers, notes)
    if (found && found.id !== current?.providerId)
      change(label, current?.provider.name ?? 'None', found.name, {
        [field]: found.id
      })
  }

  let yearly = wasYearly
  if (isLoan) {
    const from = isoDay(period.from)
    const to = period.to ? isoDay(period.to) : from
    Object.assign(body, {
      startDate: from,
      endDate: to,
      payday: String(period.payday ?? dayOf(from))
    })
    const startDate = toDay(facts.startDate)
    if (startDate)
      change('Start date', day(from), day(startDate), {
        startDate,
        payday: String(dayOf(startDate))
      })
    const endDate = toDay(facts.endDate)
    if (endDate) change('End date', day(to), day(endDate), { endDate })
    if (body.startDate > body.endDate)
      throw new ApiError(422, 'The loan would end before it starts')
    const down = toCents(facts.downPayment)
    if (down !== null)
      change('Initial', money(contract.feeCents ?? 0), money(down), {
        initial: input(down)
      })
    const payday = toInteger(facts.payday, 1, 31)
    if (payday)
      change('Payday', `Day ${body.payday}`, `Day ${payday}`, {
        payday: String(payday)
      })
  } else {
    if (facts.period === 'other')
      notes.push('Only monthly and yearly payments are supported.')
    else if (facts.period) yearly = facts.period === 'yearly'
    const payday =
      toInteger(facts.payday, 1, 31) ?? period.payday ?? dayOf(today)
    const paymonth =
      toInteger(facts.paymonth, 1, 12) ??
      (period.paymonth ?? Number(today.slice(5, 7)) - 1) + 1
    const when = (isYearly: boolean, date: number, month: number) =>
      isYearly
        ? `Every ${date} ${monthFormat.format(new Date(Date.UTC(2024, month - 1, 1)))}`
        : `Day ${date} of the month`
    Object.assign(body, {
      yearly: wasYearly ? 'on' : 'off',
      payday: String(period.payday ?? payday),
      ...(wasYearly ? { paymonth: String(period.paymonth ?? 0) } : {})
    })
    change(
      'Payday',
      when(wasYearly, period.payday ?? payday, (period.paymonth ?? 0) + 1),
      when(yearly, payday, paymonth),
      {
        yearly: yearly ? 'on' : 'off',
        payday: String(payday),
        ...(yearly ? { paymonth: String(paymonth - 1) } : {})
      }
    )
  }

  let price: EntryProposal['price']
  const fee = facts.period === 'other' ? null : newFee(facts, period.feeCents)
  if (fee !== null && (fee !== period.feeCents || yearly !== wasYearly)) {
    const label = isLoan ? 'Monthly payment' : 'Price'
    const before = `${money(period.feeCents)}${every(wasYearly)}`
    if (isLoan)
      notes.push(
        'A loan has a single payment amount: it changes for all of it.'
      )
    if (isLoan || yearly !== wasYearly) {
      change(label, before, `${money(fee)}${every(yearly)}`, {
        fee: input(fee)
      })
    } else {
      // A new period keeps what was paid until now at the old price.
      const from = toDay(facts.from) ?? today
      if (from < isoDay(period.from))
        throw new ApiError(
          422,
          `The current price started on ${day(isoDay(period.from))}. Choose a later date.`
        )
      price = { date: from, fee: input(fee) }
      changes.push({
        label,
        before,
        after: `${money(fee)}${every(yearly)} from ${day(from)}`
      })
    }
  } else if (yearly !== wasYearly) {
    notes.push(
      'The price stays the same. Check it, now that the period changes.'
    )
  }
  if (yearly !== wasYearly)
    notes.push(
      'Changing how often it is paid rewrites the current period instead of starting a new one.'
    )

  if (!changes.length)
    throw new ApiError(
      422,
      notes[0] ??
        'No change found in the text. Say what is different, like “it is now 14 euros a month”.'
    )
  return {
    id: contract.id,
    name: contract.name,
    kind: isLoan ? 'loan' : 'subscription',
    changes,
    notes,
    ...(updated ? { update: body } : {}),
    ...(price ? { price } : {})
  }
}

function newFee({ feeMode, feeValue }: ChangeFacts, current: number) {
  if (feeMode === null || feeValue === null || !Number.isFinite(feeValue))
    return null
  if (feeMode === 'set') return toCents(feeValue)
  const difference =
    feeMode === 'percent'
      ? Math.round((current * feeValue) / 100)
      : Math.round(feeValue * 100)
  const fee = current + difference
  return fee >= 0 && fee <= MAX_CENTS ? fee : null
}
