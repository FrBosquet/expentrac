import { getServerSession } from 'next-auth'
import { notificationSdk } from '@lib/notification'
import { prisma } from '@lib/prisma'
import { acknowledgeShareInvitations } from './share-notifications'
import { NOTIFICATION_TYPE, SHARE_STATE } from '@types'
import {
  assignBucket,
  createBucket,
  deleteBucket,
  readBuckets,
  renameBucket
} from './buckets'
import { recordInvitations } from './invitations'
import { queueMonthlyDigests } from './monthly-digest'
import { deliverOutbox } from './outbox'
import { createAuthUser } from './auth-user'
import { assertDatabaseReady } from './schema-state'

jest.mock('@lib/auth', () => ({ authOptions: {} }))
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))

let failRender = false
jest.mock('@lib/server/outbox', () => ({ deliverOutbox: jest.fn() }))
jest.mock('@lib/email', () => ({
  emailSdk: {
    sendWelcome: async (
      _to: string,
      _name: string,
      db: typeof prisma,
      id: string
    ) => {
      if (failRender) throw new Error('render failure')
      return db.emailOutbox.create({
        data: {
          id,
          to: 'fixture@example.test',
          subject: 'Welcome fixture',
          html: '<p>Welcome</p>'
        }
      })
    },
    sendDailyEmail: async (
      _to: string,
      _name: string,
      _loans: unknown,
      _subs: unknown,
      db: typeof prisma,
      id: string
    ) =>
      db.emailOutbox.create({
        data: {
          id,
          to: 'fixture@example.test',
          subject: 'Daily fixture',
          html: '<p>Daily</p>'
        }
      }),
    sendMonthlyEmail: async (
      to: string,
      _name: string,
      _month: string,
      summary: { total: number },
      db: typeof prisma,
      id: string
    ) =>
      db.emailOutbox.create({
        data: { id, to, subject: String(summary.total), html: '<p>Monthly</p>' }
      }),
    sendGenericEmail: async (
      _to: string,
      _name: string,
      _message: string,
      db: typeof prisma,
      id: string
    ) => {
      if (failRender) throw new Error('render failure')
      return db.emailOutbox.create({
        data: {
          id,
          to: 'fixture@example.test',
          subject: 'Fixture',
          html: '<p>Test</p>'
        }
      })
    }
  }
}))
const local = process.env.EXPENTRAC_TEST_DB === 'true'
const suite = local ? describe : describe.skip

suite('isolated database transactions', () => {
  beforeAll(async () => {
    const url = new URL(process.env.POSTGRES_PRISMA_URL!)
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/audit')
      throw new Error('Disposable database required')
    await prisma.user.create({
      data: { id: 'fixture-user', email: 'fixture@example.test' }
    })
  })
  afterAll(async () => {
    await prisma.$disconnect()
  })

  test.each([true, false])(
    'invitation response %s and acknowledgement commit or roll back together',
    async (accepted) => {
      const suffix = String(accepted)
      const ownerId = `atomic-share-owner-${suffix}`
      const shareId = `atomic-share-${suffix}`
      await prisma.user.create({ data: { id: ownerId } })
      await prisma.contract.create({
        data: {
          id: `atomic-contract-${suffix}`,
          userId: ownerId,
          type: 'LOAN',
          name: 'Atomic fixture',
          feeCents: 0,
          shares: {
            create: { id: shareId, fromId: ownerId, toId: 'fixture-user' }
          }
        }
      })
      const invitation = await prisma.notification.create({
        data: {
          userId: 'fixture-user',
          type: NOTIFICATION_TYPE.LOAN_SHARE,
          date: new Date(),
          payload: JSON.stringify({
            share: { id: shareId },
            state: SHARE_STATE.PENDING,
            preview: { name: 'Preserved preview' }
          })
        }
      })
      const unrelated = await prisma.notification.create({
        data: {
          userId: 'fixture-user',
          type: NOTIFICATION_TYPE.LOAN_SHARE,
          date: new Date(),
          payload: JSON.stringify({ share: { id: 'another-share' } })
        }
      })
      const otherUser = await prisma.notification.create({
        data: {
          userId: ownerId,
          type: NOTIFICATION_TYPE.LOAN_SHARE,
          date: new Date(),
          payload: JSON.stringify({ share: { id: shareId } })
        }
      })
      await expect(
        prisma.$transaction(async (db) => {
          await db.share.update({ where: { id: shareId }, data: { accepted } })
          await acknowledgeShareInvitations(
            db,
            'fixture-user',
            shareId,
            accepted
          )
          throw new Error('Forced rollback')
        })
      ).rejects.toThrow('Forced rollback')
      expect(
        (await prisma.share.findUniqueOrThrow({ where: { id: shareId } }))
          .accepted
      ).toBeNull()
      expect(
        (
          await prisma.notification.findUniqueOrThrow({
            where: { id: invitation.id }
          })
        ).ack
      ).toBe(false)
      await prisma.$transaction(async (db) => {
        await db.share.update({ where: { id: shareId }, data: { accepted } })
        await acknowledgeShareInvitations(db, 'fixture-user', shareId, accepted)
      })
      const confirmed = await prisma.notification.findUniqueOrThrow({
        where: { id: invitation.id }
      })
      expect(confirmed.ack).toBe(true)
      expect(JSON.parse(confirmed.payload as string)).toMatchObject({
        state: accepted ? SHARE_STATE.ACCEPTED : SHARE_STATE.REJECTED,
        preview: { name: 'Preserved preview' }
      })
      expect(
        (
          await prisma.notification.findUniqueOrThrow({
            where: { id: unrelated.id }
          })
        ).ack
      ).toBe(false)
      expect(
        (
          await prisma.notification.findUniqueOrThrow({
            where: { id: otherUser.id }
          })
        ).ack
      ).toBe(false)
      await prisma.$transaction((db) =>
        acknowledgeShareInvitations(db, 'fixture-user', shareId, accepted)
      )
      expect(
        (
          await prisma.notification.findUniqueOrThrow({
            where: { id: invitation.id }
          })
        ).payload
      ).toEqual(confirmed.payload)
    }
  )

  test('notification and email snapshot are committed together', async () => {
    const notification = await notificationSdk.create('fixture-user', true, {
      type: NOTIFICATION_TYPE.GENERIC,
      message: 'Fixture'
    })
    expect(
      await prisma.notification.findUnique({ where: { id: notification!.id } })
    ).not.toBeNull()
    expect(
      await prisma.emailOutbox.findUnique({ where: { id: notification!.id } })
    ).not.toBeNull()
  })

  test('a rendering failure rolls back the notification as well', async () => {
    const before = await prisma.notification.count()
    failRender = true
    await expect(
      notificationSdk.create('fixture-user', true, {
        type: NOTIFICATION_TYPE.GENERIC,
        message: 'Must rollback'
      })
    ).rejects.toThrow('render failure')
    expect(await prisma.notification.count()).toBe(before)
    failRender = false
  })

  test('the database rejects duplicate durable delivery keys', async () => {
    const data = {
      id: 'unique-delivery',
      to: 'fixture@example.test',
      subject: 'Fixture',
      html: '<p>Test</p>'
    }
    await prisma.emailOutbox.create({ data })
    await expect(prisma.emailOutbox.create({ data })).rejects.toMatchObject({
      code: 'P2002'
    })
  })

  test('render failure rolls back the domain mutation and invitation accounting too', async () => {
    failRender = true
    await expect(
      prisma.$transaction(
        async (db) => {
          await recordInvitations(db, 'fixture-user', 1)
          await db.contract.create({
            data: {
              id: 'must-rollback',
              userId: 'fixture-user',
              name: 'Rollback fixture',
              type: 'LOAN'
            }
          })
          await notificationSdk.create(
            'fixture-user',
            true,
            { type: NOTIFICATION_TYPE.GENERIC, message: 'Rollback all' },
            db
          )
        },
        { isolationLevel: 'Serializable' }
      )
    ).rejects.toThrow('render failure')
    failRender = false
    expect(
      await prisma.contract.findUnique({ where: { id: 'must-rollback' } })
    ).toBeNull()
    expect(await prisma.invitationEvent.count()).toBe(0)
  })

  test('invitation quota counts persisted attempts and leaves existing recipients free', async () => {
    await prisma.$transaction(
      (db) => recordInvitations(db, 'fixture-user', 20),
      { isolationLevel: 'Serializable' }
    )
    await expect(
      prisma.$transaction((db) => recordInvitations(db, 'fixture-user', 0))
    ).resolves.toBeUndefined()
    await expect(
      prisma.$transaction((db) => recordInvitations(db, 'fixture-user', 1), {
        isolationLevel: 'Serializable'
      })
    ).rejects.toMatchObject({ status: 429 })
    expect(await prisma.invitationEvent.count()).toBe(20)
  })

  test('concurrent invitation bursts cannot exceed the quota', async () => {
    await prisma.user.create({ data: { id: 'concurrent-owner' } })
    const outcomes = await Promise.allSettled(
      [1, 2].map(() =>
        prisma.$transaction(
          (db) => recordInvitations(db, 'concurrent-owner', 12),
          { isolationLevel: 'Serializable' }
        )
      )
    )
    expect(
      outcomes.filter((outcome) => outcome.status === 'fulfilled')
    ).toHaveLength(1)
    expect(
      await prisma.invitationEvent.count({
        where: { userId: 'concurrent-owner' }
      })
    ).toBe(12)
  })

  test('daily digests enqueue without a per-user delivery pass', async () => {
    jest.clearAllMocks()
    await notificationSdk.create('fixture-user', true, {
      type: NOTIFICATION_TYPE.DAILY,
      day: '2026-10-15',
      loans: [],
      subs: []
    })
    expect(
      await prisma.emailOutbox.findUnique({
        where: { id: 'daily/fixture-user/2026-10-15' }
      })
    ).not.toBeNull()
    expect(deliverOutbox).not.toHaveBeenCalled()
  })

  test('monthly digests reach owners and accepted recipients once', async () => {
    const users = ['owner', 'accepted', 'pending', 'idle'].map((name) => ({
      id: `monthly-${name}`,
      name,
      email: `monthly-${name}@example.test`
    }))
    await prisma.user.createMany({ data: users })
    await prisma.contract.create({
      data: {
        userId: 'monthly-owner',
        name: 'Shared subscription',
        type: 'SUBSCRIPTION',
        periods: {
          create: {
            from: new Date('2026-01-01'),
            feeCents: 1001,
            payday: 5,
            periodicity: 'MONTHLY'
          }
        },
        shares: {
          create: [
            {
              fromId: 'monthly-owner',
              toId: 'monthly-accepted',
              accepted: true
            },
            { fromId: 'monthly-owner', toId: 'monthly-pending' }
          ]
        }
      }
    })
    await queueMonthlyDigests('2027-01-01')
    expect(await queueMonthlyDigests('2027-01-01')).toBe(0)
    const queued = await prisma.emailOutbox.findMany({
      where: { id: { startsWith: 'monthly/monthly-' } },
      orderBy: { id: 'asc' },
      select: { id: true, to: true, subject: true }
    })
    expect(queued).toEqual([
      {
        id: 'monthly/monthly-accepted/2027-01',
        to: 'monthly-accepted@example.test',
        subject: '5'
      },
      {
        id: 'monthly/monthly-owner/2027-01',
        to: 'monthly-owner@example.test',
        subject: '5.01'
      }
    ])
  })

  test('new OAuth users and welcome work commit together without provider delivery', async () => {
    jest.clearAllMocks()
    const user = await createAuthUser({
      email: 'auth-fixture@example.test',
      name: 'Auth fixture',
      image: null,
      emailVerified: null
    })
    expect(
      await prisma.emailOutbox.findUnique({
        where: { id: `welcome/${user.id}` }
      })
    ).not.toBeNull()
    expect(deliverOutbox).not.toHaveBeenCalled()
  })

  test('welcome rendering failure cannot leave a new unlinked OAuth user behind', async () => {
    failRender = true
    await expect(
      createAuthUser({
        email: 'auth-rollback@example.test',
        name: 'Rollback fixture',
        image: null,
        emailVerified: null
      })
    ).rejects.toThrow('render failure')
    failRender = false
    expect(
      await prisma.user.findUnique({
        where: { email: 'auth-rollback@example.test' }
      })
    ).toBeNull()
  })

  test.each([
    'ALTER TABLE "Period" ALTER COLUMN fee TYPE DOUBLE PRECISION',
    'DROP TABLE "EmailOutbox"'
  ])('old or partial schemas are refused before a write: %s', async (sql) => {
    await expect(
      prisma.$transaction(async (db) => {
        await db.$executeRawUnsafe(sql)
        await assertDatabaseReady(db)
        await db.contract.create({
          data: {
            id: 'must-not-write-old-schema',
            userId: 'fixture-user',
            type: 'LOAN',
            name: 'Must not write'
          }
        })
      })
    ).rejects.toMatchObject({ status: 503 })
    expect(
      await prisma.contract.findUnique({
        where: { id: 'must-not-write-old-schema' }
      })
    ).toBeNull()
    await expect(assertDatabaseReady()).resolves.toBeUndefined()
  })

  test('buckets are private and only hold expenses their user can see', async () => {
    const as = (id: string) =>
      jest.mocked(getServerSession).mockResolvedValue({ user: { id } })
    const body = (value: unknown) =>
      new Request('http://localhost/', {
        method: 'POST',
        body: JSON.stringify(value)
      })
    await prisma.user.createMany({
      data: [{ id: 'bucket-owner' }, { id: 'bucket-guest' }]
    })
    await prisma.contract.createMany({
      data: [
        { id: 'bucket-loan', type: 'LOAN' },
        { id: 'bucket-sub', type: 'SUBSCRIPTION' },
        { id: 'bucket-work', type: 'WORK' }
      ].map((data) => ({ ...data, name: data.id, userId: 'bucket-owner' }))
    })
    await prisma.share.create({
      data: {
        id: 'bucket-share',
        contractId: 'bucket-loan',
        fromId: 'bucket-owner',
        toId: 'bucket-guest'
      }
    })

    as('bucket-owner')
    const domains = await createBucket(body({ name: ' Domains ' }))
    const home = await createBucket(body({ name: 'Home' }))
    expect(domains).toMatchObject({ name: 'Domains', items: [] })
    await expect(createBucket(body({ name: 'Home' }))).rejects.toMatchObject({
      status: 409
    })
    await expect(
      renameBucket(body({ name: 'Home' }), domains.id)
    ).rejects.toMatchObject({ status: 409 })
    await expect(
      assignBucket(
        body({ contractId: 'bucket-work', bucketId: home.id, assigned: true })
      )
    ).rejects.toMatchObject({ status: 404 })

    // A contract can sit in several buckets, and repeating an assignment is harmless.
    for (const bucketId of [domains.id, home.id, home.id])
      await assignBucket(
        body({ contractId: 'bucket-loan', bucketId, assigned: true })
      )
    await assignBucket(
      body({ contractId: 'bucket-sub', bucketId: home.id, assigned: true })
    )
    const [first, second] = await readBuckets()
    expect(first.items).toEqual([{ contractId: 'bucket-loan' }])
    expect(second.items).toHaveLength(2)
    await assignBucket(
      body({ contractId: 'bucket-sub', bucketId: home.id, assigned: false })
    )
    await assignBucket(
      body({ contractId: 'bucket-loan', bucketId: domains.id, assigned: false })
    )
    expect((await readBuckets()).map((bucket) => bucket.items)).toEqual([
      [],
      [{ contractId: 'bucket-loan' }]
    ])
    await expect(
      assignBucket(body({ contractId: 'bucket-loan', bucketId: home.id }))
    ).rejects.toMatchObject({ status: 400 })

    as('bucket-guest')
    expect(await readBuckets()).toEqual([])
    const mine = await createBucket(body({ name: 'Home' }))
    await expect(
      assignBucket(
        body({ contractId: 'bucket-loan', bucketId: mine.id, assigned: true })
      )
    ).rejects.toMatchObject({ status: 404 })
    const setAccepted = (accepted: boolean) =>
      prisma.share.update({ where: { id: 'bucket-share' }, data: { accepted } })
    await setAccepted(true)
    await assignBucket(
      body({ contractId: 'bucket-loan', bucketId: mine.id, assigned: true })
    )
    await expect(
      assignBucket(
        body({ contractId: 'bucket-loan', bucketId: home.id, assigned: true })
      )
    ).rejects.toMatchObject({ status: 404 })
    await expect(
      assignBucket(
        body({ contractId: 'bucket-loan', bucketId: home.id, assigned: false })
      )
    ).rejects.toMatchObject({ status: 404 })
    await expect(
      renameBucket(body({ name: 'Taken' }), home.id)
    ).rejects.toMatchObject({ code: 'P2025' })
    await expect(deleteBucket(body({}), home.id)).rejects.toMatchObject({
      code: 'P2025'
    })
    expect((await readBuckets())[0].items).toHaveLength(1)
    await setAccepted(false)
    expect((await readBuckets())[0].items).toEqual([])

    as('bucket-owner')
    expect((await readBuckets())[1].items).toHaveLength(1)
    await deleteBucket(body({}), home.id)
    expect(await prisma.contract.count({ where: { id: 'bucket-loan' } })).toBe(
      1
    )
  })
})
