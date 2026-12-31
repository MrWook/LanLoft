import { afterEach, describe, expect, it, vi } from 'vitest'
import pluginWebsocket from '@fastify/websocket'
import type { FastifyInstance } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import setupFastify from '../../../tests/setup/setupFastify'
import LiveUpdatesService from '../../services/LiveUpdates'
import findRequestUser from '../../fastify/plugins/authenticate/findRequestUser'
import liveUpdatesRoute from './liveUpdates.route'

vi.mock('../../fastify/plugins/authenticate/findRequestUser')

let app: FastifyInstance

const connect = async (headers?: Record<string, string>) => {
  app = await setupFastify()
  await app.register(pluginWebsocket)
  app.decorate('liveUpdates', new LiveUpdatesService(0))
  await app.register(liveUpdatesRoute, { prefix: '/live-updates' })
  await app.ready()
  return await app.injectWS('/live-updates', { headers })
}

const nextMessage = (socket: Awaited<ReturnType<typeof connect>>) => {
  return new Promise<string>((resolve) => {
    socket.once('message', (data) => {
      resolve((data as Buffer).toString())
    })
  })
}

describe('GET /live-updates', () => {
  afterEach(async () => {
    await app.close()
  })

  it('should connect a guest without a session', async () => {
    vi.mocked(findRequestUser).mockResolvedValue(null)
    app = await setupFastify()
    await app.register(pluginWebsocket)
    const liveUpdates = new LiveUpdatesService(0)
    const addClient = vi.spyOn(liveUpdates, 'addClient')
    app.decorate('liveUpdates', liveUpdates)
    await app.register(liveUpdatesRoute, { prefix: '/live-updates' })
    await app.ready()

    const socket = await app.injectWS('/live-updates')
    await vi.waitFor(() => {
      expect(addClient).toHaveBeenCalledOnce()
    })

    expect(addClient).toHaveBeenCalledWith(expect.anything(), null)
    socket.terminate()
  })

  it('should connect a logged-in user with their session', async () => {
    const user = { userId: 7, permissionGroupId: 3, isSuper: false }
    vi.mocked(findRequestUser).mockResolvedValue(user)
    app = await setupFastify()
    await app.register(pluginWebsocket)
    const liveUpdates = new LiveUpdatesService(0)
    const addClient = vi.spyOn(liveUpdates, 'addClient')
    app.decorate('liveUpdates', liveUpdates)
    await app.register(liveUpdatesRoute, { prefix: '/live-updates' })
    await app.ready()

    const socket = await app.injectWS('/live-updates', {
      headers: { cookie: 'authorization=token' },
    })
    await vi.waitFor(() => {
      expect(addClient).toHaveBeenCalledOnce()
    })

    const call = addClient.mock.calls.at(0)
    const session = call?.[1]
    expect(session?.user).toEqual(user)
    expect(await session?.verify()).toEqual(user)
    socket.terminate()
  })

  it('should send the published topics to a connected client', async () => {
    const socket = await connect()
    const message = nextMessage(socket)

    app.liveUpdates.publish([LiveUpdateTopic.TIMETABLE])

    expect(JSON.parse(await message)).toEqual({
      type: 'topics',
      topics: ['timetable'],
    })
    socket.terminate()
  })

  it('should answer a ping with a pong', async () => {
    const socket = await connect()
    const message = nextMessage(socket)

    socket.send('ping')

    expect(await message).toBe('pong')
    socket.terminate()
  })
})
