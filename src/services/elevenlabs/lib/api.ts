import { env } from "@/data/env/server"
import { ElevenLabsClient } from "elevenlabs"
import type { GetConversationResponseModel } from "elevenlabs/api"

export class ElevenLabsConversationError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public code?: string
  ) {
    super(message)
    this.name = "ElevenLabsConversationError"
  }
}

export async function fetchConversationMessages(
  elevenConversationId: string
): Promise<Pick<GetConversationResponseModel, "status" | "transcript">> {
  try {
    const client = new ElevenLabsClient({ apiKey: env.ELEVENLABS_API_KEY })
    const conversation = await client.conversationalAi.getConversation(elevenConversationId)

    return { status: conversation.status, transcript: conversation.transcript ?? [] }
  } catch (error) {
    const statusCode =
      typeof error === "object" && error != null && "statusCode" in error
        ? Number(error.statusCode)
        : undefined

    const detail =
      typeof error === "object" && error != null && "body" in error
        ? (error.body as { detail?: { code?: string; message?: string } } | undefined)
        : undefined

    throw new ElevenLabsConversationError(
      detail?.detail?.message ?? "Unable to fetch conversation transcript from ElevenLabs.",
      statusCode,
      detail?.detail?.code
    )
  }
}
