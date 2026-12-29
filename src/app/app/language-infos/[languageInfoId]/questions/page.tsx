import { db } from "@/drizzle/db"
import { LanguageInfoTable } from "@/drizzle/schema"
import { canCreateQuestion } from "@/features/questions/permissions"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { and, eq } from "drizzle-orm"
import { Loader2Icon } from "lucide-react"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { getLanguageInfoTag } from "@/features/languageInfos/dbCache"
import { NewQuestionClientPage } from "./_NewQuestionClientPage"

export default async function QuestionsPage({
  params,
}: {
  params: Promise<{ languageInfoId: string }>
}) {
  const { languageInfoId } = await params
  return (
    <Suspense
      fallback={
        <div className="h-screen-header flex items-center justify-center">
          <Loader2Icon className="animate-spin size-24" />
        </div>
      }
    >
      <SuspendedComponent languageInfoId={languageInfoId} />
    </Suspense>
  )
}

async function SuspendedComponent({ languageInfoId }: { languageInfoId: string }) {
  const { userId, redirectToSignIn } = await getCurrentUser()
  if (userId == null) {
    return redirectToSignIn()
  }

  if (!(await canCreateQuestion())) return redirect("/app/upgrade")

  const languageInfo = await getLanguageInfo(languageInfoId, userId)
  if (languageInfo == null) {
    return notFound()
  }

  return <NewQuestionClientPage languageInfo={languageInfo} />
}

async function getLanguageInfo(id: string, userId: string) {
  "use cache"
  cacheTag(getLanguageInfoTag(id))
  return db.query.LanguageInfoTable.findFirst({
    where: and(eq(LanguageInfoTable.id, id), eq(LanguageInfoTable.userId, userId)),
  })
}
