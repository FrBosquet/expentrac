import { apiResponse } from '@lib/server/api'
import { proposeFromText } from '@lib/server/text-entry'

interface Query {
  params: Promise<{ id: string }>
}

export const POST = (req: Request, { params }: Query) =>
  apiResponse(async () => proposeFromText(req, (await params).id))
