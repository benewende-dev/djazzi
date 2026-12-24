import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import {
  APPROVALS_PATH, BAARASSEURS_PATH, SCHEDULED_MESSAGES, USAGE_PATH, approvalAnswer, baarasseurAgentId, baarasseurIdOf, parseApprovals, parseBaarasseurs, parseUsage,
  saveTeam, upsertChange, usageMonth, templateToBaarasseur as fromTemplate,
  type Baarasseur, type BaarasseurApproval, type BaarasseurSchedule, type BotUsage, type Template,
} from '@x/shared/dist/baarasseur.js'
import { appLang } from '@/lib/prompt-library'

// DJAZZI(06/10/2026): the baarasseurs on the desktop — one shared store over
// the workspace file (the core reads the same file on every turn) and the
// avatar tints. The recruiting kit (templates, tools, the sentence → form
// step, the save) is shared with the phone: @x/shared/baarasseur.

export type { Baarasseur, BaarasseurApproval, BaarasseurSchedule, BotUsage, Template }
export { TEMPLATES, TOOLS, WEEKDAYS, describeSystem, duplicateOf, idFor, idForNew, parseDescribed, templateOf } from '@x/shared/dist/baarasseur.js'

let team: Baarasseur[] = []
let loaded = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const invoke = (channel: string, args: unknown) => window.ipc.invoke(channel as never, args as never) as Promise<unknown>

async function load() {
  try {
    const r = await window.ipc.invoke('workspace:readFile', { path: BAARASSEURS_PATH, encoding: 'utf8' })
    team = parseBaarasseurs(r.data)
  } catch {
    team = []
  }
  loaded = true
  emit()
}

async function save(change: (current: Baarasseur[]) => Baarasseur[], touched: { id: string; removed?: boolean }) {
  team = await saveTeam(invoke, change, touched, appLang())
  emit()
}

export function useBaarasseurs() {
  const list = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    () => team,
  )
  useEffect(() => { if (!loaded) void load() }, [])
  // Read again when the window comes back: the phone may have recruited one,
  // or a baarasseur kept a rule (the core writes its memory) meanwhile.
  useEffect(() => {
    const again = () => { if (loaded) void load() }
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [])
  /** Saves it; `forgotten` are the rules the person removed in the form. */
  const upsert = useCallback(async (b: Baarasseur, forgotten: string[] = []) => {
    await save(upsertChange(b, forgotten), { id: b.id })
  }, [])
  const remove = useCallback(async (id: string) => {
    await save((current) => current.filter((x) => x.id !== id), { id, removed: true })
  }, [])
  return { team: list, upsert, remove, reload: load }
}

export const templateToBaarasseur = (t: Template, taken: string[]) => fromTemplate(t, taken, appLang())

/** Avatar tints: the theme's identity hues, a faint ground under the hue's ink (2026-12-07, theme guard). */
export const TINTS: Record<string, string> = {
  clay: 'bg-identity-2/15 text-identity-2',
  blue: 'bg-identity-1/15 text-identity-1',
  green: 'bg-identity-7/15 text-identity-7',
  violet: 'bg-identity-8/15 text-identity-8',
  rose: 'bg-identity-6/15 text-identity-6',
  amber: 'bg-identity-4/15 text-identity-4',
  teal: 'bg-identity-3/15 text-identity-3',
}
export const tint = (color: string) => TINTS[color] ?? TINTS.clay

export const HOURS = Array.from({ length: 24 }, (_, h) => h)

// Which chats are a baarasseur's: a fresh chat opened to write to one (by
// chat id), and the sessions it already holds (by run id, from the runs
// list). The chat pane reads it to show who you are talking to.
const byChat = new Map<string, string>()
let byRun = new Map<string, string>()
let chatsVersion = 0
const chatListeners = new Set<() => void>()
const emitChats = () => { chatsVersion++; chatListeners.forEach((l) => l()) }

export function noteChatAgent(chatId: string, agentId: string) {
  byChat.set(chatId, agentId)
  emitChats()
}

export function noteRunAgents(runs: Array<{ id: string; agentId: string }>) {
  const next = new Map<string, string>()
  for (const r of runs) if (baarasseurIdOf(r.agentId)) next.set(r.id, r.agentId)
  if (next.size === byRun.size && [...next].every(([k, v]) => byRun.get(k) === v)) return
  byRun = next
  emitChats()
}

/** The baarasseur a chat belongs to, if any. */
export function useChatBaarasseur(tab: { chatId: string; runId: string | null }): Baarasseur | null {
  useSyncExternalStore((l) => { chatListeners.add(l); return () => chatListeners.delete(l) }, () => chatsVersion)
  const { team: list } = useBaarasseurs()
  const agentId = (tab.runId ? byRun.get(tab.runId) : undefined) ?? byChat.get(tab.chatId)
  const id = baarasseurIdOf(agentId)
  return id ? list.find((b) => b.id === id) ?? null : null
}

// ---------------------------------------------------------------------------
// Unread (08/10/2026, validated mockup): what a baarasseur did since the
// person last opened it — a scheduled run's report, an answer that came after
// they left. Kept on this computer: when each one was last seen.

const SEEN_KEY = 'djazzi.baarasseurs.seen'
let seen: Record<string, string> = (() => {
  try { return JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, string> } catch { return {} }
})()
let seenVersion = 0
const seenListeners = new Set<() => void>()

function writeSeen(next: Record<string, string>) {
  seen = next
  seenVersion++
  try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen)) } catch { /* in memory only */ }
  seenListeners.forEach((l) => l())
}

/** Its conversations read up to now (`at`: the latest one's time, when later). */
export function markBaarasseurSeen(agentId: string, at?: string) {
  const now = new Date().toISOString()
  const mark = at && at > now ? at : now
  if ((seen[agentId] ?? '') >= mark) return
  writeSeen({ ...seen, [agentId]: mark })
}

/** How many of each one's conversations moved since it was last opened, by agent id. */
export function useBaarasseurUnread(runs: Array<{ agentId: string; modifiedAt: string }>): Map<string, number> {
  useSyncExternalStore((l) => { seenListeners.add(l); return () => seenListeners.delete(l) }, () => seenVersion)
  const { team: list } = useBaarasseurs()
  // One never seen on this computer starts read: its past is not news.
  useEffect(() => {
    const missing = list.map((b) => baarasseurAgentId(b.id)).filter((a) => !(a in seen))
    if (missing.length === 0) return
    const now = new Date().toISOString()
    writeSeen({ ...seen, ...Object.fromEntries(missing.map((a) => [a, now])) })
  }, [list])
  const counts = new Map<string, number>()
  for (const r of runs) {
    const since = seen[r.agentId]
    if (!since || !baarasseurIdOf(r.agentId) || r.modifiedAt <= since) continue
    counts.set(r.agentId, (counts.get(r.agentId) ?? 0) + 1)
  }
  return counts
}

/** The hour as the person's language writes it: « 8 h », "8:00". */
export const hourWords = (h: number) => (appLang() === 'fr' ? `${h}\u00a0h` : `${h}:00`)

/** Its hours in one whole sentence, for the French layer (fr.ts templates). */
export function scheduleLabel(s: BaarasseurSchedule): string {
  const at = hourWords(s.hour)
  switch (s.every) {
    case 'day': return `Every day at ${at}`
    case 'weekday': return `Weekdays at ${at}`
    case 'week': return `Every ${WEEKDAY_NAMES[s.day ?? 1]} at ${at}`
    case 'month': return `On day ${Math.max(1, s.day ?? 1)} of the month at ${at}`
  }
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']


// ---------------------------------------------------------------------------
// DJAZZI(26/11/2026): the Djazzi Bots page — what waits for the user, a word
// to a bot from the page, and how much each one worked this month.

/** Says something to a bot: in the conversation given, else in a new one. Returns that conversation. */
export async function sayToBot(agentId: string, sessionId: string | null, text: string): Promise<string> {
  const id = sessionId ?? (await window.ipc.invoke('sessions:create', {})).sessionId
  noteChatAgent(id, agentId)
  await window.ipc.invoke('sessions:sendOrQueueMessage', {
    sessionId: id,
    input: { role: 'user', content: text },
    config: { agent: { agentId } },
  })
  return id
}

/** « Lancer maintenant »: its scheduled run, now, in a new conversation. */
export function runBotNow(b: Pick<Baarasseur, 'id'>): Promise<string> {
  return sayToBot(baarasseurAgentId(b.id), null, SCHEDULED_MESSAGES[appLang()])
}

async function readJson(path: string): Promise<string | null> {
  try {
    return (await window.ipc.invoke('workspace:readFile', { path, encoding: 'utf8' })).data ?? null
  } catch {
    return null
  }
}

/** Read again on focus and every half minute: a bot adds to the list while the page is open. */
function usePolled<T>(read: () => Promise<T>, initial: T): [T, () => Promise<void>] {
  const [value, setValue] = useState<T>(initial)
  const reload = useCallback(async () => { setValue(await read()) }, [read])
  useEffect(() => {
    void reload()
    const timer = window.setInterval(() => void reload(), 30_000)
    window.addEventListener('focus', reload)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', reload) }
  }, [reload])
  return [value, reload]
}

const readApprovals = async () => parseApprovals(await readJson(APPROVALS_PATH))

/** Answers are written one after the other: each rewrites the whole list, and two at once lost the first. */
let answers: Promise<unknown> = Promise.resolve()

export function useApprovals() {
  const [list, reload] = usePolled(readApprovals, [] as BaarasseurApproval[])
  /** Answered here: gone at once, the list on disk follows. */
  const [answered, setAnswered] = useState<string[]>([])
  /** Marks it, then gives the answer to the bot where it asked (or in a new conversation). */
  const decide = useCallback(async (a: BaarasseurApproval, approved: boolean): Promise<'said' | 'not-saved' | 'not-said'> => {
    setAnswered((ids) => [...ids, a.id])
    const saved = answers.then(async () => {
      const current = await readApprovals()
      const next = current.map((x) => (x.id === a.id ? { ...x, status: approved ? 'approved' as const : 'refused' as const, decidedAt: new Date().toISOString() } : x))
      await window.ipc.invoke('workspace:writeFile', { path: APPROVALS_PATH, data: JSON.stringify({ approvals: next }, null, 2), opts: { mkdirp: true } })
    })
    answers = saved.catch(() => { /* Best effort: only the chain of later answers swallows it; this answer's own failure is said just below. */ })
    try {
      await saved
    } catch {
      // Not written: it still waits for an answer.
      setAnswered((ids) => ids.filter((id) => id !== a.id))
      return 'not-saved'
    }
    void reload()
    try {
      await sayToBot(baarasseurAgentId(a.bot), a.sessionId, approvalAnswer(a, approved, appLang()))
    } catch {
      return 'not-said'
    }
    return 'said'
  }, [reload])
  return { approvals: list, pending: list.filter((a) => a.status === 'pending' && !answered.includes(a.id)), decide, reload }
}

const readUsage = async () => parseUsage(await readJson(USAGE_PATH))

/** This month's tokens, by baarasseur id. */
export function useBotUsage(): Record<string, BotUsage> {
  const [months] = usePolled(readUsage, {})
  return months[usageMonth(new Date())] ?? {}
}

/** A count of tokens, short: « 12 k », « 1,2 M ». */
export function tokensWords(n: number): string {
  const fr = appLang() === 'fr'
  if (n < 1000) return String(n)
  const [v, unit] = n < 1_000_000 ? [n / 1000, 'k'] : [n / 1_000_000, 'M']
  const text = v >= 10 ? String(Math.round(v)) : v.toFixed(1)
  return `${fr ? text.replace('.', ',') : text}\u00a0${unit}`
}

/** The newest conversation of each bot, by agent id. */
export function latestByAgent<R extends { agentId: string; modifiedAt: string }>(runs: R[]): Map<string, R> {
  const by = new Map<string, R>()
  for (const r of runs) {
    const prev = by.get(r.agentId)
    if (!prev || r.modifiedAt > prev.modifiedAt) by.set(r.agentId, r)
  }
  return by
}
