import { afterEach, describe, expect, it } from 'vitest'
import pluginWebsocket from '@fastify/websocket'
import type { FastifyInstance } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import setupFastify from '../../../tests/setup/setupFastify'
import LiveUpdatesService from '../../services/LiveUpdates'
import liveUpdatesRoute from './liveUpdates.route'

let app: FastifyInstance

const connect = async () => {
  app = await setupFastify()
  await app.register(pluginWebsocket)
  app.decorate('liveUpdates', new LiveUpdatesService(0))
  await app.register(liveUpdatesRoute, { prefix: '/live-updates' })
  await app.ready()
  return await app.injectWS('/live-updates')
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

  it('should send the published topics to a connected client', async () => {
    const socket = await connect()
    const message = nextMessage(socket)

    app.liveUpdates.publish([LiveUpdateTopic.TIMETABLE])

    expect(JSON.parse(await message)).toEqual({ topics: ['timetable'] })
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
