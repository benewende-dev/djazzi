import type { Triggers } from '@x/shared/dist/background-task.js'

// DJAZZI(24/12/2026): a to-do that repeats is a routine (validated mockup A:
// one page, one field). « chaque lundi à 9 h, résume mes e-mails » or
// "every monday at 9am summarize my emails": the timing is read, in French
// and in English, and the rest is what Djazzi will do. The field shows what
// was read before Enter, so a wrong read is seen.
//
// The phrase counts only at the start or the end of the line, so « préparer
// le point de chaque lundi avec Awa » stays a to-do. The typed hour is the
// person's; the scheduler's clock is GMT, so it is converted here, the day
// with it when the hour crosses midnight.

export interface RoutineQuickAdd {
  name: string
  instructions: string
  triggers: Triggers
}

const DAYS: [RegExp, number][] = [
  [/^(sunday|dimanche)s?$/, 0], [/^(monday|lundi)s?$/, 1], [/^(tuesday|mardi)s?$/, 2], [/^(wednesday|mercredi)s?$/, 3],
  [/^(thursday|jeudi)s?$/, 4], [/^(friday|vendredi)s?$/, 5], [/^(saturday|samedi)s?$/, 6],
]
const DAY = '(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)s?'
const EACH = '(?:every|each|chaque|tous\\s+les|toutes\\s+les)'
const HOURLY = '(?:every\\s+hour|chaque\\s+heure|toutes\\s+les\\s+heures)'
const WEEKDAYS = '(?:every\\s+weekday|on\\s+weekdays|chaque\\s+jour\\s+ouvr(?:é|able)|tous\\s+les\\s+jours\\s+ouvr(?:é|able)s|du\\s+lundi\\s+au\\s+vendredi)'
const PHRASE = `(${HOURLY}|${WEEKDAYS}|${EACH}\\s+(?:${DAY}|days?|jours?|mornings?|matins?|evenings?|soirs?)|daily)`
// An hour needs a mark: « à 9 », "at 9", « 9 h 30 », "9am", « 9:30 ». A bare number is text.
const TIME = '(?:,?\\s*(?:(?:at|à)\\s*(\\d{1,2})(?:\\s*(?:heures?|h|:)\\s*(\\d{2})?)?\\s*(am|pm)?|(\\d{1,2})\\s*(?:h|:)\\s*(\\d{2})?\\s*(am|pm)?|(\\d{1,2})\\s*(am|pm)))?'
const AT_START = new RegExp(`^\\s*${PHRASE}(?![\\p{L}\\d-])${TIME}(?![\\p{L}\\d])`, 'iu')
const AT_END = new RegExp(`(?<![\\p{L}\\d-])${PHRASE}${TIME}\\s*[.!]?\\s*$`, 'iu')

const NAME_MAX = 60

/** What a typed line asks to repeat, or null: an ordinary to-do. `offset` is `Date.getTimezoneOffset()`. */
export function parseRoutine(line: string, offset: number = new Date().getTimezoneOffset()): RoutineQuickAdd | null {
  const m = AT_START.exec(line) ?? AT_END.exec(line)
  if (!m) return null
  const rest = (line.slice(0, m.index) + line.slice(m.index + m[0].length)).replace(/^[\s,;:.–—-]+|[\s,;:–—-]+$/g, '')
  if (!/[\p{L}]/u.test(rest)) return null
  const cronExpr = cronOf(m, offset)
  if (!cronExpr) return null
  const said = rest.charAt(0).toUpperCase() + rest.slice(1)
  return { name: said.length > NAME_MAX ? `${said.slice(0, NAME_MAX - 1).trimEnd()}…` : said, instructions: said, triggers: { cronExpr } }
}

function cronOf(m: RegExpExecArray, offset: number): string | null {
  const phrase = m[1].toLowerCase()
  if (new RegExp(`^${HOURLY}$`, 'i').test(phrase)) return '0 * * * *'
  const typed = m[2] ?? m[5] ?? m[8]
  let hour = typed !== undefined ? Number(typed) : /evening|soir/.test(phrase) ? 18 : 8
  const minute = Number(m[3] ?? m[6] ?? 0)
  const half = (m[4] ?? m[7] ?? m[9])?.toLowerCase()
  if (half && (hour < 1 || hour > 12)) return null
  if (half) hour = (hour % 12) + (half === 'pm' ? 12 : 0)
  if (hour > 23 || minute > 59) return null

  const at = hour * 60 + minute + offset
  const shift = Math.floor(at / 1440)
  const utc = at - shift * 1440
  const on = (day: number) => (day + shift + 7) % 7
  const word = phrase.split(/\s+/).pop()!
  const day = DAYS.find(([re]) => re.test(word))?.[1]
  const days = new RegExp(`^${WEEKDAYS}$`, 'i').test(phrase)
    ? (shift === 0 ? '1-5' : [1, 2, 3, 4, 5].map(on).join(','))
    : day === undefined ? '*' : String(on(day))
  return `${utc % 60} ${Math.floor(utc / 60)} * * ${days}`
}
