import { describe, expect, it } from 'vitest'
import { parseRoutine } from './routine-quick-add'

const cron = (line: string, offset = 0) => parseRoutine(line, offset)?.triggers.cronExpr ?? null

describe('parseRoutine', () => {
  it('reads the timing in French and in English, at the start or the end', () => {
    expect(parseRoutine('chaque lundi à 9 h, résume mes e-mails', 0)).toEqual({
      name: 'Résume mes e-mails', instructions: 'Résume mes e-mails', triggers: { cronExpr: '0 9 * * 1' },
    })
    expect(parseRoutine('summarize my emails every monday at 9am', 0)).toMatchObject({ name: 'Summarize my emails', triggers: { cronExpr: '0 9 * * 1' } })
    expect(cron('tous les jours à 18h30 prépare le bilan')).toBe('30 18 * * *')
    expect(cron('Tous les vendredis à 17 h : fais le point')).toBe('0 17 * * 5')
    expect(cron('chaque jeudi à 9 heures, lis mes messages')).toBe('0 9 * * 4')
    expect(cron('chaque jour ouvré à 8:15 lis la presse')).toBe('15 8 * * 1-5')
    expect(cron('check the site every hour')).toBe('0 * * * *')
    expect(cron('every tuesday 3:30 pm send the recap')).toBe('30 15 * * 2')
  })

  it('takes 8:00, or 18:00 in the evening, when no hour is typed', () => {
    expect(cron('chaque matin, résume les nouvelles')).toBe('0 8 * * *')
    expect(cron('chaque soir, range mes notes')).toBe('0 18 * * *')
  })

  it('leaves a number that is no hour in the text', () => {
    expect(parseRoutine('every day 3 ideas for the blog', 0)).toMatchObject({ name: '3 ideas for the blog', triggers: { cronExpr: '0 8 * * *' } })
    expect(parseRoutine('chaque lundi 9 heures de sommeil', 0)?.instructions).toBe('9 heures de sommeil')
  })

  it('turns the hour into GMT, the day with it', () => {
    expect(cron('chaque lundi à 9 h, résume', -60)).toBe('0 8 * * 1') // Paris, winter
    expect(cron('chaque lundi à 0h30, résume', -60)).toBe('30 23 * * 0')
    expect(cron('every saturday at 10pm recap', 300)).toBe('0 3 * * 0') // New York
    expect(cron('every weekday at 10pm recap', 300)).toBe('0 3 * * 2,3,4,5,6')
  })

  it('is an ordinary to-do otherwise', () => {
    for (const line of ['appeler Sam vendredi', 'préparer le point de chaque lundi avec Awa', 'chaque lundi à 9 h', 'every day', 'chaque lundi à 27 h, dormir', 'journal chaque lundiste', '']) {
      expect(parseRoutine(line, 0), line).toBeNull()
    }
  })
})
