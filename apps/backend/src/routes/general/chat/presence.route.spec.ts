import { describe, expect, it, vi } from 'vitest'
import LiveUpdatesService from '../../../services/LiveUpdates'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import { chatLiveUpdates, configsOf } from '../../../../tests/chat/chatRoutes'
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

  it('lists the online ids', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    vi.spyOn(liveUpdates, 'onlineUserIds').mockReturnValue([5, 8])

    const response = await injectAs(
      presenceRoute,
      { method: 'GET', url: '/chat/presence' },
      ATTENDEE,
      '/chat',
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual({ userIds: [5, 8] })
    expect(liveUpdates).toBeInstanceOf(LiveUpdatesService)
  })
})
