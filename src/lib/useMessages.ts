/**
 * useMessages.ts
 * ──────────────
 * Data-aware hook: fetch messages for a flight, handle sends,
 * and subscribe to realtime inserts.
 */

import { useState, useEffect, useCallback } from 'react'
import { fetchMessages, sendMessage } from '@/lib/data-access'
import { useMessageRealtime } from '@/lib/useRealtime'
import type { Message, ComposerPayload } from '@/types'

export interface UseMessagesResult {
  messages: Message[]
  loading: boolean
  error: string | null
  send: (payload: ComposerPayload) => Promise<void>
  sending: boolean
}

export function useMessages(flightId: string | undefined): UseMessagesResult {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  // Initial fetch
  useEffect(() => {
    if (!flightId) return
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchMessages(flightId)
      .then((data) => {
        if (!cancelled) {
          setMessages(data)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load messages.')
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [flightId])

  // Realtime subscription — adds messages that arrive over websocket
  const handleNewMessage = useCallback((msg: Message) => {
    setMessages((prev) => {
      // Deduplicate: if a local optimistic version already exists, replace it
      const exists = prev.some((m) => m.id === msg.id)
      if (exists) return prev
      return [...prev, msg]
    })
  }, [])

  useMessageRealtime(flightId, handleNewMessage)

  // Send
  const send = useCallback(
    async (payload: ComposerPayload) => {
      setSending(true)
      try {
        const msg = await sendMessage(payload)
        // Optimistically add — realtime will arrive if Supabase is live
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === msg.id)
          return exists ? prev : [...prev, msg]
        })
      } finally {
        setSending(false)
      }
    },
    [],
  )

  return { messages, loading, error, send, sending }
}
