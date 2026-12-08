import { auth } from "@clerk/nextjs/server"

type Permission =
  | "unlimited_written_analysis"
  | "unlimited_conversations"
  | "unlimited_questions"
  | "1_conversation"
  | "5_questions"

export async function hasPermission(permission: Permission) {
  const { has } = await auth()
  return has({ feature: permission })
}
