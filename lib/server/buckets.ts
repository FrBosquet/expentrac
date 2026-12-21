import { CONTRACT_TYPE } from '@lib/contract'
import { prisma, type Prisma } from '@lib/prisma'

import { ApiError, requireUser } from './api'
import { ownedPage } from './pagination'
import { identifier, jsonObject, text } from './validation'

// WORK is income: only expenses the user owns or has accepted can be grouped.
const visibleExpense = (userId: string): Prisma.ContractWhereInput => ({
  type: { in: [CONTRACT_TYPE.LOAN, CONTRACT_TYPE.SUBSCRIPTION] },
  OR: [{ userId }, { shares: { some: { toId: userId, accepted: true } } }]
})

const itemsInclude = (userId: string) => ({
  items: {
    where: { contract: visibleExpense(userId) },
    select: { contractId: true }
  }
})

const bucketName = (value: unknown) => text(value, 'name', 50)

async function uniqueName<T>(write: Promise<T>) {
  try {
    return await write
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2002'
    )
      throw new ApiError(409, 'You already have a bucket with that name')
    throw error
  }
}

export async function readBuckets(req?: Request) {
  const userId = await requireUser(req)
  return prisma.bucket.findMany({
    ...(await ownedPage(req, (id) =>
      prisma.bucket.findFirst({ where: { id, userId }, select: { id: true } })
    )),
    where: { userId },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    include: itemsInclude(userId)
  })
}

export async function createBucket(req: Request) {
  const userId = await requireUser(req)
  const { name } = await jsonObject(req)
  return uniqueName(
    prisma.bucket.create({
      data: { userId, name: bucketName(name) },
      include: itemsInclude(userId)
    })
  )
}

export async function renameBucket(req: Request, id: string) {
  const userId = await requireUser(req)
  const { name } = await jsonObject(req)
  return uniqueName(
    prisma.bucket.update({
      where: { id: identifier(id), userId },
      data: { name: bucketName(name) },
      include: itemsInclude(userId)
    })
  )
}

// Contracts are untouched; only their grouping is removed.
export async function deleteBucket(req: Request, id: string) {
  const userId = await requireUser(req)
  return prisma.bucket.delete({
    where: { id: identifier(id), userId },
    select: { id: true }
  })
}

// Adds the contract to a bucket or takes it out; its other buckets are unaffected.
export async function assignBucket(req: Request) {
  const userId = await requireUser(req)
  const body = await jsonObject(req)
  const contractId = identifier(body.contractId)
  const bucketId = identifier(body.bucketId)
  if (typeof body.assigned !== 'boolean')
    throw new ApiError(400, 'Invalid assigned')
  const bucket = await prisma.bucket.findFirst({
    where: { id: bucketId, userId },
    select: { id: true }
  })
  if (!bucket) throw new ApiError(404, 'Bucket not found')
  if (!body.assigned) {
    await prisma.bucketItem.deleteMany({ where: { bucketId, contractId } })
    return { contractId, bucketId, assigned: false }
  }
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, ...visibleExpense(userId) },
    select: { id: true }
  })
  if (!contract) throw new ApiError(404, 'Loan or subscription not found')
  await prisma.bucketItem.upsert({
    where: { bucketId_contractId: { bucketId, contractId } },
    create: { bucketId, contractId },
    update: {}
  })
  return { contractId, bucketId, assigned: true }
}
