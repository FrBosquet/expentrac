import 'server-only'

import { generateText, Output } from 'ai'
import { type z } from 'zod'

import { ApiError } from './errors'

const model = () => process.env.TEXT_ENTRY_MODEL?.trim() || null

// Without a model the feature does not exist: no button and no endpoint.
export const textEntryEnabled = () => model() !== null

// Bedrock only, without retention or training. If the gateway cannot honour it
// the call fails: it must never fall back to another provider.
const routing = () => {
  const geoRegion = process.env.TEXT_ENTRY_REGION?.trim()
  return {
    only: ['bedrock'],
    zeroDataRetention: true,
    disallowPromptTraining: true,
    ...(geoRegion ? { inferenceRegion: { scope: 'zone', geoRegion } } : {})
  }
}

const weekday = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  timeZone: 'UTC'
})

export const modelDeadline = () => AbortSignal.timeout(12_000)

export async function extractFacts<T>(
  schema: z.ZodType<T>,
  instructions: string,
  { text, today }: { text: string; today: string },
  // Below the 15 s after which the browser gives up. Calls that follow one
  // another for the same request share it.
  deadline = modelDeadline()
): Promise<T> {
  const name = model()
  if (!name) throw new ApiError(404, 'Text entry is not available')
  try {
    const result = await generateText({
      model: name,
      system: `${instructions}\n\nCurrent date: ${today}, ${weekday.format(new Date(today))}.`,
      prompt: text,
      output: Output.object({ schema }),
      // These models think by default and can spend the whole output on it.
      reasoning: 'low',
      maxOutputTokens: 1500,
      maxRetries: 1,
      abortSignal: deadline,
      providerOptions: { gateway: routing() }
    })
    return result.output
  } catch (error) {
    // Nothing is logged: the text is private and the gateway keeps the failures.
    // 402: the gateway has no credit left. Its errors are not APICallError.
    if ((error as { statusCode?: number } | null)?.statusCode === 402)
      throw new ApiError(503, 'Text entry is not available right now')
    throw new ApiError(
      502,
      'Unable to read the text; try again or use the form'
    )
  }
}
