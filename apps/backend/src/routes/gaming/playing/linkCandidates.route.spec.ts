import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import linkCandidatesRoute from './linkCandidates.route'

describe('GET /gaming/playing/link-candidates', () => {
  it('should need the playingLinkEdit permission', async () => {
    expect(await routeConfigsOf(linkCandidatesRoute)).toEqual([
      {
        method: 'GET',
        config: { isPermissionNeeded: true, name: 'playingLinkEdit' },
      },
      // fastify also registers a HEAD route for a GET route
      {
        method: 'HEAD',
        config: { isPermissionNeeded: true, name: 'playingLinkEdit' },
      },
    ])
  })

  it('should list the active users by name', async () => {
    const findMock = vi
      .spyOn(UsersRepository.prototype, 'findByStatus')
      .mockResolvedValue([
        storedUser({ id: 1, username: 'zed' }),
        storedUser({ id: 2, username: 'bob', nickname: 'Anna' }),
        storedUser({ id: 3, username: 'carl' }),
      ])

    const response = await injectAs(
      linkCandidatesRoute,
      { method: 'GET', url: '/link-candidates' },
      undefined,
      '',
    )

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledExactlyOnceWith(UserStatus.ACTIVE)
    expect(response.json()).toEqual([
      { id: 2, name: 'Anna' },
      { id: 3, name: 'carl' },
      { id: 1, name: 'zed' },
    ])
  })
})
