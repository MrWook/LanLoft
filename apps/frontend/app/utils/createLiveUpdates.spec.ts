// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import createLiveUpdates from './createLiveUpdates'

// Opens, receives and drops only when a test says so
class FakeWebSocket {
  static instances: FakeWebSocket[] = []

  onopen?: () => void
  onclose?: (event: { code: number }) => void
  onmessage?: (event: { data: string }) => void
  send = vi.fn()
  // a browser fires the close event later, see drop()
  close = vi.fn()

  constructor(public url: string) {
    FakeWebSocket.instances.push(this)
  }

  open() {
    this.onopen?.()
  }

  receive(data: string) {
    this.onmessage?.({ data })
  }

  drop(code = 1006) {
    this.onclose?.({ code })
  }
}

const latestSocket = () => FakeWebSocket.instances.at(-1)!

let scope: EffectScope

// the listeners run after a random wait of up to a second
const waitForRefresh = () => vi.advanceTimersByTimeAsync(1000)

// The first open refreshes every listener once, as the page may come from the cache of the service worker, so a
// test of the messages starts after that refresh and clears its calls.
const connect = async () => {
  latestSocket().open()
  await waitForRefresh()
  vi.clearAllMocks()
}

// the plugin connects once the first page is hydrated
const create = (apiUrl = 'http://localhost:3000') => {
  const liveUpdates = scope.run(() => createLiveUpdates(apiUrl))!
  liveUpdates.connect()
  return liveUpdates
}

describe('createLiveUpdates', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it.each([
    ['http://localhost:3000', 'ws://localhost:3000/api/live-updates'],
    ['https://api.lan.party', 'wss://api.lan.party/api/live-updates'],
    // relative to the page, jsdom serves it from http://localhost:3000/
    ['/backend', 'ws://localhost:3000/backend/api/live-updates'],
  ])('should connect to the live updates of %s', (apiUrl, url) => {
    create(apiUrl)

    expect(FakeWebSocket.instances).toHaveLength(1)
    expect(latestSocket().url).toBe(url)
  })

  it('should open no socket before connect()', () => {
    scope.run(() => createLiveUpdates('http://localhost:3000'))

    expect(FakeWebSocket.instances).toHaveLength(0)
  })

  it('should be connected only while the socket is open', () => {
    const { isConnected } = create()

    expect(isConnected.value).toBe(false)
    latestSocket().open()
    expect(isConnected.value).toBe(true)
    latestSocket().drop()
    expect(isConnected.value).toBe(false)
  })

  it('should call the listeners of the topics of a message', async () => {
    const liveUpdates = create()
    const onPlaying = vi.fn()
    const onTimetable = vi.fn()
    const onRules = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, onPlaying)
    liveUpdates.subscribe(LiveUpdateTopic.TIMETABLE, onTimetable)
    liveUpdates.subscribe(LiveUpdateTopic.RULES, onRules)
    await connect()

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing', 'timetable'] }),
    )
    await waitForRefresh()

    expect(onPlaying).toHaveBeenCalledOnce()
    expect(onTimetable).toHaveBeenCalledOnce()
    expect(onRules).not.toHaveBeenCalled()
  })

  it('should call every listener of a topic', async () => {
    const liveUpdates = create()
    const listenerA = vi.fn()
    const listenerB = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listenerA)
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listenerB)
    await connect()

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    await waitForRefresh()

    expect(listenerA).toHaveBeenCalledOnce()
    expect(listenerB).toHaveBeenCalledOnce()
  })

  it('should call a listener of several topics once per message', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    liveUpdates.subscribe(LiveUpdateTopic.TIMETABLE, listener)
    await connect()

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing', 'timetable'] }),
    )
    await waitForRefresh()

    expect(listener).toHaveBeenCalledOnce()
  })

  it('should wait a random time of up to a second before calling the listeners', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    await connect()
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.4)

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    await vi.advanceTimersByTimeAsync(399)
    expect(listener).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(listener).toHaveBeenCalledOnce()
  })

  it('should call the listeners once for the messages that arrive during the wait', async () => {
    const liveUpdates = create()
    const onPlaying = vi.fn()
    const onTimetable = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, onPlaying)
    liveUpdates.subscribe(LiveUpdateTopic.TIMETABLE, onTimetable)
    await connect()

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing', 'timetable'] }),
    )
    await waitForRefresh()

    expect(onPlaying).toHaveBeenCalledOnce()
    expect(onTimetable).toHaveBeenCalledOnce()
  })

  it('should call the listeners again for a message after the wait', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    await connect()

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    await waitForRefresh()
    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    await waitForRefresh()

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('should not call the listeners once its scope is stopped during the wait', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    await connect()

    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    scope.stop()
    await waitForRefresh()

    expect(listener).not.toHaveBeenCalled()
  })

  it('should no longer call an unsubscribed listener', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    const unsubscribe = liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    await connect()

    unsubscribe()
    latestSocket().receive(
      JSON.stringify({ type: 'topics', topics: ['playing'] }),
    )
    await waitForRefresh()

    expect(listener).not.toHaveBeenCalled()
  })

  it.each(['not json', 'null', '{}', '{"topics":"playing"}'])(
    'should ignore the message %s',
    async (data) => {
      const liveUpdates = create()
      const listener = vi.fn()
      liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
      await connect()

      expect(() => {
        latestSocket().receive(data)
      }).not.toThrow()
      await waitForRefresh()
      expect(listener).not.toHaveBeenCalled()
    },
  )

  it('should call every listener once on the first connect, as the service worker may have served a cached page', async () => {
    const liveUpdates = create()
    const onPlaying = vi.fn()
    const onRules = vi.fn()
    const onRestart = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, onPlaying)
    liveUpdates.subscribe(LiveUpdateTopic.RULES, onRules)
    liveUpdates.subscribe(LiveUpdateTopic.SERVER_RESTART, onRestart)

    latestSocket().open()
    expect(onPlaying).not.toHaveBeenCalled()
    await waitForRefresh()

    expect(onPlaying).toHaveBeenCalledOnce()
    expect(onRules).toHaveBeenCalledOnce()
    expect(onRestart).not.toHaveBeenCalled()
  })

  it('should reconnect after the connection dropped and then call every listener, as updates were missed', async () => {
    const liveUpdates = create()
    const onPlaying = vi.fn()
    const onRules = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, onPlaying)
    liveUpdates.subscribe(LiveUpdateTopic.RULES, onRules)
    await connect()

    latestSocket().drop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(FakeWebSocket.instances).toHaveLength(2)
    expect(onPlaying).not.toHaveBeenCalled()
    latestSocket().open()
    await waitForRefresh()

    expect(liveUpdates.isConnected.value).toBe(true)
    expect(onPlaying).toHaveBeenCalledOnce()
    expect(onRules).toHaveBeenCalledOnce()
  })

  it('should not call a server restart listener after a reconnect, as it would reload the page', async () => {
    const liveUpdates = create()
    const onRestart = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.SERVER_RESTART, onRestart)
    await connect()

    latestSocket().drop()
    await vi.advanceTimersByTimeAsync(1000)
    latestSocket().open()
    await waitForRefresh()

    expect(onRestart).not.toHaveBeenCalled()
  })

  it('should call a listener of several topics once after a reconnect', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    liveUpdates.subscribe(LiveUpdateTopic.RULES, listener)
    await connect()

    latestSocket().drop()
    await vi.advanceTimersByTimeAsync(1000)
    latestSocket().open()
    await waitForRefresh()

    expect(listener).toHaveBeenCalledOnce()
  })

  it('should call every listener once connected after the first attempt failed', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)

    latestSocket().drop()
    await vi.advanceTimersByTimeAsync(1000)
    latestSocket().open()
    await waitForRefresh()

    expect(listener).toHaveBeenCalledOnce()
  })

  it('should wait longer with every failed attempt, at most 30 seconds', async () => {
    create()

    for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
      const attempts = FakeWebSocket.instances.length
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(FakeWebSocket.instances).toHaveLength(attempts)
      await vi.advanceTimersByTimeAsync(1)
      expect(FakeWebSocket.instances).toHaveLength(attempts + 1)
    }
  })

  it('should tell the backend whether a tab is in use', () => {
    const liveUpdates = create()
    latestSocket().open()

    liveUpdates.sendPresence('idle')

    expect(latestSocket().send).toHaveBeenCalledExactlyOnceWith(
      JSON.stringify({ type: 'presence', state: 'idle' }),
    )
  })

  it('should send a ping every 30 seconds while connected', async () => {
    create()
    latestSocket().open()

    await vi.advanceTimersByTimeAsync(30000)
    expect(latestSocket().send).toHaveBeenCalledExactlyOnceWith('ping')
    latestSocket().receive('pong')
    await vi.advanceTimersByTimeAsync(30000)

    expect(latestSocket().send).toHaveBeenCalledTimes(2)
    expect(latestSocket().close).not.toHaveBeenCalled()
  })

  it('should give up a connection that answers no ping, to reconnect', async () => {
    const liveUpdates = create()
    latestSocket().open()
    const silentSocket = latestSocket()

    await vi.advanceTimersByTimeAsync(30000 + 10000)

    expect(silentSocket.close).toHaveBeenCalledOnce()
    expect(liveUpdates.isConnected.value).toBe(false)
    silentSocket.drop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(FakeWebSocket.instances).toHaveLength(2)
  })

  it('should not pass the pong on to the listeners', async () => {
    const liveUpdates = create()
    const listener = vi.fn()
    liveUpdates.subscribe(LiveUpdateTopic.PLAYING, listener)
    await connect()

    latestSocket().receive('pong')
    await waitForRefresh()

    expect(listener).not.toHaveBeenCalled()
  })

  it('should close the connection once its scope is stopped', async () => {
    create()
    latestSocket().open()

    scope.stop()
    latestSocket().drop()
    await vi.advanceTimersByTimeAsync(30000)

    expect(latestSocket().close).toHaveBeenCalledOnce()
    expect(FakeWebSocket.instances).toHaveLength(1)
  })
  describe('chat events', () => {
    const chatEvent = {
      kind: 'conversation.changed',
      conversationId: 7,
    } satisfies ChatEvent
    const chatMessage = JSON.stringify({ type: 'chat', event: chatEvent })

    it('should hand a chat event to the chat listeners at once and not to the topic listeners', async () => {
      const liveUpdates = create()
      const onTopic = vi.fn()
      const onChat = vi.fn()
      liveUpdates.subscribe(LiveUpdateTopic.PLAYING, onTopic)
      liveUpdates.onChat(onChat)
      await connect()

      latestSocket().receive(chatMessage)
      expect(onChat).toHaveBeenCalledExactlyOnceWith(chatEvent)
      await waitForRefresh()

      expect(onTopic).not.toHaveBeenCalled()
      expect(onChat).toHaveBeenCalledOnce()
    })

    it('should no longer call an unsubscribed chat listener', () => {
      const liveUpdates = create()
      const onChat = vi.fn()
      const unsubscribe = liveUpdates.onChat(onChat)
      latestSocket().open()

      unsubscribe()
      latestSocket().receive(chatMessage)

      expect(onChat).not.toHaveBeenCalled()
    })

    it('should call the other chat listeners when one throws', () => {
      const liveUpdates = create()
      const failing = vi.fn(() => {
        throw new Error('broken')
      })
      const onChat = vi.fn()
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      liveUpdates.onChat(failing)
      liveUpdates.onChat(onChat)
      latestSocket().open()

      expect(() => {
        latestSocket().receive(chatMessage)
      }).not.toThrow()

      expect(onChat).toHaveBeenCalledOnce()
    })

    it.each([
      '{"type":"unknown"}',
      '{"type":"chat"}',
      '{"type":"chat","event":"text"}',
      '{"type":"chat","event":null}',
      '[]',
    ])('should ignore the message %s', async (data) => {
      const liveUpdates = create()
      const onChat = vi.fn()
      const onTopic = vi.fn()
      liveUpdates.onChat(onChat)
      liveUpdates.subscribe(LiveUpdateTopic.PLAYING, onTopic)
      await connect()

      expect(() => {
        latestSocket().receive(data)
      }).not.toThrow()
      await waitForRefresh()

      expect(onChat).not.toHaveBeenCalled()
      expect(onTopic).not.toHaveBeenCalled()
    })
  })

  describe('reconnect', () => {
    it('should call the reconnect listeners on the second open, not the first', async () => {
      const liveUpdates = create()
      const onReconnect = vi.fn()
      liveUpdates.onReconnect(onReconnect)

      latestSocket().open()
      expect(onReconnect).not.toHaveBeenCalled()
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(1000)
      latestSocket().open()

      expect(onReconnect).toHaveBeenCalledOnce()
    })

    it('should no longer call an unsubscribed reconnect listener', async () => {
      const liveUpdates = create()
      const onReconnect = vi.fn()
      const unsubscribe = liveUpdates.onReconnect(onReconnect)
      latestSocket().open()

      unsubscribe()
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(1000)
      latestSocket().open()

      expect(onReconnect).not.toHaveBeenCalled()
    })

    it('should reconnect at once after a close with 4001', () => {
      const liveUpdates = create()
      const onReconnect = vi.fn()
      liveUpdates.onReconnect(onReconnect)
      latestSocket().open()

      latestSocket().drop(4001)

      expect(FakeWebSocket.instances).toHaveLength(2)
      latestSocket().open()
      expect(onReconnect).toHaveBeenCalledOnce()
    })

    it('should call the session ended listeners once the socket opened again after a close with 4001', () => {
      const liveUpdates = create()
      const onSessionEnded = vi.fn()
      liveUpdates.onSessionEnded(onSessionEnded)
      latestSocket().open()

      latestSocket().drop(4001)
      expect(onSessionEnded).not.toHaveBeenCalled()
      latestSocket().open()

      expect(onSessionEnded).toHaveBeenCalledOnce()
    })

    it('should not call the session ended listeners after a connection that merely dropped', async () => {
      const liveUpdates = create()
      const onSessionEnded = vi.fn()
      liveUpdates.onSessionEnded(onSessionEnded)
      latestSocket().open()

      latestSocket().drop(4001)
      latestSocket().open()
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(1000)
      latestSocket().open()

      expect(onSessionEnded).toHaveBeenCalledOnce()
    })

    it('should no longer call an unsubscribed session ended listener', () => {
      const liveUpdates = create()
      const onSessionEnded = vi.fn()
      const unsubscribe = liveUpdates.onSessionEnded(onSessionEnded)
      latestSocket().open()

      unsubscribe()
      latestSocket().drop(4001)
      latestSocket().open()

      expect(onSessionEnded).not.toHaveBeenCalled()
    })

    it('should open a new socket on reconnect() and close the old one', async () => {
      const liveUpdates = create()
      const onReconnect = vi.fn()
      liveUpdates.onReconnect(onReconnect)
      latestSocket().open()
      const oldSocket = latestSocket()

      liveUpdates.reconnect()

      expect(oldSocket.close).toHaveBeenCalledOnce()
      expect(FakeWebSocket.instances).toHaveLength(2)
      latestSocket().open()
      expect(onReconnect).toHaveBeenCalledOnce()
      // the close event of the old socket comes later and starts no third one
      oldSocket.drop()
      await vi.advanceTimersByTimeAsync(30000)
      expect(FakeWebSocket.instances).toHaveLength(2)
    })

    it('should not count reconnect() as a dropped connection for the backoff', async () => {
      const liveUpdates = create()
      // two failed attempts, the third wait would be 4 seconds
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(1000)
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(2000)

      liveUpdates.reconnect()
      const attempts = FakeWebSocket.instances.length
      latestSocket().drop()
      await vi.advanceTimersByTimeAsync(1000)

      expect(FakeWebSocket.instances).toHaveLength(attempts + 1)
    })
  })
})
