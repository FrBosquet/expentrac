import { centsToEuros } from '@lib/money'
import { useDate } from '@components/date/context'
import { Tooltip } from '@components/Tooltip'
import { Card, CardContent, CardHeader, CardTitle } from '@components/ui/card'
import { euroFormatter } from '@lib/currency'
import { getCharges } from '@lib/dates'
import { type Subscription } from '@lib/sub'

interface Props {
  sub: Subscription
  className?: string
}

const thisMonth = new Date()
thisMonth.setDate(1)
const today = new Date()

export const SubPayplan = ({ sub, className }: Props) => {
  const { date } = useDate()

  // Ten months back and one ahead, listing only the months with a charge.
  const payplan = getCharges(
    sub.periods.all,
    new Date(date.getFullYear(), date.getMonth() - 10, 1),
    12
  ).map(({ date, period }) => ({
    date,
    amount: centsToEuros(period.feeCents)
  }))

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Payment history</CardTitle>
      </CardHeader>
      <CardContent>
        <section className="flex max-h-[500px] flex-col gap-2 overflow-y-auto">
          {payplan.reverse().map((payment, index) => {
            const { date: paymentDate, amount } = payment

            const isPaid = paymentDate < today

            const isThisMonth =
              paymentDate.getMonth() === thisMonth.getMonth() &&
              paymentDate.getFullYear() === thisMonth.getFullYear()
            const isNextMonth =
              paymentDate.getMonth() === thisMonth.getMonth() + 1 &&
              paymentDate.getFullYear() === thisMonth.getFullYear()

            const tooltipContent = (
              <aside>
                <p>{isPaid ? 'Paid' : 'Upcoming'}</p>
              </aside>
            )

            return (
              <Tooltip key={index} tooltip={tooltipContent}>
                <article
                  className="flex flex-row items-center justify-between p-1 text-xs font-semibold uppercase hover:bg-theme-back data-[paid=true]:text-expentrac-800"
                  data-paid={isPaid}
                >
                  <p>
                    {paymentDate.toLocaleDateString('default', {
                      day: '2-digit',
                      month: 'short',
                      year:
                        paymentDate.getFullYear() !== date.getFullYear()
                          ? '2-digit'
                          : undefined
                    })}
                    {isThisMonth ? (
                      <span className="text-xs opacity-70"> (this month)</span>
                    ) : null}
                    {isNextMonth ? (
                      <span className="text-xs opacity-70"> (next month)</span>
                    ) : null}
                  </p>
                  <p>{euroFormatter.format(amount)}</p>
                </article>
              </Tooltip>
            )
          })}
        </section>
      </CardContent>
    </Card>
  )
}
