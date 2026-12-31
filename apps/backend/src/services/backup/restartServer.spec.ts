import { EventEmitter } from 'node:events'
import type { FastifyInstance, FastifyReply } from 'fastify'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest'
import { RESTART_DELAY_MS, scheduleRestart } from './restartServer'

const setup = (writableFinished = false, destroyed = false) => {
  const raw = Object.assign(new EventEmitter(), {
    writableFinished,
    destroyed,
  })
  const close = vi.fn().mockResolvedValue(undefined)
  const fastify = {
    close,
    log: { error: vi.fn() },
  } as unknown as FastifyInstance
  const reply = { raw } as unknown as FastifyReply
  return { raw, close, fastify, reply }
}

describe('scheduleRestart', () => {
  let exit: MockInstance<typeof process.exit>

  beforeEach(() => {
    vi.useFakeTimers()
    exit = vi
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as never)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('waits for the response and the live update flush before it closes and exits', async () => {
    const { raw, close, fastify, reply } = setup()

    scheduleRestart(fastify, reply)
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS * 2)
    expect(close).not.toHaveBeenCalled()

    raw.emit('finish')
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS - 1)
    expect(close).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(close).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledWith(0)
  })

  it('starts the delay at once when the response is out already', async () => {
    const { close, fastify, reply } = setup(true)

    scheduleRestart(fastify, reply)
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS)

    expect(close).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledWith(0)
  })

  it('restarts when the browser went away before the response was out', async () => {
    const { raw, close, fastify, reply } = setup()

    scheduleRestart(fastify, reply)
    raw.emit('close')
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS)

    expect(close).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledWith(0)
  })

  it('starts the delay at once when the connection is gone already', async () => {
    const { close, fastify, reply } = setup(false, true)

    scheduleRestart(fastify, reply)
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS)

    expect(close).toHaveBeenCalledOnce()
  })

  it('restarts once when the response finishes and the connection closes after it', async () => {
    const { raw, close, fastify, reply } = setup()

    scheduleRestart(fastify, reply)
    raw.emit('finish')
    raw.emit('close')
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS * 2)

    expect(close).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledOnce()
  })

  it('exits although closing the server failed', async () => {
    const { close, fastify, reply } = setup(true)
    close.mockRejectedValue(new Error('hanging connection'))

    scheduleRestart(fastify, reply)
    await vi.advanceTimersByTimeAsync(RESTART_DELAY_MS)

    expect(exit).toHaveBeenCalledWith(0)
  })
})
