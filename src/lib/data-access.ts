/**
 * data-access.ts
 * ──────────────
 * All data fetching for the frontend.
 * Pattern: try Supabase → fall back to mock data if not ready.
 *
 * ⚠️  BACKEND DEPENDENCY:
 *   - sendMessage()  → calls POST /api/messages  (backend orchestrates AI, notifications, etc.)
 *   - approveLeave() → calls POST /api/leave/:id/approve
 *   - rejectLeave()  → calls POST /api/leave/:id/reject
 *   - advanceTask()  → calls POST /api/tasks/:id/status
 *
 *   These will gracefully degrade to local state if the API is unreachable.
 */

import { getSupabase } from './supabase'
import { MOCK_FLIGHTS, MOCK_MESSAGES } from './mock-data'
import type { Flight, Message, ComposerPayload, MessageCategory } from '@/types'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

// ── Flights ─────────────────────────────────────────────────────────

export async function fetchFlights(): Promise<Flight[]> {
  const sb = getSupabase()
  if (sb) {
    try {
      const { data, error } = await (sb
        .from('flights')
        .select('*')
        .order('label', { ascending: true }) as unknown as Promise<{
        data: Flight[] | null
        error: unknown
      }>)
      if (!error && data) return data
    } catch {
      /* fall through */
    }
  }
  // Mock fallback
  return structuredClone(MOCK_FLIGHTS)
}

// ── Messages ─────────────────────────────────────────────────────────

export async function fetchMessages(flightId: string): Promise<Message[]> {
  const sb = getSupabase()
  if (sb) {
    try {
      const { data, error } = await (sb
        .from('messages')
        .select('*')
        .eq('flight_id', flightId)
        .order('timestamp', { ascending: true }) as unknown as Promise<{
        data: Message[] | null
        error: unknown
      }>)
      if (!error && data) return data
    } catch {
      /* fall through */
    }
  }
  return structuredClone(MOCK_MESSAGES.filter((m) => m.flightId === flightId))
}

/**
 * Send a message.
 * ⚠️  BACKEND DEPENDENCY: POST /api/messages
 * Falls back to optimistic local append if API is unreachable.
 */
export async function sendMessage(payload: ComposerPayload): Promise<Message> {
  const category: MessageCategory = payload.row1Type ?? payload.row2Type ?? 'INFO'
  const optimistic: Message = {
    id: `local-${Date.now()}`,
    flightId: payload.flightId,
    senderId: 'me',
    senderName: 'You',
    senderRole: 'Ops Controller',
    category,
    content: payload.message,
    timestamp: new Date().toISOString(),
  }

  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/api/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...optimistic, flightId: payload.flightId }),
      })
      if (res.ok) {
        const saved = (await res.json()) as Message
        return saved
      }
    } catch {
      // Graceful degradation — return optimistic
    }
  }

  return optimistic
}

// ── Leave requests ────────────────────────────────────────────────────
// ⚠️  BACKEND DEPENDENCY: POST /api/leave/:id/approve | /reject

export async function approveLeave(id: string): Promise<boolean> {
  if (!API_BASE) return false
  try {
    const res = await fetch(`${API_BASE}/api/leave/${id}/approve`, { method: 'POST' })
    return res.ok
  } catch {
    return false
  }
}

export async function rejectLeave(id: string): Promise<boolean> {
  if (!API_BASE) return false
  try {
    const res = await fetch(`${API_BASE}/api/leave/${id}/reject`, { method: 'POST' })
    return res.ok
  } catch {
    return false
  }
}

// ── Tasks ─────────────────────────────────────────────────────────────
// ⚠️  BACKEND DEPENDENCY: POST /api/tasks/:id/status

export async function advanceTaskStatus(
  id: string,
  newStatus: string,
): Promise<boolean> {
  if (!API_BASE) return false
  try {
    const res = await fetch(`${API_BASE}/api/tasks/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    })
    return res.ok
  } catch {
    return false
  }
}
