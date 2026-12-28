import { BackLink } from "@/components/BackLink"
import { MarkdownRenderer } from "@/components/MarkdownRenderer"
import { Skeleton, SkeletonButton } from "@/components/Skeleton"
import { SuspendedItem } from "@/components/SuspendedItem"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { db } from "@/drizzle/db"
import { ConversationTable } from "@/drizzle/schema"
import { getConversationIdTag } from "@/features/conversations/dbCache"
import { getLanguageInfoTag } from "@/features/languageInfos/dbCache"
import { formatDateTime } from "@/lib/formatters"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { CondensedMessages } from "@/services/elevenlabs/components/CondensedMessages"
import { ElevenLabsConversationError } from "@/services/elevenlabs/lib/api"
import { fetchConversationMessages } from "@/services/elevenlabs/lib/api"
import { condenseMessages } from "@/services/elevenlabs/lib/condenseMessages"
import { eq } from "drizzle-orm"
import { Loader2Icon } from "lucide-react"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { getUser } from "@/features/users/actions"
import { TranscriptRetry } from "./_TranscriptRetry"
import { ActionButton } from "@/components/ui/action-button"
import { generateConversationFeedback } from "@/features/conversations/actions"
import { formatFeedback } from "@/features/conversations/lib/formatFeedback"

export default async function ConversationPage({
  params,
}: {
  params: { languageInfoId: string; conversationId: string }
}) {
  const { languageInfoId, conversationId } = await params
  const conversation = getCurrentUser().then(async ({ userId, redirectToSignIn }) => {
    if (userId == null) {
      return redirectToSignIn()
    }
    const conversation = await getConversation(conversationId, userId)

    if (conversation == null) {
      return notFound()
    }

    return conversation
  })

  return (
    <div className="container my-4 space-y-4">
      <BackLink href={`/app/language-infos/${languageInfoId}/conversations`}>
        All Conversations
      </BackLink>
      <div className="space-y-6">
        <div className="flex gap-2 justify-between">
          <div className="space-y-2 mb-6">
            <h1 className="text-3xl md:text-4xl lg:text-5xl">
              <SuspendedItem
                item={conversation}
                fallback={<Skeleton className="w-48" />}
                result={(i) => formatDateTime(i.createdAt)}
              />
            </h1>
            <p className="text-muted-foreground">
              <SuspendedItem
                item={conversation}
                fallback={<Skeleton className="w-24" />}
                result={(i) => i.duration}
              />
            </p>
            <p className="text-muted-foreground"></p>
          </div>
          <SuspendedItem
            item={conversation}
            fallback={<SkeletonButton className="w-32" />}
            result={(i) =>
              i.feedback == null ? (
                <ActionButton action={generateConversationFeedback.bind(null, i.id)}>
                  Generate Feedback
                </ActionButton> // todo: feedback is null, show a disabled button with a tooltip that says "Feedback is not available yet"
              ) : (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button>View Feedback</Button>
                  </DialogTrigger>
                  <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col md:max-w-3xl lg:max-w-4xl">
                    <DialogTitle>Feedback</DialogTitle>
                    <div
                      className="min-h-0 overflow-y-auto"
                      role="region"
                      aria-label="Feedback text"
                      tabIndex={0}
                    >
                      <MarkdownRenderer>{formatFeedback(i.feedback)}</MarkdownRenderer>
                    </div>
                  </DialogContent>
                </Dialog>
              )
            }
          />
        </div>
        <Suspense fallback={<Loader2Icon className="animate-spin size-24 m-auto" />}>
          <Messages conversation={conversation} />
        </Suspense>
      </div>
    </div>
  )
}

async function Messages({
  conversation,
}: {
  conversation: Promise<{ elevenConversationId: string | null }>
}) {
  const { userId, redirectToSignIn } = await getCurrentUser({ allData: true })
  if (userId == null) {
    return redirectToSignIn()
  }
  const { elevenConversationId } = await conversation
  if (elevenConversationId == null) {
    return <TranscriptRetry message="The conversation transcript is not linked yet." />
  }

  let condensedMessages: { isUser: boolean; content: string[] }[] = []
  let transcriptErrorMessage: string | null = null
  let transcriptPending = false

  try {
    const { status, transcript } = await fetchConversationMessages(elevenConversationId)
    condensedMessages = condenseMessages(transcript)
    transcriptPending = status === "in-progress" || status === "processing"
    if (status === "failed") {
      transcriptErrorMessage = "ElevenLabs could not process this conversation transcript."
    }
  } catch (error) {
    if (
      error instanceof ElevenLabsConversationError &&
      error.statusCode === 401 &&
      error.code === "unauthorized"
    ) {
      transcriptErrorMessage =
        "Transcript unavailable: this ElevenLabs API key is missing convai_read permission."
    } else {
      transcriptErrorMessage =
        error instanceof Error
          ? error.message
          : "Unable to load transcript from ElevenLabs right now."
      transcriptPending = error instanceof ElevenLabsConversationError && error.statusCode === 404
    }
  }

  const user = await getUser(userId)

  if (user == null) {
    return (
      <p className="text-sm text-muted-foreground max-w-5xl mx-auto">User profile unavailable.</p>
    )
  }

  if (transcriptErrorMessage != null) {
    return <TranscriptRetry message={transcriptErrorMessage} autoRetry={transcriptPending} />
  }

  return (
    <div className="space-y-4">
      {condensedMessages.length > 0 ? (
        <CondensedMessages messages={condensedMessages} user={user} className="max-w-5xl mx-auto" />
      ) : !transcriptPending ? (
        <p className="text-sm text-muted-foreground max-w-5xl mx-auto">
          No messages were recorded for this conversation.
        </p>
      ) : null}
      {transcriptPending && (
        <TranscriptRetry message="The transcript is still processing." autoRetry />
      )}
    </div>
  )
}

async function getConversation(id: string, userId: string) {
  "use cache"
  cacheTag(getConversationIdTag(id))

  const conversation = await db.query.ConversationTable.findFirst({
    where: eq(ConversationTable.id, id),
    with: { languageInfo: { columns: { id: true, userId: true } } },
  })

  if (conversation == null) {
    return null
  }

  cacheTag(getLanguageInfoTag(conversation.languageInfo.id))

  if (conversation.languageInfo.userId !== userId) {
    return null
  }
  return conversation
}
