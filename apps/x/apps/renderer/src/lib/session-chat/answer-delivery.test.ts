import { describe, expect, it } from 'vitest'
import { deliverAnswer, isAlreadySettled } from './answer-delivery'

const noWait = async () => {}

describe('deliverAnswer', () => {
  it('retries a transient failure until the answer goes through', async () => {
    let calls = 0
    await deliverAnswer(async () => {
      calls++
      if (calls < 3) throw new Error('rpc sessions:respondToPermission failed with status 502')
    }, [5, 5, 5], noWait)
    expect(calls).toBe(3)
  })

  it('gives up with the last error after every retry failed', async () => {
    let calls = 0
    await expect(deliverAnswer(async () => {
      calls++
      throw new Error('fetch failed')
    }, [1, 1], noWait)).rejects.toThrow('fetch failed')
    expect(calls).toBe(3)
  })

  it('stops at once when the turn already holds an answer', async () => {
    let calls = 0
    const outcome = await deliverAnswer(async () => {
      calls++
      throw new Error('no pending permission for tool call tc1')
    }, [1, 1], noWait)
    expect(calls).toBe(1)
    expect(outcome).toBe('settled')
  })

  it('recognises the runtime words for a settled ask', () => {
    expect(isAlreadySettled(new Error('no pending async tool call B'))).toBe(true)
    expect(isAlreadySettled(new Error('turn t1 is terminal; input rejected'))).toBe(true)
    expect(isAlreadySettled(new Error('fetch failed'))).toBe(false)
  })
})
