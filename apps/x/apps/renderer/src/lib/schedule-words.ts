import type { BackgroundTaskSummary, Triggers } from '@x/shared/dist/background-task.js'

// A scheduled task's timing in plain words (Djazzi, 02/10/2026): « Every day
// at 07:00 » instead of « 0 7 * * * ». The scheduler reads cron and time
// windows on the instance's clock, which runs on UTC; the words give the
// person's own hour (24/12/2026), the one they typed on the Tasks page.
// English here like the rest of the interface; the French is in the
// dictionary.

const two = (n: number) => String(n).padStart(2, '0')
const isNum = (s: string) => /^\d+$/.test(s)

/** `Date.getTimezoneOffset()`: minutes to take off GMT to get the local hour. */
const localOffset = () => new Date().getTimezoneOffset()

/** An hour of the instance's clock on the person's, and by how many days it moves. */
function local(hour: number, min: number, offset: number): { at: string; shift: number } {
  const total = hour * 60 + min - offset
  const shift = Math.floor(total / 1440)
  const minutes = total - shift * 1440
  return { at: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`, shift }
}

/** One cron expression in words, or null when it is not a common shape. */
export function cronWords(expr: string, offset: number = localOffset()): string | null {
  const f = expr.trim().split(/\s+/)
  if (f.length !== 5) return null
  const [min, hour, dom, mon, dow] = f
  if (dom !== '*' || mon !== '*') return null
  if (min === '*' && hour === '*' && dow === '*') return 'Every minute'
  const everyMin = /^\*\/(\d+)$/.exec(min)
  if (everyMin && hour === '*' && dow === '*') return `Every ${everyMin[1]} minutes`
  if (min === '0' && hour === '*' && dow === '*') return 'Every hour'
  const everyHour = /^\*\/(\d+)$/.exec(hour)
  if (min === '0' && everyHour && dow === '*') return `Every ${everyHour[1]} hours`
  if (!isNum(min) || !isNum(hour)) return null
  const { at, shift } = local(Number(hour), Number(min), offset)
  if (dow === '*') return `Every day at ${at}`
  const days = (dow === '1-5' ? '1,2,3,4,5' : dow).split(',')
  if (!days.every((d) => isNum(d) && Number(d) <= 7)) return null
  const on = [...new Set(days.map((d) => (Number(d) + shift + 7) % 7))].sort()
  if (on.join() === '1,2,3,4,5') return `Weekdays at ${at}`
  if (on.length === 1) return weekly(on[0], at)
  // Weekdays of the instance's clock that are not the person's: said as they are set.
  return dow === '1-5' ? `Weekdays at ${two(Number(hour))}:${two(Number(min))} GMT` : null
}

/** One whole sentence per day: the dictionary translates sentences, not
 * a day's name dropped into one. */
function weekly(day: number, at: string): string {
  switch (day) {
    case 1: return `Every Monday at ${at}`
    case 2: return `Every Tuesday at ${at}`
    case 3: return `Every Wednesday at ${at}`
    case 4: return `Every Thursday at ${at}`
    case 5: return `Every Friday at ${at}`
    case 6: return `Every Saturday at ${at}`
    default: return `Every Sunday at ${at}`
  }
}

/** All of a task's triggers, one phrase each. */
export function scheduleWords(triggers: Triggers | undefined, offset: number = localOffset()): string[] {
  const clock = (time: string) => { const [h, m] = time.split(':').map(Number); return local(h, m, offset).at }
  const out: string[] = []
  if (triggers?.cronExpr) out.push(cronWords(triggers.cronExpr, offset) ?? triggers.cronExpr)
  const windows = triggers?.windows ?? []
  if (windows.length === 1) out.push(`Every day between ${clock(windows[0].startTime)} and ${clock(windows[0].endTime)}`)
  else if (windows.length > 1) out.push(`${windows.length} times a day`)
  if (triggers?.eventMatchCriteria) out.push('When something it watches for happens')
  if (out.length === 0) out.push('Only when you run it')
  return out
}

/** The morning planner ships seeded, with a long doctrine for instructions:
 * its card says what it does instead of quoting the doctrine. */
export const isPlanner = (t: Pick<BackgroundTaskSummary, 'slug' | 'name'>): boolean =>
  /planner|planificateur/i.test(t.slug) || /planner|planificateur/i.test(t.name)
