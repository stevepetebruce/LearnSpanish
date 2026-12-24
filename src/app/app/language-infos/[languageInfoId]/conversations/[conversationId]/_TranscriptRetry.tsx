"use client"

import { Button } from "@/components/ui/button"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

export function TranscriptRetry({
  message,
  autoRetry = false,
}: {
  message: string
  autoRetry?: boolean
}) {
  const router = useRouter()
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    if (!autoRetry) return

    let attempts = 0
    const interval = setInterval(() => {
      attempts += 1
      router.refresh()
      if (attempts >= 12) {
        clearInterval(interval)
        setTimedOut(true)
      }
    }, 5000)
    return () => clearInterval(interval)
  }, [autoRetry, router])

  return (
    <div className="max-w-5xl mx-auto space-y-3" role="status">
      <p className="text-sm text-muted-foreground">
        {message} {autoRetry && !timedOut ? "Checking again automatically…" : null}
      </p>
      <Button variant="outline" onClick={() => router.refresh()}>
        Try again
      </Button>
    </div>
  )
}
