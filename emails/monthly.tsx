import { euroFormatter } from '@lib/currency'
import type { MonthlySummary } from '@lib/server/monthly-summary'
import { Button, Heading, Section, Text } from 'react-email'

import TemplateEmail from './template'

export interface MonthlyEmailProps {
  username: string
  /** Month name, e.g. "January" */
  month: string
  summary: MonthlySummary
}

const emptySummary: MonthlySummary = {
  subs: [],
  loans: [],
  subsTotal: 0,
  loansTotal: 0,
  total: 0
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`

const loanStatus = ({
  startsThisMonth,
  endsThisMonth,
  paymentsLeft
}: MonthlySummary['loans'][number]) => {
  if (endsThisMonth) return 'last payment'
  const left = `${plural(paymentsLeft, 'payment')} left after this month`
  return startsThisMonth ? `starts this month, ${left}` : left
}

export default function MonthlyEmail({
  username = 'Fran Bosquet',
  month = 'January',
  summary = emptySummary
}: MonthlyEmailProps) {
  const { subs, loans, subsTotal, loansTotal, total } = summary
  const annual = subs.filter(({ isYearly, due }) => isYearly && due > 0)
  const ending = loans.filter(({ endsThisMonth }) => endsThisMonth)

  // The subject carries the total, so the inbox preview breaks it down.
  const preview = [
    subs.length > 0 && `Subscriptions ${euroFormatter.format(subsTotal)}`,
    loans.length > 0 && `Loans ${euroFormatter.format(loansTotal)}`
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <TemplateEmail preview={preview || `Your ${month} summary`}>
      <Heading className="text-black text-[24px] font-normal text-center p-0 my-[30px] mx-0">
        Hi {username}
      </Heading>
      <Text className="text-black text-[14px] leading-[24px]">
        This is <strong>Fran</strong>, from <strong>Expentrac</strong>, with
        your summary for {month}. You are going to pay{' '}
        <strong>{euroFormatter.format(total)}</strong> this month.
      </Text>

      {annual.length > 0 && (
        <Section className="bg-white rounded px-[12px] text-black text-[14px] leading-[24px]">
          <Text className="text-[14px] font-semibold mb-0">
            Annual subscriptions due this month
          </Text>
          <ul className="list-disc list-inside p-0 mt-[4px]">
            {annual.map(({ id, name, due }) => (
              <li key={id}>
                <strong>{name}</strong> - {euroFormatter.format(due)}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {subs.length > 0 && (
        <Section className="text-black">
          <Text className="text-[14px] leading-[24px] mb-0">
            <strong>{plural(subs.length, 'active subscription')}</strong>:{' '}
            {euroFormatter.format(subsTotal)} this month
          </Text>
          <ul className="list-disc list-inside p-0 mt-[4px] text-[12px] leading-[20px] text-[#666666]">
            {subs.map(({ id, name, price, isYearly }) => (
              <li key={id}>
                {name} - {euroFormatter.format(price)}
                {isYearly ? ' / year' : ' / month'}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {loans.length > 0 && (
        <Section className="text-black">
          <Text className="text-[14px] leading-[24px] mb-0">
            <strong>{plural(loans.length, 'active loan')}</strong>:{' '}
            {euroFormatter.format(loansTotal)} this month
          </Text>
          {ending.length > 0 && (
            <Text className="text-[14px] leading-[24px] my-0">
              Ending this month:{' '}
              <strong>{ending.map(({ name }) => name).join(', ')}</strong>
            </Text>
          )}
          <ul className="list-disc list-inside p-0 mt-[4px] text-[12px] leading-[20px] text-[#666666]">
            {loans.map((loan) => (
              <li key={loan.id}>
                {loan.name} - {euroFormatter.format(loan.due)},{' '}
                {loanStatus(loan)}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section className="mt-[24px] mb-[24px] flex justify-center">
        <Button
          className="bg-[#000000] rounded text-white text-[12px] font-semibold no-underline text-center mr-[12px] p-3 "
          href="https://www.expentrac.app/dashboard"
        >
          Your dashboard
        </Button>
      </Section>
    </TemplateEmail>
  )
}

// Sample data for the React Email preview (pnpm email)
MonthlyEmail.PreviewProps = {
  username: 'Fran',
  month: 'January',
  summary: {
    subs: [
      { id: '1', name: 'Music', price: 10.99, due: 10.99, isYearly: false },
      { id: '2', name: 'Web domain', price: 12, due: 12, isYearly: true },
      { id: '3', name: 'Cloud storage', price: 99, due: 0, isYearly: true }
    ],
    loans: [
      {
        id: '4',
        name: 'Car',
        due: 210.5,
        paymentsLeft: 18,
        startsThisMonth: false,
        endsThisMonth: false
      },
      {
        id: '5',
        name: 'Laptop',
        due: 75,
        paymentsLeft: 0,
        startsThisMonth: false,
        endsThisMonth: true
      }
    ],
    subsTotal: 22.99,
    loansTotal: 285.5,
    total: 308.49
  }
} satisfies MonthlyEmailProps
