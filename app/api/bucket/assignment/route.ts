import { apiResponse } from '@lib/server/api'
import { assignBucket } from '@lib/server/buckets'

export const PUT = (req: Request) => apiResponse(() => assignBucket(req))
