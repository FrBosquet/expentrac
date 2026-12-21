import { getCharges, paymentDate } from './dates'
import { unwrapLoan } from './loan'
import { unwrapSub } from './sub'
import { baseContract, basePeriod } from './mocks'

afterEach(() => jest.useRealTimers())
test.each([
  [2026, 1, 31, 28],
  [2024, 1, 31, 29],
  [2026, 3, 31, 30],
  [2026, 12, 31, 31]
])(
  'scheduled days clamp in year %s month %s',
  (year, month, payday, expected) => {
    const result = paymentDate(year, month, payday)
    expect(result.getDate()).toBe(expected)
    expect(result.getMonth()).toBe(((month % 12) + 12) % 12)
  }
)
test('loan and subscription previews honor day 31 without rolling past February', () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 1, 28, 12))
  const periods = [
    {
      ...basePeriod,
      from: new Date(2026, 0, 1),
      to: new Date(2028, 11, 31),
      feeCents: 1001,
      payday: 31
    }
  ]
  const loan = unwrapLoan(
    { ...baseContract, type: 'LOAN', periods },
    new Date(2026, 1, 1)
  )
  expect(loan.time.payday).toBe(31)
  expect(loan.time.currentMonthPaymentDate.getDate()).toBe(28)
  expect(loan.time.nextPaymentDate.getMonth()).toBe(2)
  expect(loan.time.nextPaymentDate.getDate()).toBe(31)
  const sub = unwrapSub(
    { ...baseContract, periods: [{ ...periods[0], to: null }] },
    new Date(2026, 1, 1)
  )
  expect(sub.time.isPayday).toBe(true)
  expect(sub.time.nextPaymentDate?.getDate()).toBe(31)
  expect(sub.time.nextPaymentDate?.getMonth()).toBe(2)
})
test('yearly leap-day payments retain their scheduled month across years', () => {
  jest.useFakeTimers().setSystemTime(new Date(2024, 2, 1, 12))
  const sub = unwrapSub(
    {
      ...baseContract,
      periods: [
        {
          ...basePeriod,
          from: new Date(2023, 0, 1),
          payday: 29,
          paymonth: 1,
          periodicity: 'YEARLY'
        }
      ]
    },
    new Date(2024, 1, 1)
  )
  expect(sub.time.nextPaymentDate?.getFullYear()).toBe(2025)
  expect(sub.time.nextPaymentDate?.getMonth()).toBe(1)
  expect(sub.time.nextPaymentDate?.getDate()).toBe(28)
})

describe('amount already paid for a subscription', () => {
  const paid = (
    periods: Array<Partial<typeof basePeriod> | Record<string, unknown>>,
    selected = new Date(2026, 11, 1),
    contract = {},
    viewer?: string
  ) =>
    unwrapSub(
      {
        ...baseContract,
        ...contract,
        periods: periods.map((period) => ({ ...basePeriod, ...period })) as any
      },
      selected,
      viewer
    ).payments.holderPaid
  const yearly = {
    from: new Date(2025, 0, 1),
    feeCents: 1800,
    payday: 8,
    paymonth: 11,
    periodicity: 'YEARLY'
  }
  beforeEach(() =>
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 21, 12))
  )

  test('yearly fees count once a year, whichever month is selected', () => {
    expect(paid([yearly])).toBe(36)
    expect(paid([yearly], new Date(2026, 4, 1))).toBe(36)
    expect(paid([{ ...yearly, payday: 22 }])).toBe(18)
    expect(paid([{ ...yearly, from: new Date(2026, 11, 9) }])).toBe(18)
  })

  test('monthly fees keep past prices and skip pauses', () => {
    expect(
      paid([
        {
          from: new Date(2026, 0, 1),
          to: new Date(2026, 2, 14),
          feeCents: 1000
        },
        {
          from: new Date(2026, 2, 15),
          to: new Date(2026, 3, 30),
          feeCents: 1200
        },
        { from: new Date(2026, 9, 16), feeCents: 1500 }
      ])
    ).toBe(10 * 2 + 12 * 2 + 15 * 3)
  })

  test('each participant only counts their own part', () => {
    const contract = {
      shares: [{ toId: '2', accepted: true }]
    }
    const period = [{ from: new Date(2026, 10, 1), feeCents: 1001 }]
    expect(paid(period, undefined, contract)).toBe(10.02)
    expect(paid(period, undefined, contract, '2')).toBe(10)
  })
})

describe('charge in the selected month', () => {
  const read = (periods: unknown[], selected = new Date(2026, 11, 1)) => {
    const { fee, payments } = unwrapSub(
      { ...baseContract, periods } as unknown as typeof baseContract,
      selected
    )
    return [fee.holderMonthly, payments.isCharged]
  }
  const december = {
    ...basePeriod,
    from: new Date(2026, 11, 10),
    feeCents: 2200
  }

  test('a period starting mid-month applies to that whole month', () => {
    expect(read([december])).toEqual([22, true])
    expect(read([{ ...december, payday: 5 }])).toEqual([22, true])
    expect(read([{ ...december, payday: 5 }], new Date(2027, 0, 1))).toEqual([
      22,
      true
    ])
    expect(read([december], new Date(2026, 10, 1))).toEqual([0, false])
  })

  test('a resumed subscription uses its new period', () => {
    const october = {
      ...basePeriod,
      from: new Date(2026, 9, 1),
      to: new Date(2026, 9, 31),
      feeCents: 2300
    }
    expect(read([october, december])).toEqual([22, true])
    expect(read([october, december], new Date(2026, 10, 1))).toEqual([0, false])
  })

  test('the last month is charged only when the payday comes before the end', () => {
    const ending = {
      ...basePeriod,
      from: new Date(2026, 0, 1),
      to: new Date(2026, 11, 20),
      feeCents: 900
    }
    expect(read([ending])).toEqual([9, true])
    expect(read([{ ...ending, payday: 25 }])).toEqual([9, false])
  })

  test('signing up after the payday is the first payment', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 21, 12))
    const at = (periods: unknown[], selected = new Date(2026, 11, 1)) =>
      unwrapSub(
        { ...baseContract, periods } as unknown as typeof baseContract,
        selected
      )
    const late = { ...december, payday: 5 }
    expect(at([late]).payments.holderPaid).toBe(22)
    expect(at([late]).payments.isPaidThisPeriod).toBe(true)
    expect(at([late]).time.currentPaymentDate?.getDate()).toBe(10)
    const january = at([late], new Date(2027, 0, 1))
    expect(january.time.currentPaymentDate?.getDate()).toBe(5)

    const yearly = { ...late, paymonth: 11, periodicity: 'YEARLY' }
    expect(at([yearly]).payments.holderPaid).toBe(22)
    expect(at([{ ...yearly, paymonth: 3 }]).payments.holderPaid).toBe(0)
  })

  test('a price change after the payday does not charge the month twice', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 21, 12))
    const old = {
      ...basePeriod,
      from: new Date(2026, 10, 1),
      to: new Date(2026, 11, 9),
      feeCents: 1000,
      payday: 5
    }
    const periods = [old, { ...december, payday: 5 }]
    for (const order of [periods, periods.toReversed()]) {
      expect(read(order)).toEqual([10, true])
      expect(read(order, new Date(2027, 0, 1))).toEqual([22, true])
    }
    const { payments } = unwrapSub({
      ...baseContract,
      periods
    } as unknown as typeof baseContract)
    expect(payments.holderPaid).toBe(20)
  })
})

describe('payment history', () => {
  const list = (periods: unknown[]) =>
    getCharges(
      periods as Parameters<typeof getCharges>[0],
      new Date(2026, 1, 1),
      12
    ).map(({ date, period }) => [
      date.getMonth() + 1,
      date.getDate(),
      period.feeCents
    ])

  test('a yearly plan lists one charge a year', () => {
    const yearly = {
      ...basePeriod,
      from: new Date(2025, 0, 1),
      feeCents: 6000,
      payday: 8,
      paymonth: 1,
      periodicity: 'YEARLY'
    }
    expect(list([yearly])).toEqual([[2, 8, 6000]])
  })

  test('a monthly plan follows price changes, pauses and short months', () => {
    expect(
      list([
        {
          ...basePeriod,
          from: new Date(2025, 0, 1),
          to: new Date(2026, 2, 31),
          feeCents: 1000,
          payday: 31
        },
        {
          ...basePeriod,
          from: new Date(2026, 10, 20),
          feeCents: 1200,
          payday: 5
        }
      ])
    ).toEqual([
      [2, 28, 1000],
      [3, 31, 1000],
      [11, 20, 1200],
      [12, 5, 1200],
      [1, 5, 1200]
    ])
  })
})
