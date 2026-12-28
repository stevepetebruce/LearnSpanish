export function formatFeedback(feedback: string): string {
  const trimmed = feedback.trim()
  const fencedJson = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```\s*$/i)
  const candidate = fencedJson?.[1] ?? trimmed

  try {
    const parsed: unknown = JSON.parse(candidate)
    if (
      parsed !== null &&
      typeof parsed === "object" &&
      "feedback" in parsed &&
      typeof parsed.feedback === "string"
    ) {
      return parsed.feedback
    }
  } catch {
    // Plain Markdown is already in the desired format.
  }

  return feedback
}
