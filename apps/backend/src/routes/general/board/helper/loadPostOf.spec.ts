import type { FastifyRequest } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import BoardPostsRepository from '../../../../db/repository/BoardPosts'
import PermissionsRepository from '../../../../db/repository/Permissions'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { ATTENDEE } from '../../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, boardPost } from '../../../../../tests/board/fixtures'
import loadPostOf from './loadPostOf'

const load = async (user: typeof ATTENDEE | null) => {
  const fastify = await setupFastify()
  return await loadPostOf(
    fastify,
    { user } as unknown as FastifyRequest,
    3,
    'boardEdit',
  )
}

describe('loadPostOf', () => {
  it('should return the post to its owner without asking for the permission', async () => {
    const findByIdMock = vi
      .spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValue(boardPost())
    const findPermissionMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(load(ATTENDEE)).resolves.toEqual(boardPost())
    expect(findByIdMock).toHaveBeenCalledWith(3)
    expect(findPermissionMock).not.toHaveBeenCalled()
  })

  it('should return the post of someone else to a moderator', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'boardModerate',
      permissionGroupId: 2,
    })

    await expect(load(OTHER_ATTENDEE)).resolves.toEqual(boardPost())
  })

  it('should refuse the post of someone else to a user who may not moderate', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    await expect(load(OTHER_ATTENDEE)).rejects.toMatchObject({
      statusCode: 403,
      code: 'accessDenied',
    })
  })

  it('should answer a post that does not exist with not found', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    await expect(load(ATTENDEE)).rejects.toMatchObject({
      statusCode: 404,
      code: 'notFound',
    })
  })
})
