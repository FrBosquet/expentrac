import { CONTRACT_TYPE } from '@lib/contract'
import { PERIODICITY } from '@lib/dates'
import { basePeriod } from '@lib/mocks'
import { type RawPeriod } from '@lib/models'

import { monthlySummary, type SummaryContract } from './monthly-summary'

const contract = (
  type: CONTRACT_TYPE,
  periods: Array<Partial<RawPeriod>>,
  rest: Partial<SummaryContract> = {}
): SummaryContract => ({
  id: 'contract',
  userId: 'owner',
  name: 'Fixture',
  type,
  feeCents: 0,
  shares: [],
  periods: periods.map((period) => ({
    ...basePeriod,
    from: new Date('2026-01-01'),
    feeCents: 1000,
    ...period
  })),
  ...rest
})
const sub = (...periods: Array<Partial<RawPeriod>>) =>
  contract(CONTRACT_TYPE.SUBSCRIPTION, periods)
const loan = (from: string, to: string, feeCents = 0) =>
  contract(
    CONTRACT_TYPE.LOAN,
    [{ from: new Date(from), to: new Date(to), feeCents: 5000 }],
    { feeCents }
  )

test('annual subscriptions are listed every month but only charged when due', () => {
  const yearly = sub({ periodicity: PERIODICITY.YEARLY, paymonth: 2 })
  expect(monthlySummary([yearly], '2027-03', 'owner')).toMatchObject({
    subs: [{ price: 10, due: 10, isYearly: true }],
    subsTotal: 10
  })
  expect(monthlySummary([yearly], '2027-02', 'owner')).toMatchObject({
    subs: [{ price: 10, due: 0, isYearly: true }],
    subsTotal: 0
  })
})

test('paused subscriptions are excluded and price changes charge one price', () => {
  const paused = sub({ to: new Date('2026-12-20') })
  expect(monthlySummary([paused], '2027-01', 'owner').subs).toEqual([])

  const changed = sub(
    { to: new Date('2027-01-09') },
    { from: new Date('2027-01-10'), feeCents: 1200 }
  )
  expect(monthlySummary([changed], '2027-01', 'owner')).toMatchObject({
    subs: [{ price: 12, due: 12 }],
    subsTotal: 12
  })
})

test('payday 31 is charged in shorter months', () => {
  expect(
    monthlySummary([sub({ payday: 31 })], '2027-02', 'owner').subsTotal
  ).toBe(10)
})

test.each([
  ['2026-12', []],
  ['2027-01', [{ due: 20, paymentsLeft: 3, startsThisMonth: true }]],
  ['2027-02', [{ due: 50, paymentsLeft: 2, endsThisMonth: false }]],
  ['2027-04', [{ due: 50, paymentsLeft: 0, endsThisMonth: true }]],
  ['2027-05', []]
])('loan payments in %s', (month, loans) => {
  expect(
    monthlySummary([loan('2027-01-10', '2027-04-10', 2000)], month, 'owner')
      .loans
  ).toMatchObject(loans)
})

test('loan months follow the Madrid calendar', () => {
  // Midnight on 1 February and 1 April in Madrid
  const midnight = loan('2027-01-31T23:00:00Z', '2027-03-31T22:00:00Z')
  expect(monthlySummary([midnight], '2027-01', 'owner').loans).toEqual([])
  expect(monthlySummary([midnight], '2027-04', 'owner').loans).toMatchObject([
    { endsThisMonth: true }
  ])
})

test('shared contracts charge each viewer their own part', () => {
  const shared = {
    ...sub({ feeCents: 1001 }),
    shares: [
      { toId: 'recipient', accepted: true },
      { toId: 'pending', accepted: null }
    ]
  }
  const totals = ['owner', 'recipient'].map(
    (viewer) => monthlySummary([shared], '2027-01', viewer).total
  )
  expect(totals).toEqual([5.01, 5])
})

test('totals add subscriptions and loans and ignore work contracts', () => {
  expect(
    monthlySummary(
      [
        sub({}),
        loan('2026-01-10', '2028-01-10'),
        contract(CONTRACT_TYPE.WORK, [{}])
      ],
      '2027-01',
      'owner'
    )
  ).toMatchObject({ subsTotal: 10, loansTotal: 50, total: 60 })
})
