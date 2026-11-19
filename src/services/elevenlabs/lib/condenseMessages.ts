import type { ConversationHistoryTranscriptCommonModelOutput } from "elevenlabs/api"

type Message =
  | Pick<ConversationHistoryTranscriptCommonModelOutput, "role" | "message">
  | { role: "user" | "agent"; message?: string }

export function condenseMessages(messages: Message[]) {
  return messages.reduce(
    (acc, message) => {
      if (message.message == null || message.message.length === 0) return acc

      const isUser = message.role === "user"
      const lastMessage = acc.at(-1)

      if (lastMessage == null) {
        acc.push({ isUser, content: [message.message] })
        return acc
      }

      if (lastMessage.isUser === isUser) {
        lastMessage.content.push(message.message)
      } else {
        acc.push({ isUser, content: [message.message] })
      }

      return acc
    },
    [] as { isUser: boolean; content: string[] }[]
  )
}
