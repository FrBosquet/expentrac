import { apiResponse } from '@lib/server/api'
import { draftFromText } from '@lib/server/text-entry'

export const POST = (req: Request) => apiResponse(() => draftFromText(req))
