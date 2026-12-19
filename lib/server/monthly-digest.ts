import { CONTRACT_TYPE } from '@lib/contract'
import { emailSdk } from '@lib/email'
import { prisma } from '@lib/prisma'

import { monthlySummary, type SummaryContract } from './monthly-summary'

const recipient = { select: { id: true, name: true, email: true } }

/**
 * Queues one summary per user for the month of `day` (YYYY-MM-DD). Users without
 * active subscriptions or loans are skipped. The outbox id makes reruns safe.
 */
export async function queueMonthlyDigests(day: string) {
  const month = day.slice(0, 7)
  const contracts = await prisma.contract.findMany({
    where: { type: { in: [CONTRACT_TYPE.LOAN, CONTRACT_TYPE.SUBSCRIPTION] } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    include: {
      user: recipient,
      periods: { orderBy: { from: 'asc' } },
      shares: { where: { accepted: true }, include: { to: recipient } }
    }
  })

  type Recipient = (typeof contracts)[number]['user']
  const users = new Map<
    string,
    { user: Recipient; contracts: Map<string, SummaryContract> }
  >()
  for (const contract of contracts) {
    for (const user of [contract.user, ...contract.shares.map((s) => s.to)]) {
      const entry = users.get(user.id) ?? { user, contracts: new Map() }
      entry.contracts.set(contract.id, contract)
      users.set(user.id, entry)
    }
  }

  let queued = 0
  for (const { user, contracts } of Array.from(users.values())) {
    if (!user.email) continue
    const summary = monthlySummary(
      Array.from(contracts.values()),
      month,
      user.id
    )
    if (!summary.subs.length && !summary.loans.length) continue

    const id = `monthly/${user.id}/${month}`
    if (await prisma.emailOutbox.findUnique({ where: { id } })) continue
    try {
      await emailSdk.sendMonthlyEmail(
        user.email,
        user.name ?? 'there',
        month,
        summary,
        prisma,
        id
      )
      queued++
    } catch (error) {
      // A concurrent cron may have won the unique-id insert. Other failures must surface.
      if (!(
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ))
        throw error
    }
  }
  return queued
}
