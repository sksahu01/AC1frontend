import { useState, useRef, useEffect } from 'react'
import { Bot, Send, Sparkles, ChevronRight, Zap } from 'lucide-react'
import { cn, formatTime } from '@/lib/utils'
import { QAGENT_PROMPTS } from '@/lib/mock-data'
import type { QAgentMessage } from '@/types'
import type { MessageCategory } from '@/types'

// ── QAgent message types ──────────────────────────────────────────────
const QAGENT_TYPES: MessageCategory[] = ['QUERY', 'SUPPORT', 'CAB', 'HOTEL', 'LEAVE']

const TYPE_ACTIVE: Partial<Record<MessageCategory, string>> = {
  QUERY:   'border-indigo-400 text-indigo-700 bg-indigo-50',
  SUPPORT: 'border-green-400 text-green-700 bg-green-50',
  CAB:     'border-orange-400 text-orange-700 bg-orange-50',
  HOTEL:   'border-teal-400 text-teal-700 bg-teal-50',
  LEAVE:   'border-pink-400 text-pink-700 bg-pink-50',
}

// ── Agent status ──────────────────────────────────────────────────────
type AgentStatus = 'ready' | 'thinking' | 'routed'

function StatusBadge({ status }: { status: AgentStatus }) {
  const cfg = {
    ready:    { dot: 'bg-status-ok',   label: 'Ready',    text: 'text-status-ok'   },
    thinking: { dot: 'bg-status-warn', label: 'Thinking', text: 'text-status-warn' },
    routed:   { dot: 'bg-status-info', label: 'Routed',   text: 'text-status-info' },
  }[status]
  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-overlay border border-surface-border">
      <span className={cn('w-1.5 h-1.5 rounded-full', cfg.dot, status === 'thinking' && 'animate-pulse-dot')} />
      <span className={cn('text-[10px] font-mono font-bold uppercase tracking-wider', cfg.text)}>
        {cfg.label}
      </span>
    </div>
  )
}

// ── Message bubble ────────────────────────────────────────────────────
function QABubble({ msg }: { msg: QAgentMessage & { msgType?: MessageCategory } }) {
  const isAgent = msg.role === 'agent'
  return (
    <div className={cn('flex gap-3 animate-fade-in', isAgent ? 'flex-row' : 'flex-row-reverse')}>
      {isAgent ? (
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0 shadow-sm">
          <Bot size={14} className="text-white" strokeWidth={1.8} />
        </div>
      ) : (
        <div className="w-8 h-8 rounded-lg bg-surface-subtle border border-surface-border flex items-center justify-center shrink-0 text-[11px] font-display font-bold text-ink-secondary">
          AK
        </div>
      )}
      <div className={cn('flex flex-col max-w-[78%]', !isAgent && 'items-end')}>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[11px] font-medium text-ink-primary">{isAgent ? 'QAgent' : 'You'}</span>
          {!isAgent && (msg as any).msgType && (
            <span className="text-[9px] font-display font-bold tracking-widest px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-600">
              {(msg as any).msgType}
            </span>
          )}
          <span className="text-[10px] text-ink-muted font-mono">{formatTime(msg.timestamp)}</span>
        </div>
        <div className={cn(
          'px-3.5 py-2.5 rounded-xl text-sm leading-relaxed shadow-card whitespace-pre-wrap',
          isAgent
            ? 'bg-indigo-50 border border-indigo-200 text-ink-primary rounded-tl-sm'
            : 'bg-indigo-600 text-white rounded-tr-sm',
        )}>
          {msg.content}
        </div>
      </div>
    </div>
  )
}

// ── Typing indicator ──────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex gap-3 animate-fade-in">
      <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
        <Bot size={14} className="text-white" strokeWidth={1.8} />
      </div>
      <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 shadow-card flex items-center gap-1.5">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse-dot"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  )
}

// ── Suggestion prompt ─────────────────────────────────────────────────
function SuggestionPrompt({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface-raised border border-surface-border text-xs text-ink-secondary hover:border-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 transition-all duration-150 text-left group"
    >
      <ChevronRight size={12} className="text-ink-muted group-hover:text-indigo-500 shrink-0" strokeWidth={2} />
      <span>{text}</span>
    </button>
  )
}

// ── Mock agent responses ──────────────────────────────────────────────
const AGENT_REPLIES: Record<string, string> = {
  default:    'Understood. I\'m analysing the operational data across active flights. Give me a moment to pull the relevant information.',
  delay:      'Current delay summary: 6E2003 (HYD→DEL) is delayed by approx. 2h due to a technical issue on the previous sector. AOC team is on site. ETD revised to 16:15 IST. All affected passengers have been notified via SMS.',
  crew:       'Crew duty hour check: F/O Rekha Nair (6E2003) is at 9h 20m — approaching the 10h single-duty limit. Recommend scheduling a rest break at HYD before next sector. No other crew members are near limits today.',
  hotel:      'Hotel arrangement drafted for 6E2003:\n\n📍 Novotel Hyderabad Airport — 24 rooms\n🕒 Check-in: 16:30 IST | Check-out: 06:00 IST\n🚌 Shuttle: T2 arrival gate → Hotel, departing 15:30 IST\n💳 Vouchers: Issued digitally to affected pax\n\nShall I send this to Ground Ops for confirmation?',
  escalation: 'Open escalations (3):\n\n🔴 Medical — 6E2003 Row 8 pax (chest pain). Paramedics on site. Status: Monitoring.\n🟡 Delay approval — 6E2003 ETD revision pending Ops Manager sign-off.\n🟡 Offload auth — 6E2001, 2 unchecked bags, awaiting your approval.',
  cab:        'CAB options near DEL T3 for crew transport:\n\nOption A: OLA Corporate (ETA 8 min, ₹340) — 4-seater\nOption B: OLA Prime (ETA 12 min, ₹480) — 6-seater\nOption C: Pre-booked airport taxi (standing by, Gate 7)\n\nRecommend Option C for fastest turnaround.',
  leave:      'Leave requests pending approval:\n\n📋 F/O Rekha Nair — Medical Leave, 12–14 May (3 days). Duty hour concern flagged.\n📋 Cabin Lead Raj Kumar — Casual Leave, 15–16 May (2 days).\n📋 Capt. Mehul Desai — Emergency Leave, 13 May (1 day).\n\nSubstitutions have been pre-suggested in the Manager dashboard.',
  support:    'Support tickets active:\n\n🔧 Catering restock (6E2001) — in progress, Raj Kumar assigned.\n🔧 PA system fault at Gate B12 — maintenance team notified, ETA 30 min.\n🔧 Baggage reconciliation (6E2001) — 168/186 pax, closing shortly.',
}

function getReply(msg: string, type?: MessageCategory | null): string {
  if (type === 'LEAVE') return AGENT_REPLIES.leave
  if (type === 'CAB') return AGENT_REPLIES.cab
  if (type === 'HOTEL') return AGENT_REPLIES.hotel
  if (type === 'SUPPORT') return AGENT_REPLIES.support
  const lower = msg.toLowerCase()
  if (lower.includes('delay') || lower.includes('summary')) return AGENT_REPLIES.delay
  if (lower.includes('crew') || lower.includes('duty')) return AGENT_REPLIES.crew
  if (lower.includes('hotel')) return AGENT_REPLIES.hotel
  if (lower.includes('escalation')) return AGENT_REPLIES.escalation
  if (lower.includes('cab') || lower.includes('transport')) return AGENT_REPLIES.cab
  if (lower.includes('leave')) return AGENT_REPLIES.leave
  return AGENT_REPLIES.default
}

// ── Extended QAgentMessage with msgType ───────────────────────────────
interface QAMessage extends QAgentMessage {
  msgType?: MessageCategory
}

// ── Type chip ─────────────────────────────────────────────────────────
function TypeChip({ label, active, onClick }: { label: MessageCategory; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'action-chip',
        active && (TYPE_ACTIVE[label] ?? 'border-indigo-500 text-indigo-700 bg-indigo-50 active-chip'),
      )}
    >
      {label}
    </button>
  )
}

// ── QAgentPage ────────────────────────────────────────────────────────
export function QAgentPage() {
  const [messages, setMessages] = useState<QAMessage[]>([
    {
      id: 'welcome',
      role: 'agent',
      content: 'Hello! I\'m QAgent — your AI-powered crew operations assistant. Select a type then ask me anything about flights, crew, hotels, cabs, leave requests, or escalations.',
      timestamp: new Date().toISOString(),
    },
  ])
  const [text, setText] = useState('')
  const [msgType, setMsgType] = useState<MessageCategory | null>(null)
  const [status, setStatus] = useState<AgentStatus>('ready')
  const [isTyping, setIsTyping] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  function sendMessage(content: string, type?: MessageCategory | null) {
    if (!content.trim() || status === 'thinking') return
    const resolvedType = type ?? msgType

    const userMsg: QAMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: content.trim(),
      timestamp: new Date().toISOString(),
      msgType: resolvedType ?? undefined,
    }

    setMessages((prev) => [...prev, userMsg])
    setText('')
    setMsgType(null)
    setStatus('thinking')
    setIsTyping(true)

    const reply = getReply(content, resolvedType)
    const delay = 1200 + Math.random() * 800

    setTimeout(() => {
      setIsTyping(false)
      setStatus('routed')
      const agentMsg: QAMessage = {
        id: `a-${Date.now()}`,
        role: 'agent',
        content: reply,
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, agentMsg])
      setTimeout(() => setStatus('ready'), 1500)
    }, delay)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(text)
    }
  }

  const canSend = text.trim().length > 0 && status !== 'thinking'

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-surface-base">
      {/* Header */}
      <header
        className="shrink-0 flex items-center justify-between px-5 bg-surface-raised border-b border-surface-border"
        style={{ height: 'var(--header-height)' }}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-sm">
            <Bot size={16} className="text-white" strokeWidth={1.8} />
          </div>
          <div>
            <h1 className="font-display font-bold text-base text-ink-primary tracking-wide flex items-center gap-1.5">
              QAgent
              <Sparkles size={13} className="text-indigo-400" strokeWidth={1.5} />
            </h1>
            <p className="text-[10px] text-ink-muted font-mono -mt-0.5">AI Crew Ops Assistant</p>
          </div>
        </div>
        <StatusBadge status={status} />
      </header>

      {/* Message area */}
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
        {messages.map((msg) => (
          <QABubble key={msg.id} msg={msg} />
        ))}
        {isTyping && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Suggestion prompts */}
      {messages.length === 1 && (
        <div className="px-5 pb-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Zap size={11} className="text-indigo-400" strokeWidth={2} />
            <span className="text-[10px] font-display font-bold tracking-widest uppercase text-ink-muted">Suggested</span>
          </div>
          <div className="flex flex-col gap-1.5">
            {QAGENT_PROMPTS.map((prompt) => (
              <SuggestionPrompt key={prompt} text={prompt} onClick={() => sendMessage(prompt)} />
            ))}
          </div>
        </div>
      )}

      {/* Input bar with Type selector */}
      <div className="shrink-0 px-5 py-3 bg-surface-raised border-t border-surface-border flex flex-col gap-2.5">
        {/* Type chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-display font-bold tracking-widest uppercase text-ink-muted mr-1">Type</span>
          {QAGENT_TYPES.map((t) => (
            <TypeChip
              key={t}
              label={t}
              active={msgType === t}
              onClick={() => setMsgType((prev) => prev === t ? null : t)}
            />
          ))}
        </div>

        {/* Active type indicator */}
        {msgType && (
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-indigo-600">
            <span className="text-ink-muted">Routing as:</span>
            <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 font-bold">{msgType}</span>
          </div>
        )}

        <div className="h-px bg-surface-border" />

        {/* Input row */}
        <div className="flex items-center gap-3">
          <div className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-lg bg-surface-base border border-surface-border focus-within:border-indigo-400 transition-colors">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask QAgent anything about ops…"
              className="flex-1 bg-transparent text-sm font-sans text-ink-primary placeholder:text-ink-muted outline-none"
              disabled={status === 'thinking'}
            />
          </div>
          <button
            onClick={() => sendMessage(text)}
            disabled={!canSend}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-lg font-display font-semibold text-xs tracking-wide transition-all duration-150 active:scale-95',
              canSend
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                : 'bg-surface-subtle text-ink-muted cursor-not-allowed',
            )}
          >
            <Send size={13} strokeWidth={2.5} />
          </button>
        </div>
        <p className="text-[9px] text-ink-muted font-mono text-center">
          QAgent responses are AI-generated. Always verify critical ops decisions.
        </p>
      </div>
    </div>
  )
}
