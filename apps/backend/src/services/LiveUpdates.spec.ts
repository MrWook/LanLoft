import EventEmitter from 'events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WebSocket } from '@fastify/websocket'
import type { PresenceState } from '@repo/shared/src/api/general/chat/chat.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { RequestUser } from '../fastify/plugins/authenticate/findRequestUser'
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
    close: vi.fn(function (this: EventEmitter) {
      this.emit('close')
    }),
    terminate: vi.fn(function (this: EventEmitter) {
      this.emit('close')
    }),
  })
  return client
}

const asSocket = (client: ReturnType<typeof createClient>) =>
  client as unknown as WebSocket

const addClient = (service: LiveUpdatesService) => {
  const client = createClient()
  service.addClient(client as unknown as WebSocket, null)
  return client
}

const attendee: RequestUser = {
  userId: 1,
  permissionGroupId: 10,
  isSuper: false,
}

const addUserClient = async (
  service: LiveUpdatesService,
  user: RequestUser,
  verify: () => Promise<RequestUser | null> = async () => user,
) => {
  const client = createClient()
  service.addClient(client as unknown as WebSocket, { user, verify })
  // lets the permissions of the group load
  await vi.advanceTimersByTimeAsync(0)
  return client
}

const holdsChatList = async () => ['chatList']
const presenceGrace = 30_000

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

  describe('with users', () => {
    const createService = (
      loadHeldPermissions: (
        id: number,
      ) => Promise<readonly string[]> = holdsChatList,
      loadPlayingUserIds: () => Promise<readonly number[]> = async () => [],
    ) =>
      new LiveUpdatesService(
        delay,
        30_000,
        loadHeldPermissions,
        presenceGrace,
        loadPlayingUserIds,
      )

    const event = {
      kind: 'conversation.changed',
      conversationId: 5,
    } as const

    it('should send a chat event only to the sockets of the given users', async () => {
      const service = createService()
      const first = await addUserClient(service, attendee)
      const firstSecondTab = await addUserClient(service, attendee)
      const other = await addUserClient(service, { ...attendee, userId: 2 })
      const guest = addClient(service)
      first.send.mockClear()
      firstSecondTab.send.mockClear()
      other.send.mockClear()

      service.sendToUsers([1], event)

      const expected = [{ type: 'chat', event }]
      expect(sentTopics(first)).toEqual(expected)
      expect(sentTopics(firstSecondTab)).toEqual(expected)
      expect(other.send).not.toHaveBeenCalled()
      expect(guest.send).not.toHaveBeenCalled()
    })

    it('should send a room event to holders of chatList and to super users, not to guests', async () => {
      const service = createService(async (id) =>
        id === 10 ? ['chatList'] : [],
      )
      const holder = await addUserClient(service, attendee)
      const superUser = await addUserClient(service, {
        userId: 2,
        permissionGroupId: 11,
        isSuper: true,
      })
      const without = await addUserClient(service, {
        userId: 3,
        permissionGroupId: 12,
        isSuper: false,
      })
      const guest = addClient(service)
      ;[holder, superUser, without].forEach((client) => {
        client.send.mockClear()
      })

      service.sendToHolders('chatList', event)

      expect(holder.send).toHaveBeenCalledOnce()
      expect(superUser.send).toHaveBeenCalledOnce()
      expect(without.send).not.toHaveBeenCalled()
      expect(guest.send).not.toHaveBeenCalled()
    })

    it('sends a holders event only within the intersection', async () => {
      // the loader answers the intersection of the group and the admin, as the plugin computes it
      const loadHeld = vi
        .fn<
          (
            id: number,
            viewAs?: { permissionGroupId: number },
          ) => Promise<readonly string[]>
        >()
        .mockImplementation(async (_id, viewAs) => (viewAs ? [] : ['chatList']))
      const service = createService(loadHeld)
      // a super user viewing as a group: isSuper is false in the session while the view lasts
      const viewing = await addUserClient(service, {
        userId: 4,
        permissionGroupId: 1,
        isSuper: false,
        viewAs: { permissionGroupId: 7, name: 'crew', isViewerSuper: true },
      })
      const plain = await addUserClient(service, attendee)
      viewing.send.mockClear()
      plain.send.mockClear()

      service.sendToHolders('chatList', event)

      expect(loadHeld).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ permissionGroupId: 7 }),
      )
      expect(viewing.send).not.toHaveBeenCalled()
      expect(plain.send).toHaveBeenCalledOnce()
    })

    it('should stop sending room events after the group loses chatList', async () => {
      const loadHeld = vi
        .fn<(id: number) => Promise<readonly string[]>>()
        .mockResolvedValueOnce(['chatList'])
        .mockResolvedValue([])
      const service = createService(loadHeld)
      const client = await addUserClient(service, attendee)
      client.send.mockClear()

      service.sendToHolders('chatList', event)
      expect(client.send).toHaveBeenCalledOnce()
      client.send.mockClear()

      service.publish([LiveUpdateTopic.PERMISSIONS])
      await vi.advanceTimersByTimeAsync(delay)
      client.send.mockClear()
      service.sendToHolders('chatList', event)

      expect(client.send).not.toHaveBeenCalled()
    })

    const presenceEvent = (
      userId: number,
      state: PresenceState,
      doNotDisturb = false,
    ) => ({
      type: 'chat',
      event: { kind: 'presence.changed', userId, state, doNotDisturb },
    })

    const addWatcher = async (service: LiveUpdatesService) => {
      const watcher = await addUserClient(service, { ...attendee, userId: 2 })
      watcher.send.mockClear()
      return watcher
    }

    describe('do not disturb', () => {
      const HOUR_MS = 3_600_000
      // The heartbeat would drop the mock sockets during the long waits of these tests
      const NO_HEARTBEAT_MS = 24 * 24 * HOUR_MS

      const createQuietService = () =>
        new LiveUpdatesService(
          delay,
          NO_HEARTBEAT_MS,
          holdsChatList,
          presenceGrace,
        )

      it('should publish do not disturb, also while the state stays', async () => {
        const service = createQuietService()
        const watcher = await addWatcher(service)
        await addUserClient(service, attendee)
        watcher.send.mockClear()

        service.setDoNotDisturb(1, new Date(Date.now() + HOUR_MS))

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online', true)])
        expect(service.presences()).toContainEqual({
          userId: 1,
          state: 'online',
          doNotDisturb: true,
        })

        watcher.send.mockClear()
        service.setDoNotDisturb(1, null)

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online')])
      })

      it('should end every do not disturb for the party wipe', async () => {
        const service = createQuietService()
        const watcher = await addWatcher(service)
        await addUserClient(service, attendee)
        service.setDoNotDisturb(1, new Date(Date.now() + HOUR_MS))
        watcher.send.mockClear()

        service.clearDoNotDisturb()

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online')])
        expect(service.isDoNotDisturb(1)).toBe(false)
      })

      it('should say nothing when a change leaves the flag as it was', async () => {
        const service = createQuietService()
        const watcher = await addWatcher(service)
        await addUserClient(service, attendee)
        service.setDoNotDisturb(1, new Date(Date.now() + HOUR_MS))
        watcher.send.mockClear()

        service.setDoNotDisturb(1, new Date(Date.now() + 2 * HOUR_MS))

        expect(watcher.send).not.toHaveBeenCalled()
      })

      it('should publish the end of do not disturb', async () => {
        const service = createQuietService()
        const watcher = await addWatcher(service)
        await addUserClient(service, attendee)
        service.setDoNotDisturb(1, new Date(Date.now() + HOUR_MS))
        watcher.send.mockClear()

        vi.advanceTimersByTime(HOUR_MS - 1)
        expect(watcher.send).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online')])
        expect(service.presences()).toContainEqual({
          userId: 1,
          state: 'online',
          doNotDisturb: false,
        })
      })

      it('should move the end timer when the end changes', async () => {
        const service = createQuietService()
        const watcher = await addWatcher(service)
        await addUserClient(service, attendee)
        service.setDoNotDisturb(1, new Date(Date.now() + HOUR_MS))
        service.setDoNotDisturb(1, new Date(Date.now() + 3 * HOUR_MS))
        watcher.send.mockClear()

        vi.advanceTimersByTime(HOUR_MS)
        expect(watcher.send).not.toHaveBeenCalled()
        vi.advanceTimersByTime(2 * HOUR_MS)

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online')])
      })

      it('should arm a far end in steps of at most a day', async () => {
        const service = createQuietService()
        const watcher = await addWatcher(service)
        await addUserClient(service, attendee)
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
        service.setDoNotDisturb(1, new Date(Date.now() + 40 * 24 * HOUR_MS))
        watcher.send.mockClear()

        expect(setTimeoutSpy).toHaveBeenLastCalledWith(
          expect.any(Function),
          24 * HOUR_MS,
        )
        vi.advanceTimersByTime(24 * HOUR_MS)
        expect(setTimeoutSpy).toHaveBeenLastCalledWith(
          expect.any(Function),
          24 * HOUR_MS,
        )
        expect(watcher.send).not.toHaveBeenCalled()
        vi.advanceTimersByTime(39 * 24 * HOUR_MS)

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online')])
      })

      it('should leave no timer behind once it is switched off', async () => {
        const service = createQuietService()
        await addUserClient(service, attendee)
        const before = vi.getTimerCount()
        service.setDoNotDisturb(1, new Date(Date.now() + HOUR_MS))
        service.setDoNotDisturb(1, null)

        expect(vi.getTimerCount()).toBe(before)
      })

      it('should load the users who set it before the start', async () => {
        const until = new Date(Date.now() + HOUR_MS)
        const service = new LiveUpdatesService(
          delay,
          NO_HEARTBEAT_MS,
          holdsChatList,
          presenceGrace,
          async () => [],
          async () => [{ userId: 1, until }],
        )
        const watcher = await addUserClient(service, {
          ...attendee,
          userId: 2,
        })
        await addUserClient(service, attendee)
        watcher.send.mockClear()

        await service.loadDoNotDisturb()

        expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online', true)])
        vi.advanceTimersByTime(HOUR_MS)
        expect(sentTopics(watcher)).toEqual([
          presenceEvent(1, 'online', true),
          presenceEvent(1, 'online'),
        ])
      })

      it('should keep a change made while the load runs', async () => {
        const until = new Date(Date.now() + HOUR_MS)
        const load = Promise.withResolvers<{ userId: number; until: Date }[]>()
        const service = new LiveUpdatesService(
          delay,
          NO_HEARTBEAT_MS,
          holdsChatList,
          presenceGrace,
          async () => [],
          () => load.promise,
        )
        await addUserClient(service, attendee)

        const loading = service.loadDoNotDisturb()
        service.setDoNotDisturb(1, null)
        load.resolve([
          { userId: 1, until },
          { userId: 2, until },
        ])
        await loading

        expect(service.isDoNotDisturb(1)).toBe(false)
        expect(service.isDoNotDisturb(2)).toBe(true)
      })

      it('should load nothing when the wipe cleared every do not disturb while it ran', async () => {
        const until = new Date(Date.now() + HOUR_MS)
        const load = Promise.withResolvers<{ userId: number; until: Date }[]>()
        const service = new LiveUpdatesService(
          delay,
          NO_HEARTBEAT_MS,
          holdsChatList,
          presenceGrace,
          async () => [],
          () => load.promise,
        )

        const loading = service.loadDoNotDisturb()
        service.clearDoNotDisturb()
        load.resolve([{ userId: 1, until }])
        await loading

        expect(service.isDoNotDisturb(1)).toBe(false)
      })
    })

    it('should announce a user online with their first socket and keep them while a tab is left', async () => {
      const service = createService()
      const watcher = await addWatcher(service)

      const first = await addUserClient(service, attendee)
      await addUserClient(service, attendee)
      expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'online')])
      expect(service.hasOpenSocket(1)).toBe(true)

      first.emit('close')
      expect(service.hasOpenSocket(1)).toBe(true)
      expect(watcher.send).toHaveBeenCalledOnce()
    })

    it('starts a new socket as active', async () => {
      const service = createService()
      const idle = await addUserClient(service, attendee)
      service.setSocketActivity(asSocket(idle), 'idle')
      expect(service.presenceOf(1)).toBe('away')

      await addUserClient(service, attendee)

      expect(service.presenceOf(1)).toBe('online')
    })

    it('is online with one active socket among idle ones', async () => {
      const service = createService()
      const first = await addUserClient(service, attendee)
      const second = await addUserClient(service, attendee)
      await addUserClient(service, attendee)

      service.setSocketActivity(asSocket(first), 'idle')
      service.setSocketActivity(asSocket(second), 'idle')

      expect(service.presenceOf(1)).toBe('online')
    })

    it('is away with all sockets idle', async () => {
      const service = createService()
      const watcher = await addWatcher(service)
      const first = await addUserClient(service, attendee)
      const second = await addUserClient(service, attendee)
      watcher.send.mockClear()

      service.setSocketActivity(asSocket(first), 'idle')
      service.setSocketActivity(asSocket(second), 'idle')

      expect(service.presenceOf(1)).toBe('away')
      expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'away')])
      service.setSocketActivity(asSocket(second), 'active')
      expect(service.presenceOf(1)).toBe('online')
    })

    it('publishes only a change', async () => {
      const service = createService()
      const watcher = await addWatcher(service)
      const first = await addUserClient(service, attendee)
      const second = await addUserClient(service, attendee)
      watcher.send.mockClear()

      service.setSocketActivity(asSocket(first), 'idle')
      service.setSocketActivity(asSocket(first), 'idle')
      service.setSocketActivity(asSocket(first), 'active')
      service.refreshPresence(1)
      expect(watcher.send).not.toHaveBeenCalled()

      service.setSocketActivity(asSocket(first), 'idle')
      service.setSocketActivity(asSocket(second), 'idle')
      service.setSocketActivity(asSocket(second), 'idle')
      expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'away')])
    })

    it('keeps the activity a socket sent before it was added', async () => {
      const service = createService()
      const client = createClient()

      service.setSocketActivity(asSocket(client), 'idle')
      service.addClient(asSocket(client), {
        user: attendee,
        verify: async () => attendee,
      })
      await vi.advanceTimersByTimeAsync(0)

      expect(service.presenceOf(1)).toBe('away')
    })

    it('is offline after the grace', async () => {
      const service = createService()
      const watcher = await addWatcher(service)
      const client = await addUserClient(service, attendee)
      service.setSocketActivity(asSocket(client), 'idle')
      watcher.send.mockClear()

      client.emit('close')
      expect(service.hasOpenSocket(1)).toBe(false)
      // A reload within the grace doesn't flicker the dot
      expect(service.presenceOf(1)).toBe('away')
      expect(service.presences()).toEqual([
        { userId: 1, state: 'away', doNotDisturb: false },
        { userId: 2, state: 'online', doNotDisturb: false },
      ])
      vi.advanceTimersByTime(presenceGrace - 1)
      expect(watcher.send).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)

      expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'offline')])
      expect(service.presenceOf(1)).toBe('offline')
      expect(service.presences()).toEqual([
        { userId: 2, state: 'online', doNotDisturb: false },
      ])
    })

    it('should not announce offline when a second tab reconnects within the grace', async () => {
      const service = createService()
      const watcher = await addWatcher(service)
      const client = await addUserClient(service, attendee)
      watcher.send.mockClear()

      client.emit('close')
      vi.advanceTimersByTime(presenceGrace / 2)
      await addUserClient(service, attendee)
      vi.advanceTimersByTime(presenceGrace * 2)

      expect(watcher.send).not.toHaveBeenCalled()
      expect(service.presenceOf(1)).toBe('online')
    })

    it('turns playing after the grace while ETI shows a game', async () => {
      const service = createService(holdsChatList, async () => [1])
      const watcher = await addWatcher(service)
      const client = await addUserClient(service, attendee)
      await service.reloadPlaying()
      watcher.send.mockClear()

      client.emit('close')
      vi.advanceTimersByTime(presenceGrace)

      expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'playing')])
      expect(service.presences()).toContainEqual({
        userId: 1,
        state: 'playing',
        doNotDisturb: false,
      })
    })

    it('shows online over playing with an active tab', async () => {
      const service = createService(holdsChatList, async () => [1])
      const watcher = await addWatcher(service)
      const client = await addUserClient(service, attendee)
      watcher.send.mockClear()

      await service.reloadPlaying()
      expect(service.presenceOf(1)).toBe('online')
      expect(watcher.send).not.toHaveBeenCalled()

      service.setSocketActivity(asSocket(client), 'idle')
      expect(service.presenceOf(1)).toBe('playing')
      expect(sentTopics(watcher)).toEqual([presenceEvent(1, 'playing')])
    })

    it('announces a player without a socket once the game starts and ends', async () => {
      let playing: readonly number[] = [3]
      const service = createService(holdsChatList, async () => playing)
      const watcher = await addWatcher(service)

      service.publish([LiveUpdateTopic.PLAYING])
      await vi.advanceTimersByTimeAsync(0)
      expect(sentTopics(watcher)).toEqual([presenceEvent(3, 'playing')])
      watcher.send.mockClear()

      playing = []
      service.publish([LiveUpdateTopic.USERS])
      await vi.advanceTimersByTimeAsync(0)

      expect(sentTopics(watcher)).toEqual([presenceEvent(3, 'offline')])
      expect(service.presenceOf(3)).toBe('offline')
    })

    it('keeps the players when their load fails', async () => {
      const load = vi.fn<() => Promise<readonly number[]>>()
      load.mockResolvedValueOnce([3]).mockRejectedValueOnce(new Error('db'))
      const service = createService(holdsChatList, load)

      await service.reloadPlaying()
      await service.reloadPlaying()

      expect(service.presenceOf(3)).toBe('playing')
    })

    it.each([0, 1, 2, 3, 4, 5])(
      'loads again for a reload asked for %i ticks after the load ended',
      async (ticks) => {
        const load = vi.fn<() => Promise<readonly number[]>>()
        load.mockResolvedValue([])
        const service = createService(holdsChatList, load)

        const first = service.reloadPlaying()
        for (let tick = 0; tick < ticks; tick += 1) {
          await Promise.resolve()
        }
        const second = service.reloadPlaying()
        await Promise.all([first, second])
        await vi.advanceTimersByTimeAsync(0)

        // the second call asked after the first read, so one more read follows it
        expect(load.mock.calls.length).toBeGreaterThanOrEqual(2)
      },
    )

    // Blocks hide messages, not the presence, which is public like the seat
    it('sends the presence to a blocked user', async () => {
      const service = createService()
      const blocker = await addWatcher(service)
      const sendToUsers = vi.spyOn(service, 'sendToUsers')
      const sendToHolders = vi.spyOn(service, 'sendToHolders')

      await addUserClient(service, attendee)

      expect(sendToHolders).toHaveBeenCalledExactlyOnceWith('chatList', {
        kind: 'presence.changed',
        userId: 1,
        state: 'online',
        doNotDisturb: false,
      })
      expect(sendToUsers).not.toHaveBeenCalled()
      expect(sentTopics(blocker)).toEqual([presenceEvent(1, 'online')])
    })

    it('should close the sockets of a user on closeUser', async () => {
      const service = createService()
      const client = await addUserClient(service, attendee)
      const other = await addUserClient(service, { ...attendee, userId: 2 })

      service.closeUser(1)

      expect(client.close).toHaveBeenCalledWith(4001)
      expect(other.close).not.toHaveBeenCalled()
    })

    it('should close every socket with a user session on closeAllUsers', async () => {
      const service = createService()
      const client = await addUserClient(service, attendee)
      const other = await addUserClient(service, { ...attendee, userId: 2 })
      const guest = addClient(service)

      service.closeAllUsers()

      expect(client.close).toHaveBeenCalledWith(4001)
      expect(other.close).toHaveBeenCalledWith(4001)
      expect(guest.close).not.toHaveBeenCalled()
    })

    it('should send what is pending before closeAllUsers closes the sockets', async () => {
      const service = createService()
      const client = await addUserClient(service, attendee)
      service.publish([LiveUpdateTopic.SERVER_RESTART])

      service.closeAllUsers()

      expect(sentTopics(client)).toContainEqual({
        type: 'topics',
        topics: [LiveUpdateTopic.SERVER_RESTART],
      })
      expect(client.close).toHaveBeenCalledWith(4001)
      expect(client.send.mock.invocationCallOrder[0]).toBeLessThan(
        client.close.mock.invocationCallOrder[0],
      )
    })

    it('should close a socket on the heartbeat once verify gives null', async () => {
      const service = createService()
      const verify = vi
        .fn<() => Promise<RequestUser | null>>()
        .mockResolvedValueOnce(attendee)
        .mockResolvedValue(null)
      const client = await addUserClient(service, attendee, verify)
      client.ping.mockImplementation(() => client.emit('pong'))

      await vi.advanceTimersByTimeAsync(30_000)
      expect(client.close).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(30_000)

      expect(client.close).toHaveBeenCalledWith(4001)
    })

    it('should not fail when a socket closes while verify is pending', async () => {
      const service = createService()
      let resolveVerify: (user: RequestUser | null) => void = () => undefined
      const client = await addUserClient(
        service,
        attendee,
        () =>
          new Promise((resolve) => {
            resolveVerify = resolve
          }),
      )
      client.ping.mockImplementation(() => client.emit('pong'))

      await vi.advanceTimersByTimeAsync(30_000)
      client.emit('close')
      resolveVerify(null)
      await vi.advanceTimersByTimeAsync(0)

      expect(client.close).not.toHaveBeenCalled()
    })

    it('should keep the old rights when a plain heartbeat lookup fails', async () => {
      const service = createService()
      const verify = vi
        .fn<() => Promise<RequestUser | null>>()
        .mockRejectedValue(new Error('db down'))
      const client = await addUserClient(service, attendee, verify)
      client.ping.mockImplementation(() => client.emit('pong'))

      await vi.advanceTimersByTimeAsync(30_000)
      client.send.mockClear()
      service.sendToHolders('chatList', event)

      expect(client.close).not.toHaveBeenCalled()
      expect(client.send).toHaveBeenCalledOnce()
    })

    it('should drop the rights when verify fails during a forced reload and restore them on the heartbeat', async () => {
      const service = createService()
      const verify = vi
        .fn<() => Promise<RequestUser | null>>()
        .mockRejectedValueOnce(new Error('db down'))
        .mockResolvedValue(attendee)
      const client = await addUserClient(service, attendee, verify)
      client.ping.mockImplementation(() => client.emit('pong'))

      service.publish([LiveUpdateTopic.USERS])
      await vi.advanceTimersByTimeAsync(delay)
      client.send.mockClear()
      service.sendToHolders('chatList', event)
      expect(client.send).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(30_000)
      service.sendToHolders('chatList', event)
      expect(client.send).toHaveBeenCalledOnce()
    })

    it('should drop the rights when the permissions fail to load and retry on the heartbeat', async () => {
      const loadHeld = vi
        .fn<(id: number) => Promise<readonly string[]>>()
        .mockResolvedValueOnce(['chatList'])
        .mockRejectedValueOnce(new Error('db down'))
        .mockResolvedValue(['chatList'])
      const service = createService(loadHeld)
      const client = await addUserClient(service, attendee)
      client.ping.mockImplementation(() => client.emit('pong'))

      service.publish([LiveUpdateTopic.PERMISSIONS])
      await vi.advanceTimersByTimeAsync(delay)
      client.send.mockClear()
      service.sendToHolders('chatList', event)
      expect(client.send).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(30_000)
      service.sendToHolders('chatList', event)
      expect(client.send).toHaveBeenCalledOnce()
    })

    it('should retry a failed first load on the heartbeat', async () => {
      const loadHeld = vi
        .fn<(id: number) => Promise<readonly string[]>>()
        .mockRejectedValueOnce(new Error('db down'))
        .mockResolvedValue(['chatList'])
      const service = createService(loadHeld)
      const client = await addUserClient(service, attendee)
      client.ping.mockImplementation(() => client.emit('pong'))
      service.sendToHolders('chatList', event)
      expect(client.send).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(30_000)
      service.sendToHolders('chatList', event)

      expect(client.send).toHaveBeenCalledOnce()
    })

    it('should hold the chat events of a socket until its permissions loaded and then send them in order', async () => {
      let resolveLoad: (held: readonly string[]) => void = () => undefined
      const service = createService(
        () =>
          new Promise((resolve) => {
            resolveLoad = resolve
          }),
      )
      const client = createClient()
      service.addClient(client as unknown as WebSocket, {
        user: attendee,
        verify: async () => attendee,
      })
      const direct = {
        kind: 'conversation.changed',
        conversationId: 6,
      } as const

      service.sendToHolders('chatList', event)
      service.sendToUsers([1], direct)
      expect(client.send).not.toHaveBeenCalled()

      resolveLoad(['chatList'])
      await vi.advanceTimersByTimeAsync(0)

      const chatEvents = sentTopics(client).filter(
        (message) =>
          typeof message === 'object' &&
          message !== null &&
          'event' in message &&
          typeof message.event === 'object' &&
          message.event !== null &&
          'kind' in message.event &&
          message.event.kind === 'conversation.changed',
      )
      expect(chatEvents).toEqual([
        { type: 'chat', event },
        { type: 'chat', event: direct },
      ])
    })

    it('should drop the held room events once the loaded permissions lack chatList', async () => {
      let resolveLoad: (held: readonly string[]) => void = () => undefined
      const service = createService(
        () =>
          new Promise((resolve) => {
            resolveLoad = resolve
          }),
      )
      const client = createClient()
      service.addClient(client as unknown as WebSocket, {
        user: attendee,
        verify: async () => attendee,
      })
      const direct = {
        kind: 'conversation.changed',
        conversationId: 6,
      } as const

      service.sendToHolders('chatList', event)
      service.sendToUsers([1], direct)
      resolveLoad([])
      await vi.advanceTimersByTimeAsync(0)

      expect(sentTopics(client)).toEqual([{ type: 'chat', event: direct }])
    })

    it('should drop the held room events when the first load fails', async () => {
      const service = createService(() => Promise.reject(new Error('down')))
      const client = createClient()
      service.addClient(client as unknown as WebSocket, {
        user: attendee,
        verify: async () => attendee,
      })
      const direct = {
        kind: 'conversation.changed',
        conversationId: 6,
      } as const

      service.sendToHolders('chatList', event)
      service.sendToUsers([1], direct)
      await vi.advanceTimersByTimeAsync(0)

      expect(sentTopics(client)).toEqual([{ type: 'chat', event: direct }])
    })

    it('should not fail when a socket closes while its permissions load', async () => {
      let resolveLoad: (held: readonly string[]) => void = () => undefined
      const service = createService(
        () =>
          new Promise((resolve) => {
            resolveLoad = resolve
          }),
      )
      const client = createClient()
      service.addClient(client as unknown as WebSocket, {
        user: attendee,
        verify: async () => attendee,
      })

      client.emit('close')
      resolveLoad(['chatList'])
      await vi.advanceTimersByTimeAsync(0)

      expect(service.hasOpenSocket(1)).toBe(false)
      service.sendToHolders('chatList', event)
      expect(client.send).not.toHaveBeenCalled()
    })

    it('should let the newest permission load win when two finish out of order', async () => {
      const resolvers: ((held: readonly string[]) => void)[] = []
      const service = createService(
        () =>
          new Promise((resolve) => {
            resolvers.push(resolve)
          }),
      )
      const client = createClient()
      service.addClient(client as unknown as WebSocket, {
        user: attendee,
        verify: async () => attendee,
      })

      service.publish([LiveUpdateTopic.PERMISSIONS])
      await vi.advanceTimersByTimeAsync(delay)
      expect(resolvers).toHaveLength(2)
      // the newer load answers first, the older one later with the old rights
      resolvers[1]?.([])
      await vi.advanceTimersByTimeAsync(0)
      resolvers[0]?.(['chatList'])
      await vi.advanceTimersByTimeAsync(0)
      client.send.mockClear()
      service.sendToHolders('chatList', event)

      expect(client.send).not.toHaveBeenCalled()
    })

    it('should let the newest lookup win when two finish out of order', async () => {
      const resolvers: ((user: RequestUser | null) => void)[] = []
      const service = createService()
      const client = await addUserClient(
        service,
        attendee,
        () =>
          new Promise((resolve) => {
            resolvers.push(resolve)
          }),
      )
      client.ping.mockImplementation(() => client.emit('pong'))

      await vi.advanceTimersByTimeAsync(30_000)
      service.publish([LiveUpdateTopic.USERS])
      await vi.advanceTimersByTimeAsync(delay)
      expect(resolvers).toHaveLength(2)
      resolvers[1]?.(attendee)
      await vi.advanceTimersByTimeAsync(0)
      // the older lookup says the user is gone, but it is outdated
      resolvers[0]?.(null)
      await vi.advanceTimersByTimeAsync(0)

      expect(client.close).not.toHaveBeenCalled()
    })

    it('should still reload the permissions when a heartbeat lookup overtakes a forced one', async () => {
      const loadHeld = vi
        .fn<(id: number) => Promise<readonly string[]>>()
        .mockResolvedValueOnce(['chatList'])
        .mockResolvedValue([])
      const resolvers: ((user: RequestUser | null) => void)[] = []
      const service = createService(loadHeld)
      const client = await addUserClient(
        service,
        attendee,
        () =>
          new Promise((resolve) => {
            resolvers.push(resolve)
          }),
      )
      client.ping.mockImplementation(() => client.emit('pong'))

      // the forced lookup starts first, the plain heartbeat lookup second
      service.publish([LiveUpdateTopic.PERMISSIONS])
      await vi.advanceTimersByTimeAsync(delay)
      await vi.advanceTimersByTimeAsync(30_000)
      expect(resolvers).toHaveLength(2)
      resolvers[1]?.(attendee)
      await vi.advanceTimersByTimeAsync(0)
      resolvers[0]?.(attendee)
      await vi.advanceTimersByTimeAsync(0)
      client.send.mockClear()
      service.sendToHolders('chatList', event)

      expect(loadHeld).toHaveBeenCalledTimes(2)
      expect(client.send).not.toHaveBeenCalled()
    })

    it('should still batch the topics for guests and users alike', async () => {
      const service = createService()
      const guest = addClient(service)
      const user = await addUserClient(service, attendee)
      user.send.mockClear()

      service.publish([LiveUpdateTopic.PLAYING])
      service.publish([LiveUpdateTopic.RULES])
      await vi.advanceTimersByTimeAsync(delay)

      const expected = [{ type: 'topics', topics: ['playing', 'rules'] }]
      expect(sentTopics(guest)).toEqual(expected)
      expect(sentTopics(user)).toEqual(expected)
    })
  })
})
