import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import PermissionsRepository from '../../../db/repository/Permissions'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, boardPost } from '../../../../tests/board/fixtures'
import removeBoardPostRoute from './remove.route'

const del = (user: typeof ATTENDEE | null = ATTENDEE) =>
  injectAs(
    removeBoardPostRoute,
    { method: 'DELETE', url: '/tournaments/3' },
    user,
  )

describe('DELETE /general/board/:id', () => {
  it('should need the boardDelete permission and publish the board topic', async () => {
    expect(await routeConfigsOf(removeBoardPostRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'boardDelete',
          isPermissionNeeded: true,
          checkedPermissions: ['boardModerate'],
          liveUpdateTopics: [LiveUpdateTopic.BOARD],
        },
      },
    ])
  })

  it('should remove the own post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const removeMock = vi
      .spyOn(BoardPostsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await del()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it("should refuse another user's post", async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const removeMock = vi.spyOn(BoardPostsRepository.prototype, 'remove')

    const response = await del(OTHER_ATTENDEE)

    expect(response.statusCode).toBe(403)
    expect(response.json().code).toBe(ErrorCodes.accessDenied)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should let boardModerate remove any post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 1,
      routeName: 'boardModerate',
      permissionGroupId: 2,
    })
    const removeMock = vi
      .spyOn(BoardPostsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await del(OTHER_ATTENDEE)

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await del()

    expect(response.statusCode).toBe(404)
  })
})
