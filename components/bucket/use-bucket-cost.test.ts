import { type Subscription } from '@lib/sub'

import { sub1, sub2, sub3 } from '../payplan/use-payplan.mock'
import { useBucketCost } from './use-bucket-cost'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useMemo: (fn: () => unknown) => fn()
}))

const useCost = (date: string, ...subs: unknown[]) =>
  useBucketCost(new Date(date), { loans: [], subs: subs as Subscription[] })

test('annual cost adds the twelve months from the selected one', () => {
  expect(useCost('2021-01-01', sub1, sub2)).toMatchObject({
    monthly: 200,
    annual: 3100
  })
  expect(useCost('2021-01-01', sub1, sub3)).toMatchObject({
    monthly: 250,
    annual: 3035
  })
  expect(useCost('2021-01-01')).toMatchObject({ monthly: 0, annual: 0 })
})

test.each([
  ['2021-01-01', 0],
  ['2021-06-01', 12],
  ['2021-07-01', 0]
])('a yearly charge counts once from %s', (month, monthly) => {
  const contract = {
    ...sub1.contract,
    userId: 'owner',
    shares: [],
    periods: [
      {
        ...sub1.contract.periods[0],
        from: new Date('2020-01-01'),
        to: null,
        feeCents: 1200,
        payday: 10,
        paymonth: 5,
        periodicity: 'YEARLY'
      }
    ]
  }
  expect(
    useCost(month, { ...sub1, contract, viewerId: 'owner' })
  ).toMatchObject({ monthly, annual: 12 })
})

test.each([
  ['starts before its payday', { from: '2021-01-10', payday: 15 }, 10, 120],
  ['starts after its payday', { from: '2021-01-10', payday: 5 }, 10, 120],
  ['ends after its payday', { to: '2021-01-20', payday: 15 }, 10, 10],
  ['ends before its payday', { to: '2021-01-10', payday: 15 }, 0, 0]
])('charges in the first and last month: %s', (_, dates, monthly, annual) => {
  const {
    from = '2020-01-01',
    to = null,
    payday
  } = dates as {
    from?: string
    to?: string
    payday: number
  }
  const contract = {
    ...sub1.contract,
    periods: [
      {
        ...sub1.contract.periods[0],
        from: new Date(from),
        to: to ? new Date(to) : null,
        feeCents: 1000,
        payday
      }
    ]
  }
  expect(useCost('2021-01-01', { ...sub1, contract })).toMatchObject({
    monthly,
    annual
  })
})
