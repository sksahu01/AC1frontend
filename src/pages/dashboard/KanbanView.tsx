/**
 * KanbanView.tsx
 *
 * ⚠️  BACKEND DEPENDENCY:
 *   - advanceCard() calls advanceTaskStatus() → POST /api/tasks/:id/status
 *   - useTaskRealtime() subscribes to task INSERT/UPDATE via Supabase
 *   Both gracefully degrade: local state used when backend is not ready.
 */
import { useState, useCallback } from 'react'
import { Plus, LayoutDashboard, AlertOctagon, CheckCircle2, Loader2, Eye, Inbox } from 'lucide-react'
import { cn } from '@/lib/utils'
import { OpsCard } from '@/components/ui/OpsCard'
import { advanceTaskStatus } from '@/lib/data-access'
import { useTaskRealtime, type TaskRealtimePayload } from '@/lib/useRealtime'
import type { OpsCardData } from '@/components/ui/OpsCard'

export type KanbanColumnId = 'new' | 'acknowledged' | 'in-progress' | 'blocked' | 'done'

interface KanbanColumn {
  id: KanbanColumnId
  label: string
  icon: React.ElementType
  headerCls: string
  countCls: string
  bgCls: string
  borderCls: string
}

const COLUMNS: KanbanColumn[] = [
  { id: 'new',          label: 'New',          icon: Inbox,         headerCls: 'text-slate-600',  countCls: 'bg-slate-100 text-slate-500',    bgCls: 'bg-slate-50/50',   borderCls: 'border-slate-200'  },
  { id: 'acknowledged', label: 'Acknowledged', icon: Eye,           headerCls: 'text-sky-700',    countCls: 'bg-sky-50 text-sky-600',        bgCls: 'bg-sky-50/30',     borderCls: 'border-sky-200'    },
  { id: 'in-progress',  label: 'In Progress',  icon: Loader2,       headerCls: 'text-violet-700', countCls: 'bg-violet-50 text-violet-600',  bgCls: 'bg-violet-50/30',  borderCls: 'border-violet-200' },
  { id: 'blocked',      label: 'Blocked',      icon: AlertOctagon,  headerCls: 'text-red-600',    countCls: 'bg-red-50 text-red-500',        bgCls: 'bg-red-50/30',     borderCls: 'border-red-200'    },
  { id: 'done',         label: 'Done',         icon: CheckCircle2,  headerCls: 'text-green-700',  countCls: 'bg-green-50 text-green-600',    bgCls: 'bg-green-50/30',   borderCls: 'border-green-200'  },
]

const ADVANCE_ORDER: KanbanColumnId[] = ['new', 'acknowledged', 'in-progress', 'done']

function nextColumn(current: KanbanColumnId): KanbanColumnId | null {
  const idx = ADVANCE_ORDER.indexOf(current)
  if (idx === -1 || idx === ADVANCE_ORDER.length - 1) return null
  return ADVANCE_ORDER[idx + 1]
}

const INIT_CARDS: Record<KanbanColumnId, OpsCardData[]> = {
  new: [
    { id: 'k1', title: 'Arrange standby crew for 6E2003 — tech delay at HYD', flight: '6E2003', priority: 'critical', category: 'TASK',     dueTime: '14:30', notes: 'Aircraft grounded at HYD, crew rest window expires at 15:00. Need replacement captain.', createdAt: 'Today, 12:10' },
    { id: 'k2', title: 'Hotel block for delayed pax — Novotel HYD',            flight: '6E2003', priority: 'high',     category: 'HOTEL',    dueTime: '14:45', assignee: 'Ground Ops', notes: '24 pax affected. Connection pax have priority. Shuttle needed by 15:30.',        createdAt: 'Today, 12:15' },
    { id: 'k3', title: 'Passenger query — missed connection at DEL',            flight: '6E2001', priority: 'medium',   category: 'QUERY',    dueTime: '15:00', notes: 'Pax seat 12A requesting rebooking on next available DEL→BOM.',                      createdAt: 'Today, 13:00' },
  ],
  acknowledged: [
    { id: 'k4', title: 'CAB arrangement — DEL Terminal 3, crew transit',        flight: '6E2001', priority: 'high',     category: 'CAB',      dueTime: '13:50', assignee: 'Priya Singh',    notes: 'OLA Corporate pre-booked. 4-seater, ETA Gate 7 at 13:45.',              createdAt: 'Today, 12:40' },
    { id: 'k5', title: 'Leave request review — F/O Rekha Nair (3 days)',        flight: '6E2003', priority: 'medium',   category: 'LEAVE',    dueTime: '16:00', assignee: 'Ops Manager',    notes: 'Recurring duty hour concern. Medical documentation attached.',           createdAt: 'Today, 11:30' },
  ],
  'in-progress': [
    { id: 'k6', title: 'Offload authorisation — 2 unchecked bags rows 14C, 22A', flight: '6E2001', priority: 'high',  category: 'APPROVAL', dueTime: '14:20', assignee: 'AK',            notes: 'Pax declined to board. Security clearance required before offload.',     createdAt: 'Today, 13:10' },
    { id: 'k7', title: 'Catering restock request for 6E2001 turnaround',         flight: '6E2001', priority: 'low',   category: 'SUPPORT',  dueTime: '14:00', assignee: 'Raj Kumar',     notes: '12 vegetarian meals short. Substitution approved by galley crew.',       createdAt: 'Today, 12:55' },
    { id: 'k8', title: 'Weather advisory check — BOM arrival turbulence',        flight: '6E2002', priority: 'medium',category: 'INFO',     dueTime: '13:40', notes: 'FL280 light turbulence per SIGMET. Crew notified. +8 min ETA.',                createdAt: 'Today, 12:20' },
  ],
  blocked: [
    { id: 'k9', title: 'Gate change comms — 6E2004 shifted B12 → C07',          flight: '6E2004', priority: 'high',   category: 'ALERT',    dueTime: '13:30', notes: 'PA system at B12 malfunctioning. Ground staff deployed manually.',         createdAt: 'Today, 12:00' },
  ],
  done: [
    { id: 'k10', title: 'Fuel upload clearance — 6E2002',       flight: '6E2002', priority: 'low', category: 'INFO', dueTime: '11:00', assignee: 'Mehul Desai',   notes: 'Clearance issued at 10:52. Fuel upload completed at 11:18.', createdAt: 'Today, 10:30' },
    { id: 'k11', title: 'Pre-flight checks complete — 6E2001',  flight: '6E2001', priority: 'low', category: 'INFO', dueTime: '12:00', assignee: 'Arvind Sharma', notes: 'All systems nominal. Boarding commenced at Gate B12.',       createdAt: 'Today, 11:45' },
    { id: 'k12', title: 'Crew duty hours logged — 6E2005 sector', flight: '6E2005', priority: 'low', category: 'TASK', dueTime: '12:30', assignee: 'Priya Singh', createdAt: 'Today, 12:00' },
  ],
}

export function KanbanView() {
  const [cards, setCards] = useState<Record<KanbanColumnId, OpsCardData[]>>(INIT_CARDS)
  const [prevCols, setPrevCols] = useState<Record<string, KanbanColumnId>>({})

  function moveCard(cardId: string, toCol: KanbanColumnId) {
    setCards((prev) => {
      const next = { ...prev } as Record<KanbanColumnId, OpsCardData[]>
      let found: OpsCardData | null = null
      let fromCol: KanbanColumnId | null = null
      for (const [col, list] of Object.entries(next) as [KanbanColumnId, OpsCardData[]][]) {
        const idx = list.findIndex((c) => c.id === cardId)
        if (idx !== -1) { found = list[idx]; fromCol = col; next[col] = list.filter((c) => c.id !== cardId); break }
      }
      if (found && fromCol && toCol !== fromCol) next[toCol] = [...next[toCol], found]
      return next
    })
  }

  async function advanceCard(cardId: string) {
    for (const [col, list] of Object.entries(cards) as [KanbanColumnId, OpsCardData[]][]) {
      if (list.find((c) => c.id === cardId)) {
        const next = nextColumn(col)
        if (next) {
          moveCard(cardId, next) // optimistic
          await advanceTaskStatus(cardId, next) // backend call — no-op if not configured
        }
        return
      }
    }
  }

  function blockCard(cardId: string) {
    for (const [col, list] of Object.entries(cards) as [KanbanColumnId, OpsCardData[]][]) {
      if (list.find((c) => c.id === cardId)) {
        if (col !== 'blocked') {
          setPrevCols((p) => ({ ...p, [cardId]: col as KanbanColumnId }))
          moveCard(cardId, 'blocked')
        } else {
          const returnCol = prevCols[cardId] ?? 'in-progress'
          moveCard(cardId, returnCol)
          setPrevCols((p) => { const n = { ...p }; delete n[cardId]; return n })
        }
        return
      }
    }
  }

  // Realtime task updates from Supabase
  const handleTaskChange = useCallback(
    (payload: TaskRealtimePayload, eventType: 'INSERT' | 'UPDATE') => {
      if (eventType === 'UPDATE') {
        // Move card to the new status column if it exists in our board
        const newCol = payload.status as KanbanColumnId
        if (COLUMNS.find((c) => c.id === newCol)) {
          moveCard(payload.id, newCol)
        }
      }
    },
    [],
  )
  useTaskRealtime(handleTaskChange)

  const totalActive = Object.entries(cards)
    .filter(([id]) => id !== 'done')
    .reduce((sum, [, list]) => sum + list.length, 0)

  return (
    <div className="flex flex-col h-full overflow-hidden" role="main" aria-label="Operations Kanban board">
      {/* Sub-header */}
      <div className="shrink-0 flex items-center justify-between px-5 py-3 bg-surface-raised border-b border-surface-border">
        <div className="flex items-center gap-2">
          <LayoutDashboard size={13} className="text-indigo-500" strokeWidth={2} aria-hidden="true" />
          <span className="text-[10px] font-display font-bold tracking-widest uppercase text-ink-muted">Ops Kanban</span>
          <span className="text-[10px] font-mono text-ink-muted bg-surface-subtle px-1.5 py-0.5 rounded-full ml-1">{totalActive} active</span>
        </div>
        <div className="flex items-center gap-2 text-[9px] text-ink-muted font-mono" aria-label="Keyboard shortcuts">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-surface-subtle border border-surface-border rounded text-[9px]">click</kbd>
            detail
          </span>
          <span className="text-surface-border" aria-hidden="true">·</span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-surface-subtle border border-surface-border rounded text-[9px]">dbl</kbd>
            advance
          </span>
          <span className="text-surface-border" aria-hidden="true">·</span>
          <span className="flex items-center gap-1">
            <AlertOctagon size={9} strokeWidth={2} className="text-red-400" aria-hidden="true" />
            block
          </span>
        </div>
      </div>

      {/* Board */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden">
        <div className="flex h-full gap-0 min-w-max px-4 py-4" role="list" aria-label="Kanban columns">
          {COLUMNS.map((col, colIdx) => {
            const colCards = cards[col.id] ?? []
            const Icon = col.icon
            return (
              <div
                key={col.id}
                role="listitem"
                aria-label={`${col.label} column, ${colCards.length} tasks`}
                className={cn(
                  'flex flex-col w-[230px] shrink-0 rounded-xl border overflow-hidden',
                  colIdx < COLUMNS.length - 1 && 'mr-3',
                  col.bgCls, col.borderCls,
                )}
              >
                {/* Column header */}
                <div className={cn('flex items-center justify-between px-3 py-2.5 border-b', col.borderCls, 'bg-white/60')}>
                  <div className="flex items-center gap-2">
                    <Icon size={12} className={col.headerCls} strokeWidth={2} aria-hidden="true" />
                    <span className={cn('text-[11px] font-display font-bold tracking-wide', col.headerCls)}>{col.label}</span>
                  </div>
                  <span className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full', col.countCls)} aria-label={`${colCards.length} tasks`}>
                    {colCards.length}
                  </span>
                </div>

                {/* Cards */}
                <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2">
                  {colCards.length === 0 && (
                    <div className="flex-1 flex flex-col items-center justify-center py-8 gap-2 opacity-40" role="status">
                      <Icon size={20} className={col.headerCls} strokeWidth={1.5} aria-hidden="true" />
                      <span className="text-[10px] font-mono text-ink-muted">Empty</span>
                    </div>
                  )}
                  {colCards.map((card) => (
                    <OpsCard
                      key={card.id}
                      card={card}
                      onAdvance={advanceCard}
                      onBlock={blockCard}
                      isBlocked={col.id === 'blocked'}
                    />
                  ))}
                </div>

                {/* Add footer */}
                <div className={cn('shrink-0 p-2 border-t', col.borderCls)}>
                  <button
                    aria-label={`Add task to ${col.label}`}
                    className={cn(
                      'w-full py-1.5 rounded-md text-[10px] font-mono flex items-center justify-center gap-1 transition-all duration-150',
                      'text-ink-muted border border-dashed border-surface-border',
                      'hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50',
                    )}
                  >
                    <Plus size={10} strokeWidth={2.5} aria-hidden="true" />
                    Add task
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
