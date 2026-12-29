import { CONTRACT_TYPE } from '@lib/contract'
import { PERIODICITY } from '@lib/dates'
import { type LoanFormData, unwrapLoan } from '@lib/loan'
import { baseContract, basePeriod } from '@lib/mocks'
import { type Contract } from '@lib/models'

import {
  addMonths,
  entryDraft,
  entryProposal,
  expenseOptions,
  findExpenses
} from './text-entry-draft'
import { type ChangeFacts, type EntryFacts } from './text-entry-schema'

const today = '2026-12-29'
const providers = [
  { id: 'amazon-id', name: 'Amazon' },
  { id: 'klarna-id', name: 'Klarna' }
]

const facts = (values: Partial<EntryFacts>): EntryFacts => ({
  kind: 'loan',
  name: null,
  vendor: null,
  platform: null,
  lender: null,
  total: null,
  fee: null,
  downPayment: null,
  installments: null,
  firstPayment: null,
  lastPayment: null,
  period: null,
  payday: null,
  paymonth: null,
  otherCurrency: null,
  ...values
})
const change = (values: Partial<ChangeFacts>): ChangeFacts => ({
  name: null,
  feeMode: null,
  feeValue: null,
  from: null,
  period: null,
  payday: null,
  paymonth: null,
  vendor: null,
  platform: null,
  lender: null,
  downPayment: null,
  startDate: null,
  endDate: null,
  otherCurrency: null,
  ...values
})
const draft = (values: Partial<EntryFacts>) =>
  entryDraft(facts(values), providers, today)

// What the app makes of the loan once the form is submitted.
const saved = (values: Partial<LoanFormData>) =>
  unwrapLoan({
    ...baseContract,
    type: CONTRACT_TYPE.LOAN,
    feeCents: Math.round(Number(values.initial) * 100),
    periods: [
      {
        ...basePeriod,
        from: new Date(values.startDate!),
        to: new Date(values.endDate!),
        feeCents: Math.round(Number(values.fee) * 100)
      }
    ]
  })

test('months are added without rolling past the end of a short one', () => {
  expect(addMonths('2026-12-31', 2)).toBe('2027-02-28')
  expect(addMonths('2027-01-15', -1)).toBe('2026-12-15')
  expect(addMonths('2026-12-29', 12)).toBe('2027-12-29')
})

describe('new loans', () => {
  test('80 euros in three payments starting today add up to exactly 80', () => {
    const { kind, values } = draft({
      name: 'Batidora',
      vendor: 'amazon',
      total: 80,
      installments: 3,
      firstPayment: today
    })
    expect(kind).toBe('loan')
    expect(values).toMatchObject({
      name: 'Batidora',
      vendorId: 'amazon-id',
      initial: '26.66',
      fee: '26.67',
      startDate: '2026-12-29',
      endDate: '2027-02-28'
    })
    const loan = saved(values as Partial<LoanFormData>)
    expect(loan.payments.total).toBe(3)
    expect(loan.amount.total).toBe(80)
  })

  test('a stated payment is kept, first one included', () => {
    const { values } = draft({
      fee: 50,
      installments: 12,
      firstPayment: '2027-01-05'
    })
    expect(values).toMatchObject({
      initial: '50.00',
      fee: '50.00',
      startDate: '2027-01-05',
      endDate: '2027-12-05'
    })
    expect(saved(values as Partial<LoanFormData>).amount.total).toBe(600)
  })

  test('a down payment comes a month before the first instalment', () => {
    const { values } = draft({
      total: 1300,
      downPayment: 100,
      installments: 12,
      firstPayment: '2027-01-31'
    })
    expect(values).toMatchObject({
      initial: '100.00',
      fee: '100.00',
      startDate: '2026-12-31',
      endDate: '2027-12-31'
    })
    const loan = saved(values as Partial<LoanFormData>)
    expect(loan.payments.total).toBe(13)
    expect(loan.amount.total).toBe(1300)
  })

  test('a down payment with no dates starts today', () => {
    const { values } = draft({ total: 700, downPayment: 100, installments: 6 })
    expect(values).toMatchObject({
      startDate: today,
      endDate: '2027-06-29',
      fee: '100.00'
    })
    expect(saved(values as Partial<LoanFormData>).amount.total).toBe(700)
  })

  test('the number of payments comes from the last date or the price', () => {
    expect(
      draft({ fee: 20, firstPayment: today, lastPayment: '2027-03-29' }).values
    ).toMatchObject({ endDate: '2027-03-29' })
    expect(
      draft({ fee: 20, total: 100, firstPayment: today }).values
    ).toMatchObject({ endDate: '2027-04-29' })
  })

  test('a single payment is not counted twice', () => {
    const { values } = draft({
      total: 40,
      installments: 1,
      firstPayment: today
    })
    expect(values).toMatchObject({ initial: '0.00', fee: '40.00' })
    expect(saved(values as Partial<LoanFormData>).amount.total).toBe(40)
  })

  test('says what was assumed, missing or does not add up', () => {
    const missing = draft({ name: 'Sofá' })
    expect(missing.values).not.toHaveProperty('fee')
    expect(missing.values).not.toHaveProperty('endDate')
    expect(missing.notes.join(' ')).toMatch(/starts today/)
    expect(missing.notes.join(' ')).toMatch(/monthly payment is missing/)
    expect(missing.notes.join(' ')).toMatch(/number of payments is missing/)
    expect(
      draft({ total: 80, fee: 30, installments: 3 }).notes.join(' ')
    ).toMatch(/3 payments of .*30,00.*add up to.*90,00.*not.*80,00/)
    const unknown = draft({ vendor: 'Ikea', otherCurrency: 'USD' })
    expect(unknown.values.vendorId).toBeUndefined()
    expect(unknown.notes.join(' ')).toMatch(/Ikea.*not in the provider list/)
    expect(unknown.notes.join(' ')).toMatch(/Convert them from USD/)
  })

  test('drops values out of range instead of trusting the model', () => {
    const { values } = draft({
      total: -5,
      fee: Number.NaN,
      installments: 2.5,
      firstPayment: '2027-02-31'
    })
    expect(values).toMatchObject({ startDate: today, initial: '0.00' })
    expect(values).not.toHaveProperty('fee')
  })
})

describe('new subscriptions', () => {
  const sub = (values: Partial<EntryFacts>) =>
    draft({ kind: 'subscription', ...values })

  test('monthly, with the day of the first payment', () => {
    expect(
      sub({ name: 'Netflix', fee: 13.99, firstPayment: '2027-01-03' }).values
    ).toEqual({
      name: 'Netflix',
      vendorId: undefined,
      platformId: undefined,
      fee: '13.99',
      yearly: 'off',
      payday: '3'
    })
  })
  test('yearly months count from zero, as the form does', () => {
    expect(
      sub({ fee: 99, period: 'yearly', payday: 10, paymonth: 3 }).values
    ).toMatchObject({ yearly: 'on', payday: '10', paymonth: '2' })
  })
  test('a period the app does not have leaves the price to the user', () => {
    const result = sub({ fee: 5, period: 'other' })
    expect(result.values).not.toHaveProperty('fee')
    expect(result.notes.join(' ')).toMatch(/Only monthly and yearly/)
  })
  test('text about anything else is refused', () => {
    expect(() => draft({ kind: 'unknown' })).toThrow(/does not look like/)
  })
})

describe('changes to an existing expense', () => {
  const contract = (values: Partial<Contract> = {}): Contract => ({
    ...baseContract,
    id: 'sub',
    name: 'Streaming',
    periods: [
      {
        ...basePeriod,
        from: new Date('2025-01-01'),
        to: new Date('2025-12-31'),
        feeCents: 500
      },
      { ...basePeriod, from: new Date('2026-01-01'), feeCents: 1250 }
    ],
    shares: [{ toId: 'friend' } as Contract['shares'][number]],
    ...values
  })
  const propose = (values: Partial<ChangeFacts>, target = contract()) =>
    entryProposal(change(values), target, providers, today)

  test('a new price starts a period today and touches nothing else', () => {
    const result = propose({ feeMode: 'set', feeValue: 14, period: 'monthly' })
    expect(result.price).toEqual({ date: today, fee: '14.00' })
    expect(result.update).toBeUndefined()
    expect(result.changes).toHaveLength(1)
    expect(result.changes[0].before).toMatch(/12,50.*\/month/)
    expect(result.changes[0].after).toMatch(/14,00.*from 29 Dec 2026/)
  })
  test('differences are worked out here, in cents', () => {
    expect(propose({ feeMode: 'add', feeValue: 2.1 }).price?.fee).toBe('14.60')
    expect(propose({ feeMode: 'add', feeValue: -2 }).price?.fee).toBe('10.50')
    expect(propose({ feeMode: 'percent', feeValue: 10 }).price?.fee).toBe(
      '13.75'
    )
    expect(() => propose({ feeMode: 'add', feeValue: -20 })).toThrow(
      /No change found/
    )
  })
  test('a price cannot start before the current one', () => {
    expect(() =>
      propose({ feeMode: 'set', feeValue: 14, from: '2025-06-01' })
    ).toThrow(/started on 1 Jan 2026/)
  })
  test('other edits keep the price, the billing and the shares', () => {
    const result = propose({
      name: 'Netflix',
      vendor: 'AMAZON',
      feeMode: 'set',
      feeValue: 14
    })
    expect(result.update).toMatchObject({
      name: 'Netflix',
      vendorId: 'amazon-id',
      fee: '12.50',
      yearly: 'off',
      payday: '15',
      'sharedWith:friend': 'friend'
    })
    expect(result.price?.fee).toBe('14.00')
    expect(result.changes.map(({ label }) => label)).toEqual([
      'Name',
      'Vendor',
      'Price'
    ])
  })
  test('moving to yearly rewrites the period and says so', () => {
    const result = propose({ feeMode: 'set', feeValue: 120, period: 'yearly' })
    expect(result.price).toBeUndefined()
    expect(result.update).toMatchObject({
      yearly: 'on',
      fee: '120.00',
      payday: '15',
      paymonth: '11'
    })
    expect(result.notes.join(' ')).toMatch(/rewrites the current period/)
  })
  test('nothing to change or paused is refused', () => {
    expect(() => propose({ feeMode: 'set', feeValue: 12.5 })).toThrow(
      /No change found/
    )
    expect(() => propose({})).toThrow(/No change found/)
    expect(() =>
      propose(
        { name: 'x' },
        contract({
          periods: [{ ...basePeriod, from: new Date(), to: new Date() }]
        })
      )
    ).toThrow(/Resume the subscription/)
  })

  const loan = contract({
    type: CONTRACT_TYPE.LOAN,
    feeCents: 1000,
    periods: [
      {
        ...basePeriod,
        payday: 31,
        periodicity: null,
        from: new Date('2026-01-01'),
        to: new Date('2028-12-31'),
        feeCents: 4999
      }
    ]
  })
  test('a loan is updated whole and keeps its payday', () => {
    const result = propose(
      { feeMode: 'set', feeValue: 60, endDate: '2029-06-30', lender: 'klarna' },
      loan
    )
    expect(result.kind).toBe('loan')
    expect(result.price).toBeUndefined()
    expect(result.update).toMatchObject({
      fee: '60.00',
      initial: '10.00',
      startDate: '2026-01-01',
      endDate: '2029-06-30',
      payday: '31',
      lenderId: 'klarna-id',
      vendorId: 'NONE'
    })
  })
  test('a loan cannot end before it starts', () => {
    expect(() => propose({ endDate: '2025-01-01' }, loan)).toThrow(
      /end before it starts/
    )
  })
  test('yearly subscriptions show their month', () => {
    const yearly = contract({
      periods: [
        {
          ...basePeriod,
          from: new Date('2026-01-01'),
          periodicity: PERIODICITY.YEARLY,
          paymonth: 2,
          feeCents: 9900
        }
      ]
    })
    const [payday] = propose({ paymonth: 5 }, yearly).changes
    expect(payday).toMatchObject({
      before: 'Every 15 March',
      after: 'Every 15 May'
    })
  })
})

describe('which expense a text is about', () => {
  const expense = (
    name: string,
    { vendor, to = null }: { vendor?: string; to?: string | null } = {}
  ): Contract => ({
    ...baseContract,
    id: name,
    name,
    providers: vendor
      ? ([
          { as: 'VENDOR', provider: { name: vendor } }
        ] as Contract['providers'])
      : [],
    periods: [
      {
        ...basePeriod,
        from: new Date('2025-01-01'),
        to: to ? new Date(to) : null,
        feeCents: 1250
      }
    ]
  })
  const find = (item: string | null, ...contracts: Contract[]) =>
    findExpenses(item, contracts, today).map(({ name }) => name)

  test('the same name wins, whatever the case and accents', () => {
    expect(
      find('teléfono', expense('Telefono'), expense('Telefono de Ana'))
    ).toEqual(['Telefono'])
  })
  test('a shorter or longer name is enough', () => {
    expect(find('netflix', expense('Netflix Premium'))).toHaveLength(1)
    expect(find('la cuota de netflix', expense('Netflix'))).toHaveLength(1)
    expect(find('O2', expense('Fibra O2'), expense('Netflix'))).toEqual([])
    expect(find('O2', expense('O2'))).toEqual(['O2'])
  })
  test('small words do not match anything', () => {
    expect(find('la luz', expense('La tele'), expense('Netflix'))).toEqual([])
  })
  test('the provider counts when no name fits', () => {
    const sofa = expense('Sofa', { vendor: 'Ikea' })
    expect(find('ikea', sofa, expense('Netflix'))).toEqual(['Sofa'])
    expect(find('ikea', sofa, expense('Ikea Family'))).toEqual(['Ikea Family'])
  })
  test('every expense that fits is returned, current ones first', () => {
    expect(
      find('seguro', expense('Seguro coche'), expense('Seguro casa'))
    ).toHaveLength(2)
    const old = expense('Netflix', { to: '2025-12-31' })
    expect(find('netflix', old, expense('Netflix Premium'))).toEqual([
      'Netflix Premium'
    ])
    expect(find('netflix', old, expense('Spotify'))).toEqual(['Netflix'])
  })
  test('nothing named finds nothing', () => {
    expect(find(null, expense('Netflix'))).toEqual([])
    expect(find(' ', expense('Netflix'))).toEqual([])
  })
  test('the options are the current expenses with their price', () => {
    const options = expenseOptions(
      [
        expense('Spotify'),
        expense('Netflix'),
        expense('Old', { to: '2025-12-31' })
      ],
      today
    )
    expect(options.map(({ name }) => name)).toEqual(['Netflix', 'Spotify'])
    expect(options[0].price).toMatch(/12,50.*\/month/)
  })
})
