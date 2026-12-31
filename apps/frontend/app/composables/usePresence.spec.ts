// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import type { ChatPresencePayload } from '@repo/shared/src/api/general/chat/chat.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  publishChatEvent,
  publishLiveUpdatesReconnect,
} from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import usePresence from './usePresence'

vi.mock('~/composables/utils/useApiCall')

let scope: EffectScope
let payload: ChatPresencePayload

const setup = async () => {
  const presence = scope.run(() => usePresence())
  if (!presence) {
    throw new Error('The scope is stopped')
  }
  await vi.waitFor(() => {
    expect(useApiCall).toHaveBeenCalled()
  })
  await nextTick()
  return presence
}

describe('usePresence', () => {
  beforeEach(() => {
    scope = effectScope()
    payload = {
      presences: [
        { userId: 2, state: 'away', doNotDisturb: false },
        { userId: 3, state: 'online', doNotDisturb: true },
      ],
    }
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockImplementation(() => Promise.resolve(payload))
    grantPermissions('chatList')
    useUser().user.value.mustChangePassword = false
  })

  afterEach(() => {
    scope.stop()
  })

  it('knows the presence the route reported', async () => {
    const { presenceOf } = await setup()

    expect(presenceOf(2)).toEqual({
      userId: 2,
      state: 'away',
      doNotDisturb: false,
    })
    expect(useApiCall).toHaveBeenCalledWith('/general/chat/presence', {})
  })

  it('takes a user the route left out as offline', async () => {
    const { presenceOf } = await setup()

    expect(presenceOf(9)).toEqual({
      userId: 9,
      state: 'offline',
      doNotDisturb: false,
    })
  })

  it('knows nothing before the list arrived', () => {
    const presence = scope.run(() => usePresence())

    expect(presence?.presenceOf(2)).toBeUndefined()
  })

  it('asks the route once for every user of it', async () => {
    await setup()
    scope.run(() => usePresence())
    await nextTick()

    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it('follows a presence.changed event', async () => {
    const { presenceOf } = await setup()

    publishChatEvent({
      kind: 'presence.changed',
      userId: 2,
      state: 'playing',
      doNotDisturb: true,
    })

    expect(presenceOf(2)).toEqual({
      userId: 2,
      state: 'playing',
      doNotDisturb: true,
    })
  })

  it('takes a user who went offline as offline', async () => {
    const { presenceOf } = await setup()

    publishChatEvent({
      kind: 'presence.changed',
      userId: 3,
      state: 'offline',
      doNotDisturb: false,
    })

    expect(presenceOf(3)?.state).toBe('offline')
  })

  it('counts every user who is not offline as online', async () => {
    const { onlineIds } = await setup()

    expect(onlineIds.value).toEqual(new Set([2, 3]))
  })

  it('asks again once the socket is back', async () => {
    const { presenceOf } = await setup()
    payload = {
      presences: [{ userId: 2, state: 'offline', doNotDisturb: false }],
    }

    publishLiveUpdatesReconnect()
    await vi.waitFor(() => {
      expect(presenceOf(3)?.state).toBe('offline')
    })

    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('does not ask without the right to list the chat', () => {
    grantPermissions()

    const presence = scope.run(() => usePresence())

    expect(useApiCall).not.toHaveBeenCalled()
    expect(presence?.presenceOf(2)).toBeUndefined()
  })

  it('does not ask while the password has to be changed', async () => {
    useUser().user.value.mustChangePassword = true

    const presence = scope.run(() => usePresence())
    await nextTick()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(presence?.presenceOf(2)).toBeUndefined()
  })

  it('asks once the password is changed', async () => {
    useUser().user.value.mustChangePassword = true
    scope.run(() => usePresence())
    await nextTick()

    useUser().user.value.mustChangePassword = false

    await vi.waitFor(() => {
      expect(useApiCall).toHaveBeenCalledOnce()
    })
  })

  describe('with a load on its way', () => {
    const deferAnswer = () => {
      const answer: { resolve: (value: ChatPresencePayload | null) => void } = {
        resolve: () => undefined,
      }
      vi.mocked(useApiCall).mockImplementationOnce(
        () =>
          new Promise<ChatPresencePayload | null>((resolve) => {
            answer.resolve = resolve
          }),
      )
      return answer
    }

    it('keeps an event that arrived while the list loaded', async () => {
      const { presenceOf } = await setup()
      const answer = deferAnswer()
      publishLiveUpdatesReconnect()

      publishChatEvent({
        kind: 'presence.changed',
        userId: 3,
        state: 'offline',
        doNotDisturb: false,
      })
      answer.resolve(payload)
      await vi.waitFor(() => {
        expect(useApiCall).toHaveBeenCalledTimes(2)
      })
      await nextTick()

      expect(presenceOf(3)?.state).toBe('offline')
      expect(presenceOf(2)?.state).toBe('away')
    })

    it('drops an answer that a newer load overtook', async () => {
      const { presenceOf } = await setup()
      const older = deferAnswer()
      publishLiveUpdatesReconnect()
      const newer = deferAnswer()
      publishLiveUpdatesReconnect()

      newer.resolve({
        presences: [{ userId: 4, state: 'online', doNotDisturb: false }],
      })
      await vi.waitFor(() => {
        expect(presenceOf(4)?.state).toBe('online')
      })
      older.resolve(payload)
      await nextTick()
      await nextTick()

      expect(presenceOf(2)?.state).toBe('offline')
      expect(presenceOf(4)?.state).toBe('online')
    })

    it('drops an answer that lands after the right to the list was lost', async () => {
      const { presenceOf } = await setup()
      const answer = deferAnswer()
      publishLiveUpdatesReconnect()

      grantPermissions()
      await nextTick()
      grantPermissions('chatList')
      // the regained right starts a load of its own, which stays on its way
      deferAnswer()
      await nextTick()
      answer.resolve(payload)
      await nextTick()
      await nextTick()

      expect(presenceOf(2)).toBeUndefined()
    })
  })
})
