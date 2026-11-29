// When the usage windows start over (Djazzi, 02/10/2026). Djazzi's quota
// is a 5-hour session and a week (control quota.ts), not the upstream's
// day at 00:00 UTC. Times are told in West Africa time (GMT) — the clock of
// the people it is for, whatever the computer is set to.

export const USAGE_TIME_ZONE = 'Africa/Abidjan'

// 29/11/2026: dates in the person's language, never French on an English
// device. Written in English ('en-US'); in French the i18n layer
// (translate.ts frenchFormats) turns 'en-US' into French. Built at each call,
// because that layer may start after this module is loaded (the phone).
export function usageDate(options: Intl.DateTimeFormatOptions): { format: (date: number | Date) => string } {
  return { format: (date) => new Intl.DateTimeFormat('en-US', { timeZone: USAGE_TIME_ZONE, hourCycle: 'h23', ...options }).format(date) }
}

const clock = usageDate({ hour: '2-digit', minute: '2-digit' })
const day = usageDate({ weekday: 'long', day: 'numeric', month: 'short' })

/** "2 d 5 h", "3 h 08", "45 min", "1 min". */
export function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  if (minutes >= 24 * 60) return `${Math.floor(minutes / 1440)} d ${Math.floor((minutes % 1440) / 60)} h`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

/** The 5-hour session: open until a time, or not open yet. */
export function sessionResetText(resetsAt: string | undefined, now: number = Date.now()): string {
  const end = resetsAt ? Date.parse(resetsAt) : NaN
  if (!Number.isFinite(end) || end <= now) return 'Starts with your next message'
  return `Resets at ${clock.format(end)} GMT (in ${timeLeft(end - now)})`
}

/** The week: the day and time it renews, and how long until then. */
export function weekResetText(resetsAt: string | undefined, now: number = Date.now()): string | undefined {
  const end = resetsAt ? Date.parse(resetsAt) : NaN
  if (!Number.isFinite(end)) return undefined
  if (end <= now) return `Renews ${day.format(end)} at ${clock.format(end)} GMT`
  return `Renews ${day.format(end)} at ${clock.format(end)} GMT (in ${timeLeft(end - now)})`
}

/** What is left, said in one sentence at the top of the usage panel. */
export function usageHeadline(sessionLeftPct: number, weekLeftPct: number, sessionOpen: boolean): string {
  if (!sessionOpen) return `Your session starts with your next message. ${weekLeftPct}% of your week is left.`
  return `You have ${sessionLeftPct}% of your session and ${weekLeftPct}% of your week left.`
}

/** The sidebar's short line: "Resets in 3 h 08 · at 19:42 GMT", or not open yet. */
export function sessionCountdown(resetsAt: string | undefined, now: number = Date.now()): string {
  const end = resetsAt ? Date.parse(resetsAt) : NaN
  if (!Number.isFinite(end) || end <= now) return 'Starts with your next message'
  return `Resets in ${timeLeft(end - now)} · at ${gmtClock(end)}`
}

/** A session's length: control quota.ts SESSION_MS. */
export const SESSION_HOURS = 5

/** "09:40 GMT". */
export function gmtClock(ms: number): string {
  return `${clock.format(ms)} GMT`
}

/** When the open session began (5 hours before it ends), or undefined. */
export function sessionStartedText(resetsAt: string | undefined, now: number = Date.now()): string | undefined {
  const end = resetsAt ? Date.parse(resetsAt) : NaN
  if (!Number.isFinite(end) || end <= now) return undefined
  return `Started at ${gmtClock(end - SESSION_HOURS * 3_600_000)}`
}

/** With no session open: until when one started now would last. */
export function nextSessionText(now: number = Date.now()): string {
  return `A message sent now opens a session until ${gmtClock(now + SESSION_HOURS * 3_600_000)}`
}

/** How much of the week is left per day until it renews, or undefined. */
export function weekPaceText(weekLeftPct: number, resetsAt: string | undefined, now: number = Date.now()): string | undefined {
  const end = resetsAt ? Date.parse(resetsAt) : NaN
  if (!Number.isFinite(end) || end <= now) return undefined
  const days = Math.max(1, Math.ceil((end - now) / 86_400_000))
  if (days === 1) return `${weekLeftPct}% left for the last day`
  return `About ${Math.floor(weekLeftPct / days)}% a day for the ${days} days left`
}

/** The sidebar's line for the week: "Week: 79% left · in 2 d 5 h". */
export function weekShortText(weekLeftPct: number, resetsAt: string | undefined, now: number = Date.now()): string {
  const end = resetsAt ? Date.parse(resetsAt) : NaN
  if (!Number.isFinite(end) || end <= now) return `Week: ${weekLeftPct}% left`
  return `Week: ${weekLeftPct}% left · renews in ${timeLeft(end - now)}`
}

// DJAZZI(29/11/2026): the plan's own limit, as the control plane refuses a
// call (control llm-proxy.ts: 429, code quota_reached, its window and
// resets_at). The turn's error carries the answer's body after the SDK's
// words — `… Usage limit reached for this session [status 429 — {"error":…}]`
// — and the chat said it in raw English, or « Trop de demandes » on the phone.
export type QuotaWindow = 'session' | 'week'
export interface QuotaReached { window?: QuotaWindow; resetsAt?: string }

/** The plan's limit in a turn's error, or null for any other failure. */
export function quotaReached(message: string): QuotaReached | null {
  if (!/quota_reached|usage limit reached/i.test(message)) return null
  const window = /"window"\s*:\s*"week"|limit reached for this week/i.test(message)
    ? 'week'
    : /"window"\s*:\s*"session"|limit reached for this session/i.test(message) ? 'session' : undefined
  const at = /"resets_at"\s*:\s*"([^"]+)"/.exec(message)?.[1]
  return { window, resetsAt: at && Number.isFinite(Date.parse(at)) ? at : undefined }
}

export function quotaReachedTitle(window: QuotaWindow | undefined): string {
  if (window === 'session') return '5-hour session limit reached'
  if (window === 'week') return 'Weekly limit reached'
  return 'Usage limit reached'
}

/**
 * When it comes back, from resets_at; without it, only what the window
 * itself tells (a session lasts 5 hours). No countdown: the line stays in
 * the conversation and would go stale.
 */
export function quotaReachedWhen(q: QuotaReached, now: number = Date.now()): string | undefined {
  const end = q.resetsAt ? Date.parse(q.resetsAt) : NaN
  if (Number.isFinite(end)) {
    if (end <= now) return 'It has started over since then.'
    const sameDay = day.format(end) === day.format(now)
    if (q.window === 'week') return `It renews ${day.format(end)} at ${clock.format(end)} GMT.`
    return sameDay ? `It starts over at ${clock.format(end)} GMT.` : `It starts over ${day.format(end)} at ${clock.format(end)} GMT.`
  }
  if (q.window === 'session') return 'It starts over within 5 hours.'
  if (q.window === 'week') return 'It renews at the end of your week.'
  return undefined
}
