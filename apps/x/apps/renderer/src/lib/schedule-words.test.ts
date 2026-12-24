import { describe, expect, it } from 'vitest'
import { cronWords, isPlanner, scheduleWords } from './schedule-words'
import { parseRoutine } from './routine-quick-add'

// A task's timing in plain words (Djazzi, 02/10/2026), at the person's hour.

describe('cronWords', () => {
  it('says the common shapes in words', () => {
    expect(cronWords('0 7 * * *', 0)).toBe('Every day at 07:00')
    expect(cronWords('30 18 * * 1-5', 0)).toBe('Weekdays at 18:30')
    expect(cronWords('0 8 * * 1', 0)).toBe('Every Monday at 08:00')
    expect(cronWords('0 9 * * 0', 0)).toBe('Every Sunday at 09:00')
    expect(cronWords('0 9 * * 7', 0)).toBe('Every Sunday at 09:00')
    expect(cronWords('*/15 * * * *', 0)).toBe('Every 15 minutes')
    expect(cronWords('0 * * * *', 0)).toBe('Every hour')
    expect(cronWords('0 */6 * * *', 0)).toBe('Every 6 hours')
  })

  it('gives the hour of the person, and the day with it', () => {
    const paris = -60, newYork = 300, tokyo = -540
    expect(cronWords('0 8 * * 1', paris)).toBe('Every Monday at 09:00')
    expect(cronWords('0 2 * * 2', newYork)).toBe('Every Monday at 21:00')
    expect(cronWords('0 23 * * 0,1,2,3,4', tokyo)).toBe('Weekdays at 08:00')
    expect(cronWords('0 23 * * 6', tokyo)).toBe('Every Sunday at 08:00')
    expect(scheduleWords({ windows: [{ startTime: '23:30', endTime: '01:00' }] }, paris)).toEqual(['Every day between 00:30 and 02:00'])
  })

  it('reads back what was typed on the Tasks page', () => {
    for (const offset of [0, -60, 300, -540, 570]) {
      expect(scheduleWords(parseRoutine('chaque lundi à 9 h, résume mes e-mails', offset)!.triggers, offset)).toEqual(['Every Monday at 09:00'])
      expect(scheduleWords(parseRoutine('every weekday at 7am check the site', offset)!.triggers, offset)).toEqual(['Weekdays at 07:00'])
    }
  })

  it('gives up on the rest, and the expression is shown as written', () => {
    expect(cronWords('0 9 1 * *', 0)).toBeNull()
    expect(scheduleWords({ cronExpr: '0 9 1 * *' })).toEqual(['0 9 1 * *'])
  })
})

describe('scheduleWords', () => {
  it('says every trigger, or that the task runs only by hand', () => {
    expect(scheduleWords({ windows: [{ startTime: '06:30', endTime: '09:30' }] }, 0)).toEqual(['Every day between 06:30 and 09:30'])
    expect(scheduleWords({ cronExpr: '0 7 * * *', eventMatchCriteria: 'a meeting ends' }, 0)).toEqual(['Every day at 07:00', 'When something it watches for happens'])
    expect(scheduleWords(undefined)).toEqual(['Only when you run it'])
  })
})

describe('isPlanner', () => {
  it('knows the seeded morning planner, in either language', () => {
    expect(isPlanner({ slug: 'morning-planner', name: 'Morning planner' })).toBe(true)
    expect(isPlanner({ slug: 'x', name: 'Planificateur du matin' })).toBe(true)
    expect(isPlanner({ slug: 'resume', name: 'Résumé du matin' })).toBe(false)
  })
})
