import { describe, expect, it, vi } from 'vitest'
import AttendeesRepository from '../../../db/repository/Attendees'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import { attendeeEntry, configsOf } from '../../../../tests/chat/chatRoutes'
import usersRoute from './users.route'

describe('GET /general/chat/users', () => {
  it('should need the chatList permission', async () => {
    expect(await configsOf(usersRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'chatList', isPermissionNeeded: true },
      },
    ])
  })

  it('lists the attendees without the viewer', async () => {
    vi.spyOn(AttendeesRepository.prototype, 'findAll').mockResolvedValue([
      attendeeEntry(5, 'Me'),
      attendeeEntry(6, 'Bob'),
      attendeeEntry(8, 'Cy'),
    ])

    const response = await injectAs(
      usersRoute,
      { method: 'GET', url: '/chat/users' },
      ATTENDEE,
      '/chat',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual({
      viewer: { id: 5, nickname: 'Me' },
      users: [
        { id: 6, nickname: 'Bob' },
        { id: 8, nickname: 'Cy' },
      ],
    })
  })
})
