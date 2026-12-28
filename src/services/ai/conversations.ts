import { LanguageInfoTable } from "@/drizzle/schema"
import { fetchConversationMessages } from "../elevenlabs/lib/api"
import { generateText, stepCountIs } from "ai"
import { google } from "./models/google"

export async function generateAiConversationFeedback({
  elevenConversationId,
  languageInfo,
  userName,
}: {
  elevenConversationId: string
  languageInfo: Pick<
    typeof LanguageInfoTable.$inferSelect,
    "title" | "description" | "experienceLevel"
  >
  userName: string
}) {
  const messages = await fetchConversationMessages(elevenConversationId)

  const formattedMessages = messages.transcript
    .map((message) => {
      if (message.message == null) return null

      return {
        speaker: message.role === "user" ? "student" : "tutor",
        text: message.message,
      }
    })
    .filter((message) => message !== null)

  const { text } = await generateText({
    model: google("gemini-3.5-flash-lite"),
    prompt: JSON.stringify(formattedMessages),
    stopWhen: stepCountIs(10),
    system: `You are a helpful assistant that generates feedback for language learners based on their conversations with a tutor. The user is a language learner, and the tutor is an AI language tutor. The user has the following profile: ${JSON.stringify(
      languageInfo
    )}. The user's name is ${userName}. Please provide constructive feedback on the conversation, focusing on areas for improvement and suggestions for further practice.
    Additional context: Learners name is ${userName}. Learners language experience level is ${languageInfo.experienceLevel}. Learners language title is ${languageInfo.title}. Learners language description is ${languageInfo.description}.
    Transcript JSON format: speaker: "student" | "tutor", text: "the conversation text"
    Your task: Review the conversation transcript and provide feedback for the student. Focus on areas where the student can improve their language skills, such as grammar, vocabulary, and overall communication. Provide specific examples from the conversation to illustrate your points. Offer actionable suggestions for further practice and improvement. Ensure that your feedback is clear, concise, and easy to understand. Only comment on pronunciation if it can be assessed from the available transcript.
    Feedback categories: grammar, vocabulary, pronunciation, communication, suggestions for further practice.
    Additional Notes: Ensure that the feedback is constructive and encouraging, highlighting both strengths and areas for improvement. Avoid using overly technical language or jargon that may be confusing to the learner. Provide practical tips and resources that the learner can use to enhance their language skills. Keep the feedback focused on the learner's performance in the conversation, rather than making generalizations about their overall language abilities. Return the feedback directly as readable Markdown, not JSON or a code block. Ensure that the feedback is actionable and provides clear guidance for the learner to improve their language skills.`,
  })

  return text
}
