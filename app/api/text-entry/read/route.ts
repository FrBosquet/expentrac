import { apiResponse } from '@lib/server/api'
import { readText } from '@lib/server/text-entry'

export const POST = (req: Request) => apiResponse(() => readText(req))
