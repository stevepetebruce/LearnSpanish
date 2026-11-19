"use client"

import { ConversationProvider } from "@elevenlabs/react"
import { ReactNode } from "react"

export default function ElevenConversationProvider({
  agentId,
  children,
}: {
  agentId: string
  children: ReactNode
}) {
  return <ConversationProvider agentId={agentId}>{children}</ConversationProvider>
}
