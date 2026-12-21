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
