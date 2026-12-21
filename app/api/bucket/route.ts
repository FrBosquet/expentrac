import { apiResponse } from '@lib/server/api'
import { createBucket, readBuckets } from '@lib/server/buckets'

export const GET = (req: Request) => apiResponse(() => readBuckets(req))
export const POST = (req: Request) => apiResponse(() => createBucket(req))
