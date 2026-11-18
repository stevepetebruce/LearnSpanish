import Markdown from "react-markdown"
import { ComponentProps } from "react"
import { cn } from "@/lib/utils"

export function MarkdownRenderer({
  className,
  ...props
}: { className?: string } & ComponentProps<typeof Markdown>) {
  return (
    <div
      className={cn(
        "prose prose-neutral sm:prose lg:prose-lg xl:prose-xl max-w-none dark:prose-invert font-sans",
        className ?? ""
      )}
    >
      <Markdown {...props} />
    </div>
  )
}
