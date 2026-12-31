import { afterEach, describe, expect, it, vi } from 'vitest'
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
import editBoardPostRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  kind: 'lend',
  title: ' Cable ',
  body: ' ten meters ',
  resolved: false,
}

const put = (
  payload: object = body,
  user = OTHER_ATTENDEE as typeof OTHER_ATTENDEE | null,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    editBoardPostRoute,
    { method: 'PUT', url: '/tournaments/3', payload },
    user,
    undefined,
    prepare,
  )

describe('PUT /general/board/:id', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need the boardEdit permission and publish the board topic', async () => {
    expect(await routeConfigsOf(editBoardPostRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'boardEdit',
          isPermissionNeeded: true,
          checkedPermissions: ['boardModerate'],
          liveUpdateTopics: [LiveUpdateTopic.BOARD],
        },
      },
    ])
  })

  it('should update the own post with trimmed texts', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ userId: OTHER_ATTENDEE.userId }),
    )
    const updateMock = vi
      .spyOn(BoardPostsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put()

    expect(response.statusCode).toBe(200)
    // an open lend post keeps no loan check, and the loan columns are never written by an edit
    expect(updateMock).toHaveBeenCalledWith(
      3,
      { kind: 'lend', title: 'Cable', body: 'ten meters', resolvedAt: null },
      false,
    )
  })

  it("should refuse another user's post", async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const updateMock = vi.spyOn(BoardPostsRepository.prototype, 'update')

    const response = await put()

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should let boardModerate edit any post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const permissionMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 1,
        routeName: 'boardModerate',
        permissionGroupId: 2,
      })
    const updateMock = vi
      .spyOn(BoardPostsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put()

    expect(response.statusCode).toBe(200)
    expect(permissionMock).toHaveBeenCalledWith(2, 'boardModerate')
    expect(updateMock).toHaveBeenCalled()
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
    vi.spyOn(BoardPostsRepository.prototype, 'update').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await put(body, OTHER_ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toMatchObject({ targetId: 3, scope: 'staff' })
  })

  it("adds no detail to the owner's own change", async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(BoardPostsRepository.prototype, 'update').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await put(body, ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toBeUndefined()
  })

  it('should let a super user edit any post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const updateMock = vi
      .spyOn(BoardPostsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put(body, { ...OTHER_ATTENDEE, isSuper: true })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalled()
  })

  it('should answer 404 for an unknown post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await put()

    expect(response.statusCode).toBe(404)
  })

  it('should set resolvedAt on resolve and clear it on unresolve', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-21T12:00:00.000Z'))
    const findMock = vi
      .spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValue(boardPost({ userId: OTHER_ATTENDEE.userId }))
    const updateMock = vi
      .spyOn(BoardPostsRepository.prototype, 'update')
      .mockResolvedValue(true)

    await put({ ...body, resolved: true })
    expect(updateMock).toHaveBeenLastCalledWith(
      3,
      expect.objectContaining({
        resolvedAt: new Date('2026-11-21T12:00:00.000Z'),
      }),
      true,
    )

    findMock.mockResolvedValue(
      boardPost({
        userId: OTHER_ATTENDEE.userId,
        resolvedAt: new Date('2026-11-21T09:00:00.000Z'),
      }),
    )
    await put({ ...body, resolved: true })
    // resolving again keeps the date, so the 24 hours do not restart
    expect(updateMock).toHaveBeenLastCalledWith(
      3,
      expect.objectContaining({
        resolvedAt: new Date('2026-11-21T09:00:00.000Z'),
      }),
      true,
    )

    await put({ ...body, resolved: false })
    expect(updateMock).toHaveBeenLastCalledWith(
      3,
      expect.objectContaining({ resolvedAt: null }),
      false,
    )
  })

  it('should not resolve a lent post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({
        userId: OTHER_ATTENDEE.userId,
        borrowerUserId: 9,
        lentAt: new Date('2026-11-21T09:00:00.000Z'),
      }),
    )
    const updateMock = vi.spyOn(BoardPostsRepository.prototype, 'update')

    const response = await put({ ...body, resolved: true })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should edit a lent post that stays an open lend post without touching the loan', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({
        userId: OTHER_ATTENDEE.userId,
        borrowerUserId: 9,
        lentAt: new Date('2026-11-21T09:00:00.000Z'),
      }),
    )
    const updateMock = vi
      .spyOn(BoardPostsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put()

    expect(response.statusCode).toBe(200)
    const [, fields, requireNoLoan] = updateMock.mock.calls[0]
    expect(fields).not.toHaveProperty('borrowerUserId')
    expect(fields).not.toHaveProperty('lentAt')
    expect(requireNoLoan).toBe(false)
  })

  it('should refuse to change the kind of a lent post until it is returned', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({
        userId: OTHER_ATTENDEE.userId,
        borrowerUserId: 9,
        lentAt: new Date('2026-11-21T09:00:00.000Z'),
      }),
    )
    const updateMock = vi.spyOn(BoardPostsRepository.prototype, 'update')

    const response = await put({ ...body, kind: 'offer', resolved: false })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should guard a kind change by the loan check of the update itself', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ userId: OTHER_ATTENDEE.userId }),
    )
    const updateMock = vi
      .spyOn(BoardPostsRepository.prototype, 'update')
      .mockResolvedValue(true)

    await put({ ...body, kind: 'offer', resolved: false })

    expect(updateMock).toHaveBeenCalledWith(3, expect.anything(), true)
  })

  it('should refuse the edit when a lend raced it between the read and the write', async () => {
    const findMock = vi
      .spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(boardPost({ userId: OTHER_ATTENDEE.userId }))
      .mockResolvedValueOnce(
        boardPost({
          userId: OTHER_ATTENDEE.userId,
          borrowerUserId: 9,
          lentAt: new Date('2026-11-21T09:00:00.000Z'),
        }),
      )
    vi.spyOn(BoardPostsRepository.prototype, 'update').mockResolvedValue(false)

    const response = await put({ ...body, resolved: true })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
    expect(findMock).toHaveBeenCalledTimes(2)
  })

  it('should answer 404 when the post was deleted between the read and the write', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(boardPost({ userId: OTHER_ATTENDEE.userId }))
      .mockResolvedValueOnce(null)
    vi.spyOn(BoardPostsRepository.prototype, 'update').mockResolvedValue(false)

    const response = await put({ ...body, resolved: true })

    expect(response.statusCode).toBe(404)
  })

  it('should reject a title over 80 characters', async () => {
    const updateMock = vi.spyOn(BoardPostsRepository.prototype, 'update')

    const response = await put({ ...body, title: 'x'.repeat(81) })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
