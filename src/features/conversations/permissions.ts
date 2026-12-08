import { db } from "@/drizzle/db"
import { and, count, eq, isNotNull } from "drizzle-orm"
import { LanguageInfoTable } from "@/drizzle/schema/languageInfo"
import { hasPermission } from "@/services/clerk/lib/hasPermission"
import { ConversationTable } from "@/drizzle/schema"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"

export async function CreateConversation() {
  return await Promise.any([
    hasPermission("unlimited_conversations").then((ok) => ok || Promise.reject()),
    Promise.all([hasPermission("1_conversation"), getUserConversationCount()]).then(
      ([hasOneConversationPermission, conversationCount]) => {
        if (hasOneConversationPermission && conversationCount < 1) return true
        return Promise.reject()
      }
    ),
  ]).catch(() => false)
}

async function getUserConversationCount() {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return 0
  }
  return getConversationCount(userId)
}

async function getConversationCount(userId: string) {
  const [{ count: c }] = await db
    .select({ count: count() })
    .from(ConversationTable)
    .innerJoin(LanguageInfoTable, eq(ConversationTable.languageInfoId, LanguageInfoTable.id))
    .where(
      and(eq(LanguageInfoTable.userId, userId), isNotNull(ConversationTable.elevenConversationId))
    )

  return c
}
