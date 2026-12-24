"use client"
import { Button } from "@/components/ui/button"
import { LanguageInfoTable } from "@/drizzle/schema"
import { Loader2Icon, MicIcon, MicOffIcon, PhoneOffIcon } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { CondensedMessages } from "@/services/elevenlabs/components/CondensedMessages"
import { condenseMessages } from "@/services/elevenlabs/lib/condenseMessages"
import { createConversation, updateConversation } from "@/features/conversations/actions"
import { errorToast } from "@/lib/errorToast"
import { useRouter } from "next/navigation"
import { useConversation } from "@elevenlabs/react"

type LiveMessage = { role: "user" | "agent"; message: string }

function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  const pad = (value: number) => value.toString().padStart(2, "0")
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

export default function StartCall({
  languageInfo,
  user,
}: {
  languageInfo: Pick<
    typeof LanguageInfoTable.$inferSelect,
    "id" | "title" | "description" | "experienceLevel"
  >
  user: { name: string; imageUrl: string }
}) {
  const router = useRouter()

  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<LiveMessage[]>([])
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [hasStartedSession, setHasStartedSession] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)

  const startedAtRef = useRef<number | null>(null)
  const conversationIdRef = useRef<string | null>(null)
  const durationRef = useRef("00:00:00")
  const hasConnectedSessionRef = useRef(false)
  const saveElevenIdRef = useRef<Promise<unknown> | null>(null)

  const {
    startSession,
    endSession,
    status,
    message,
    isMuted,
    setMuted,
    getInputByteFrequencyData,
  } = useConversation({
    onConnect: ({ conversationId: elevenConversationId }) => {
      hasConnectedSessionRef.current = true
      startedAtRef.current = Date.now()
      setElapsedSeconds(0)
      if (conversationIdRef.current != null) {
        saveElevenIdRef.current = updateConversation(conversationIdRef.current, {
          elevenConversationId,
        }).then(
          (result) => {
            if (result.error) errorToast(result.message || "Unable to save conversation ID")
          },
          () => errorToast("Unable to save conversation ID")
        )
      }
    },
    onMessage: (payload) => {
      if (payload.role !== "user" && payload.role !== "agent") return
      if (payload.message == null || payload.message.trim().length === 0) return
      setMessages((current) => [...current, { role: payload.role, message: payload.message }])
    },
    onError: (errorMessage) => {
      console.error("ElevenLabs conversation error:", errorMessage)
      errorToast(errorMessage || "Unable to start conversation")
    },
    onDisconnect: (details) => {
      if (details.reason === "error") {
        console.error("ElevenLabs conversation disconnected:", details)
      }
    },
    onAgentToolResponse: (toolResponse) => {
      console.info("ElevenLabs agent tool response:", JSON.stringify(toolResponse))
    },
    onIncomingEvent: (event) => {
      if (event.type === "error") {
        console.error("ElevenLabs server event:", JSON.stringify(event.error_event))
      } else if (event.type === "agent_tool_response") {
        console.info(
          "ElevenLabs agent tool response event:",
          JSON.stringify(event.agent_tool_response)
        )
      }
    },
  })

  const callDuration = formatDuration(elapsedSeconds)
  durationRef.current = callDuration

  useEffect(() => {
    conversationIdRef.current = conversationId
  }, [conversationId])

  useEffect(() => {
    if (status !== "connected") return

    if (startedAtRef.current == null) {
      startedAtRef.current = Date.now() - elapsedSeconds * 1000
    }

    const intervalId = setInterval(() => {
      if (startedAtRef.current == null) return
      const nextSeconds = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000))
      setElapsedSeconds(nextSeconds)
    }, 1000)

    return () => clearInterval(intervalId)
  }, [elapsedSeconds, status])

  useEffect(() => {
    if (conversationId == null || !hasStartedSession) return

    const intervalId = setInterval(() => {
      if (conversationIdRef.current == null) return
      void updateConversation(conversationIdRef.current, { duration: durationRef.current })
    }, 10000) // every 10 seconds

    return () => clearInterval(intervalId)
  }, [conversationId, hasStartedSession])

  useEffect(() => {
    if (
      !hasStartedSession ||
      !hasConnectedSessionRef.current ||
      status !== "disconnected" ||
      isFinishing
    ) {
      return
    }

    setIsFinishing(true)

    void (async () => {
      const finalElapsedSeconds =
        startedAtRef.current == null
          ? elapsedSeconds
          : Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000))
      const finalDuration = formatDuration(finalElapsedSeconds)
      durationRef.current = finalDuration
      setElapsedSeconds(finalElapsedSeconds)

      if (conversationIdRef.current != null) {
        await saveElevenIdRef.current
        await updateConversation(conversationIdRef.current, { duration: finalDuration })
        router.push(
          `/app/language-infos/${languageInfo.id}/conversations/${conversationIdRef.current}`
        )
        return
      }

      router.push(`/app/language-infos/${languageInfo.id}/conversations`)
    })()
  }, [elapsedSeconds, hasStartedSession, isFinishing, languageInfo.id, router, status])

  if (status === "disconnected" && !hasStartedSession) {
    return (
      <div className="flex justify-center items-center h-screen-header">
        <Button
          size="lg"
          onClick={async () => {
            const response = await createConversation({
              languageInfoId: languageInfo.id,
            })

            if (response.error) {
              return errorToast(response.message || "Error creating conversation")
            }

            setConversationId(response.id)
            conversationIdRef.current = response.id
            setHasStartedSession(true)
            hasConnectedSessionRef.current = false
            saveElevenIdRef.current = null
            startedAtRef.current = null
            setElapsedSeconds(0)

            startSession({
              dynamicVariables: {
                userName: user.name,
                title: languageInfo.title || "Not Specified",
                description: languageInfo.description,
                experienceLevel: languageInfo.experienceLevel,
              },
            })
          }}
        >
          Start Chat
        </Button>
      </div>
    )
  }

  if (status === "connecting" || isFinishing) {
    return (
      <div className="h-screen-header flex items-center justify-center">
        <Loader2Icon className="size-24 animate-spin" />
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="h-screen-header flex flex-col items-center justify-center gap-4">
        <p className="text-sm text-muted-foreground">
          {message || "Unable to connect to ElevenLabs."}
        </p>
        <Button
          variant="outline"
          onClick={() => router.push(`/app/language-infos/${languageInfo.id}/conversations`)}
        >
          Back to Conversations
        </Button>
      </div>
    )
  }

  return (
    <div className="overflow-y-auto h-screen-header flex flex-col-reverse">
      <div className="container py-6 flex flex-col items-center justify-end gap-4">
        <Messages user={user} messages={messages} />
        <Controls
          callDuration={callDuration}
          endSession={endSession}
          isMuted={isMuted}
          setMuted={setMuted}
          getInputByteFrequencyData={getInputByteFrequencyData}
          status={status}
        />
      </div>
    </div>
  )
}

function Messages({
  user,
  messages,
}: {
  user: { name: string; imageUrl: string }
  messages: LiveMessage[]
}) {
  const condensedMessages = useMemo(() => {
    return condenseMessages(messages)
  }, [messages])

  return <CondensedMessages messages={condensedMessages} user={user} className="max-w-5xl" />
}

function Controls({
  callDuration,
  endSession,
  isMuted,
  setMuted,
  getInputByteFrequencyData,
  status,
}: {
  callDuration: string
  endSession: () => void
  isMuted: boolean
  setMuted: (isMuted: boolean) => void
  getInputByteFrequencyData: () => Uint8Array
  status: "disconnected" | "connecting" | "connected" | "error"
}) {
  const [micFft, setMicFft] = useState<number[]>(Array.from({ length: 24 }, () => 0))

  useEffect(() => {
    if (status !== "connected") {
      setMicFft(Array.from({ length: 24 }, () => 0))
      return
    }

    const intervalId = setInterval(() => {
      const rawFft = getInputByteFrequencyData()
      if (rawFft.length === 0) return

      const step = Math.max(1, Math.floor(rawFft.length / 24))
      const normalized = Array.from({ length: 24 }, (_, index) => {
        const value = rawFft[index * step] ?? 0
        return value / 64
      })

      setMicFft(normalized)
    }, 75)

    return () => clearInterval(intervalId)
  }, [getInputByteFrequencyData, status])

  return (
    <div className="flex gap-5 rounded border px-5 w-fit sticky bottom-6 bg-background items-center">
      <Button variant="ghost" size="icon" className="-mx-3" onClick={() => setMuted(!isMuted)}>
        {isMuted ? (
          <MicOffIcon className="text-destructive size-6" />
        ) : (
          <MicIcon className="size-6" />
        )}
        <span className="sr-only">{isMuted ? "Unmute" : "Mute"}</span>
      </Button>
      <div className="self-stretch">
        <FftVisualizer fft={micFft} />
      </div>
      <div className="tabular-nums text-sm text-muted-foreground">{callDuration}</div>
      <Button variant="ghost" size="icon" className="-mx-3" onClick={endSession}>
        <PhoneOffIcon className="text-destructive" />
        <span className="sr-only">End Call</span>
      </Button>
    </div>
  )
}

function FftVisualizer({ fft }: { fft: number[] }) {
  return (
    <div className="flex gap-1 items-center h-full">
      {fft.map((value, index) => {
        const percent = (value / 4) * 100
        return (
          <div
            key={index}
            className="min-h-0.5 bg-primary/75 w-0.5 rounded"
            style={{ height: `${percent < 10 ? 0 : percent}%` }}
          />
        )
      })}
    </div>
  )
}
