import { apiResponse } from '@lib/server/api'
import { deleteBucket, renameBucket } from '@lib/server/buckets'

interface Query {
  params: Promise<{ id: string }>
}

export const PATCH = (req: Request, { params }: Query) =>
  apiResponse(async () => renameBucket(req, (await params).id))
export const DELETE = (req: Request, { params }: Query) =>
  apiResponse(async () => deleteBucket(req, (await params).id))
