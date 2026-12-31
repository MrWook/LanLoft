import { afterAll, beforeAll, it, describe, expect, vi } from 'vitest'
import createServer from './createServer'
import GamedigGameServerPoll from './helper/GamedigGameServerPoll'

describe('server health', () => {
  // boots the whole server with every migration, which takes its time while the other specs run
  it('should answer the health check with 200', async () => {
    const app = await createServer()
    try {
      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/server-health',
      })

      expect(response.statusCode).toBe(200)
    } finally {
      await app.close()
    }
  }, 30_000)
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

  describe('live updates', () => {
    // wrapped, so awaiting the connection doesn't wait for the message as well
    const connect = async () => {
      const socket = await app.injectWS('/api/live-updates')
      const nextMessage = new Promise<unknown>((resolve) => {
        socket.once('message', (data) => {
          resolve(JSON.parse((data as Buffer).toString()))
          socket.terminate()
        })
      })
      return { nextMessage }
    }

    it('should tell the clients when a machine reports another game', async () => {
      const { nextMessage } = await connect()

      const response = await app.inject({
        method: 'GET',
        url: '/api/gaming/playing/eti',
        query: {
          macaddr1: `live-updates-${Date.now()}`,
          board_manufacturer: 'test',
          baseboard: 'test',
          system_product_name: 'test',
          bios_release: 'test',
          cpu: 'test',
          windows_edition: 'test',
          player_name: 'Player1',
          current_game: 'cs2',
        },
      })

      expect(response.statusCode).toBe(200)
      expect(await nextMessage).toEqual({ topics: ['playing'] })
    })

    it('should tell the clients about the topics of a route once it succeeded', async () => {
      const { nextMessage } = await connect()

      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/feedback',
        payload: { feedback: 'More pizza', username: 'Player1' },
      })

      expect(response.statusCode).toBe(200)
      expect(await nextMessage).toEqual({ topics: ['feedback'] })
    })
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
