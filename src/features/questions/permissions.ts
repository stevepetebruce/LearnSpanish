import { db } from "@/drizzle/db"
import { count, eq } from "drizzle-orm"
import { hasPermission } from "@/services/clerk/lib/hasPermission"
import { QuestionTable, LanguageInfoTable } from "@/drizzle/schema"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"

export async function canCreateQuestion() {
  return await Promise.any([
    hasPermission("unlimited_questions").then((ok) => ok || Promise.reject()),
    Promise.all([hasPermission("5_questions"), getUserQuestionCount()]).then(
      ([hasOneConversationPermission, questionCount]) => {
        if (hasOneConversationPermission && questionCount < 5) return true
        return Promise.reject()
      }
    ),
  ]).catch(() => false)
}

async function getUserQuestionCount() {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return 0
  }
  return getQuestionCount(userId)
}

async function getQuestionCount(userId: string) {
  const [{ count: c }] = await db
    .select({ count: count() })
    .from(QuestionTable)
    .innerJoin(LanguageInfoTable, eq(QuestionTable.languageInfoId, LanguageInfoTable.id))
    .where(eq(LanguageInfoTable.userId, userId))

  return c
}
