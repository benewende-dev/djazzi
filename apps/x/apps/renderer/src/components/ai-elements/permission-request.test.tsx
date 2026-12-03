import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PermissionRequest } from './permission-request'

// 02/12/2026, validated mockup « Accord : état Envoi »: « Autoriser »
// clicked while the instance was frozen showed nothing, and a second click
// came back as an error.

const toolCall = { type: 'tool-call' as const, toolCallId: 'tc1', toolName: 'game_playtest', arguments: {} }

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('PermissionRequest — an answer on its way', () => {
  it('shows « Sending… » at once and sends one answer for two clicks', () => {
    const onApprove = vi.fn(() => new Promise<void>(() => {}))
    render(<PermissionRequest toolCall={toolCall} onApprove={onApprove} onDeny={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /allow/i }))
    const sending = screen.getByRole('button', { name: /sending/i })
    expect(sending).toBeDisabled()
    expect(screen.getByRole('button', { name: /deny/i })).toBeDisabled()
    fireEvent.click(sending)
    expect(onApprove).toHaveBeenCalledTimes(1)
  })

  it('says it keeps sending when the answer is slow', () => {
    vi.useFakeTimers()
    render(<PermissionRequest toolCall={toolCall} onApprove={() => new Promise<void>(() => {})} />)
    fireEvent.click(screen.getByRole('button', { name: /allow/i }))
    expect(screen.queryByRole('status')).toBeNull()
    act(() => { vi.advanceTimersByTime(2_000) })
    expect(screen.getByRole('status').textContent).toMatch(/not lost/)
  })

  it('gives the buttons back with the reason when every retry failed', async () => {
    render(<PermissionRequest toolCall={toolCall} onApprove={() => Promise.reject(new Error('fetch failed'))} />)
    fireEvent.click(screen.getByRole('button', { name: /allow/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not sent/)
    expect(screen.getByRole('button', { name: /allow/i })).toBeEnabled()
  })
})
