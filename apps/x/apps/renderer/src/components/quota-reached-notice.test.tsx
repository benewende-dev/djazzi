import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

// The bubble only frames the notice; its markdown renderer is not under test.
vi.mock('@/components/ai-elements/message', () => ({
  Message: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  MessageContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
import { QuotaReachedNotice } from './quota-reached-notice'
import { closePlans, isPlansOpen } from '@/lib/plans-window'

afterEach(() => closePlans())

describe('QuotaReachedNotice', () => {
  it('names the window, says when it comes back, and opens the plans', () => {
    render(<QuotaReachedNotice id="e1" quota={{ window: 'week', resetsAt: '2999-01-04T09:00:00.000Z' }} />)
    expect(screen.getByText('Weekly limit reached')).toBeTruthy()
    expect(screen.getByText(/^It renews .+ at 09:00 GMT\.$/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'View plans' }))
    expect(isPlansOpen()).toBe(true)
  })

  it('says no time it was not given', () => {
    render(<QuotaReachedNotice id="e2" quota={{ window: 'session' }} />)
    expect(screen.getByText('5-hour session limit reached')).toBeTruthy()
    expect(screen.getByText('It starts over within 5 hours.')).toBeTruthy()
  })
})
