"use client"

import { registerWebRTCAudioAdapter } from "@/services/elevenlabs/lib/registerWebRTCAudioAdapter"
import { ConversationProvider } from "@elevenlabs/react"
import { ReactNode } from "react"

// Override the SDK's default adapter after its browser entry point has loaded.
registerWebRTCAudioAdapter()

export default function ElevenConversationProvider({
  agentId,
  children,
}: {
  agentId: string
  children: ReactNode
}) {
  return <ConversationProvider agentId={agentId}>{children}</ConversationProvider>
}
