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
import { CondensedMessages } from "@/services/hume/components/CondensedMessages"
import { fetchChatMessages } from "@/services/hume/lib/api"
import { condenseChatMessages } from "@/services/hume/lib/condenseChatMessages"
import { eq } from "drizzle-orm"
import { Loader2Icon } from "lucide-react"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import { notFound } from "next/navigation"
import { Suspense } from "react"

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
              i.feedback == null ? null : ( // todo: feedback is null, show a disabled button with a tooltip that says "Feedback is not available yet"
                <Dialog>
                  <DialogTrigger asChild>
                    <Button>View Feedback</Button>
                  </DialogTrigger>
                  <DialogContent className="md:max-w-3xl lg:max-w-4xl max-h-[calc(100% - 2rem)] overflow-y-auto flex flex-col">
                    <DialogTitle>Feedback</DialogTitle>
                    <MarkdownRenderer>{i.feedback}</MarkdownRenderer>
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
  conversation: Promise<{ humeChatId: string | null }>
}) {
  const { userId, redirectToSignIn } = await getCurrentUser({ allData: true })
  if (userId == null) {
    return redirectToSignIn()
  }
  const humeChatId = await conversation
  if (humeChatId == null) return notFound()

  const condensedMessages = condenseChatMessages(await fetchChatMessages(humeChatId))
  const user = await getUser(userId)
  return (
    <CondensedMessages messages={condensedMessages} user={user} className="max-w-5xl mx-auto" />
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
