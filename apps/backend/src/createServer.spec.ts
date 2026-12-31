import { afterAll, beforeAll, it, describe, expect, vi } from 'vitest'
import createServer from './createServer'
import GamedigGameServerPoll from './helper/GamedigGameServerPoll'

describe('Error', () => {
  it('should render 403 error', async () => {
    const app = await createServer()
    const response = await app.inject({
      method: 'GET',
      url: '/.well-known/server-health',
    })

    expect(response.statusCode).toBe(200)
  })
})

describe('routes', () => {
  let app: Awaited<ReturnType<typeof createServer>>

  beforeAll(async () => {
    app = await createServer()
  })

  afterAll(async () => {
    await app.close()
  })

  // the frontend calls these urls, see composables/pages/gaming/usePlaying.ts
  it.each([
    ['GET', '/api/gaming/playing/games'],
    ['DELETE', '/api/gaming/playing/:gamedigId'],
  ] as const)('should serve %s %s', (method, url) => {
    expect(app.hasRoute({ method, url })).toBe(true)
  })
})

describe('game server polling', () => {
  const mockPoll = () => ({
    handlePolling: vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined),
    startPoll: vi
      .spyOn(GamedigGameServerPoll.prototype, 'startPoll')
      .mockResolvedValue(undefined),
    stopPoll: vi
      .spyOn(GamedigGameServerPoll.prototype, 'stopPoll')
      .mockResolvedValue(undefined),
  })

  it('should poll the game servers right away and regularly once listening', async () => {
    const poll = mockPoll()
    const app = await createServer({ pollGameServers: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(poll.startPoll).toHaveBeenCalledOnce()
    })
    expect(poll.handlePolling).toHaveBeenCalledOnce()
    expect(poll.stopPoll).not.toHaveBeenCalled()

    await app.close()

    expect(poll.stopPoll).toHaveBeenCalledOnce()
  })

  it('should finish the first poll before closing the database', async () => {
    const poll = mockPoll()
    let finishPoll: (() => void) | undefined
    poll.handlePolling.mockReturnValue(
      new Promise<void>((resolve) => {
        finishPoll = resolve
      }),
    )
    const app = await createServer({ pollGameServers: true })
    await app.listen({ port: 0 })
    await vi.waitFor(() => {
      expect(poll.handlePolling).toHaveBeenCalledOnce()
    })

    let isClosed = false
    const closing = app.close().then(() => {
      isClosed = true
    })
    await new Promise((resolve) => {
      setTimeout(resolve, 50)
    })
    expect(isClosed).toBe(false)

    finishPoll?.()
    await closing
    expect(isClosed).toBe(true)
  })

  it('should not poll the game servers unless asked to', async () => {
    const poll = mockPoll()
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(poll.handlePolling).not.toHaveBeenCalled()
    expect(poll.startPoll).not.toHaveBeenCalled()
  })
})
