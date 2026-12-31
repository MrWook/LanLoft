import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import PermissionsRepository from '../../../db/repository/Permissions'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, boardPost } from '../../../../tests/board/fixtures'
import removeBoardPostRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const del = (
  user: typeof ATTENDEE | null = ATTENDEE,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    removeBoardPostRoute,
    { method: 'DELETE', url: '/tournaments/3' },
    user,
    undefined,
    prepare,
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

  it("audits a moderator's change to someone else's post as staff", async () => {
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
    vi.spyOn(BoardPostsRepository.prototype, 'remove').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await del(OTHER_ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toMatchObject({ targetId: 3, scope: 'staff' })
  })

  it("adds no detail to the owner's own change", async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(BoardPostsRepository.prototype, 'remove').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await del(ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toBeUndefined()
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
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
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

  it('should refuse a post whose thing is lent out', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ borrowerUserId: 9, lentAt: new Date() }),
    )
    const removeMock = vi.spyOn(BoardPostsRepository.prototype, 'remove')

    const response = await del()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should refuse a post that was lent out after the read', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(boardPost())
      .mockResolvedValueOnce(
        boardPost({ borrowerUserId: 9, lentAt: new Date() }),
      )
    vi.spyOn(BoardPostsRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await del()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
  })

  it('should answer 404 for a post removed after the read', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(boardPost())
      .mockResolvedValueOnce(null)
    vi.spyOn(BoardPostsRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await del()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 404 for an unknown post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await del()

    expect(response.statusCode).toBe(404)
  })
})
