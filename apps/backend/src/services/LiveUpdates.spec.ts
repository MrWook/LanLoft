import EventEmitter from 'events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WebSocket } from '@fastify/websocket'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import LiveUpdatesService from './LiveUpdates'

const delay = 1000

// Just what the service uses of a ws socket
const createClient = () => {
  const client = Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    send: vi.fn(),
    ping: vi.fn(),
    // ws emits close once the socket is terminated
    terminate: vi.fn(function (this: EventEmitter) {
      this.emit('close')
    }),
  })
  return client
}

const addClient = (service: LiveUpdatesService) => {
  const client = createClient()
  service.addClient(client as unknown as WebSocket)
  return client
}

const sentTopics = (client: ReturnType<typeof createClient>) => {
  return client.send.mock.calls.map(
    ([data]) => JSON.parse(data as string) as unknown,
  )
}

describe('LiveUpdatesService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should send the published topics to every client after the delay', () => {
    const service = new LiveUpdatesService(delay)
    const clientA = addClient(service)
    const clientB = addClient(service)

    service.publish([LiveUpdateTopic.TIMETABLE])

    expect(clientA.send).not.toHaveBeenCalled()
    vi.advanceTimersByTime(delay)
    expect(sentTopics(clientA)).toEqual([
      { type: 'topics', topics: ['timetable'] },
    ])
    expect(sentTopics(clientB)).toEqual([
      { type: 'topics', topics: ['timetable'] },
    ])
  })

  it('should send the topics published within the delay as one message, each topic once', () => {
    const service = new LiveUpdatesService(delay)
    const client = addClient(service)

    service.publish([LiveUpdateTopic.PLAYING])
    vi.advanceTimersByTime(delay / 2)
    service.publish([LiveUpdateTopic.PLAYING, LiveUpdateTopic.GAME_SERVERS])
    vi.advanceTimersByTime(delay / 2)

    expect(sentTopics(client)).toEqual([
      { type: 'topics', topics: ['playing', 'gameServers'] },
    ])
  })

  it('should send the topics published after a message with the next message', () => {
    const service = new LiveUpdatesService(delay)
    const client = addClient(service)

    service.publish([LiveUpdateTopic.PLAYING])
    vi.advanceTimersByTime(delay)
    service.publish([LiveUpdateTopic.RULES])
    vi.advanceTimersByTime(delay)

    expect(sentTopics(client)).toEqual([
      { type: 'topics', topics: ['playing'] },
      { type: 'topics', topics: ['rules'] },
    ])
  })

  it('should not send anything without topics', () => {
    const service = new LiveUpdatesService(delay)
    const client = addClient(service)

    service.publish([])
    vi.advanceTimersByTime(delay)

    expect(client.send).not.toHaveBeenCalled()
  })

  it('should not send to a closed client anymore', () => {
    const service = new LiveUpdatesService(delay)
    const client = addClient(service)

    client.emit('close')
    service.publish([LiveUpdateTopic.PLAYING])
    vi.advanceTimersByTime(delay)

    expect(client.send).not.toHaveBeenCalled()
  })

  it('should skip a client that is closing', () => {
    const service = new LiveUpdatesService(delay)
    const closingClient = addClient(service)
    closingClient.readyState = 2
    const openClient = addClient(service)

    service.publish([LiveUpdateTopic.PLAYING])
    vi.advanceTimersByTime(delay)

    expect(closingClient.send).not.toHaveBeenCalled()
    expect(openClient.send).toHaveBeenCalledOnce()
  })

  it('should drop the pending topics once stopped', () => {
    const service = new LiveUpdatesService(delay)
    const client = addClient(service)

    service.publish([LiveUpdateTopic.PLAYING])
    service.stop()
    vi.advanceTimersByTime(delay)

    expect(client.send).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('should ping every client and terminate one that did not answer the last ping', () => {
    const heartbeat = 30_000
    const service = new LiveUpdatesService(delay, heartbeat)
    const answering = addClient(service)
    const silent = addClient(service)
    answering.ping.mockImplementation(() => answering.emit('pong'))

    vi.advanceTimersByTime(heartbeat)
    expect(answering.ping).toHaveBeenCalledTimes(1)
    expect(silent.ping).toHaveBeenCalledTimes(1)
    expect(silent.terminate).not.toHaveBeenCalled()

    vi.advanceTimersByTime(heartbeat)
    expect(silent.terminate).toHaveBeenCalledTimes(1)
    expect(answering.terminate).not.toHaveBeenCalled()
    expect(answering.ping).toHaveBeenCalledTimes(2)

    // the terminated client gets no more topics
    service.publish([LiveUpdateTopic.TIMETABLE])
    vi.advanceTimersByTime(delay)
    expect(answering.send).toHaveBeenCalledTimes(1)
    expect(silent.send).not.toHaveBeenCalled()
  })

  it('should stop the heartbeat once the last client is gone', () => {
    const heartbeat = 30_000
    const service = new LiveUpdatesService(delay, heartbeat)
    const client = addClient(service)

    client.emit('close')
    vi.advanceTimersByTime(heartbeat)

    expect(client.ping).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
