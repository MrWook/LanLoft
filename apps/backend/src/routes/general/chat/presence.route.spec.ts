import { describe, expect, it, vi } from 'vitest'
import LiveUpdatesService from '../../../services/LiveUpdates'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import { chatLiveUpdates, configsOf } from '../../../../tests/chat/chatRoutes'
import type { Presence } from '@repo/shared/src/api/general/chat/chat.schema'
import presenceRoute from './presence.route'

describe('GET /general/chat/presence', () => {
  it('should need the chatList permission', async () => {
    expect(await configsOf(presenceRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'chatList', isPermissionNeeded: true },
      },
    ])
  })

  it('returns the four states', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const presences = [
      { userId: 5, state: 'online', doNotDisturb: false },
      { userId: 6, state: 'away', doNotDisturb: false },
      { userId: 7, state: 'playing', doNotDisturb: false },
      { userId: 8, state: 'offline', doNotDisturb: false },
    ] satisfies Presence[]
    vi.spyOn(liveUpdates, 'presences').mockReturnValue(presences)

    const response = await injectAs(
      presenceRoute,
      { method: 'GET', url: '/chat/presence' },
      ATTENDEE,
      '/chat',
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual({ presences })
    expect(liveUpdates).toBeInstanceOf(LiveUpdatesService)
  })
})
