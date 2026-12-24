import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatRelativeTime } from './relative-time'

describe('formatRelativeTime', () => {
  afterEach(() => vi.useRealTimers())

  it('does not write months as minutes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T12:00:00Z'))
    expect(formatRelativeTime('2026-12-24T11:59:00Z')).toBe('1 m')
    expect(formatRelativeTime('2026-11-09T10:41:57Z')).toBe('1 mo')
    expect(formatRelativeTime('2026-07-24T12:00:00Z')).toBe('5 mo')
  })
})
