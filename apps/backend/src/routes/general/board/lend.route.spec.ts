import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, boardPost } from '../../../../tests/board/fixtures'
import lendBoardPostRoute from './lend.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { missingReferenceError } from '~/tests/utils/missingReferenceError'

const lend = (
  borrowerUserId: number | null,
  user: typeof ATTENDEE | null = ATTENDEE,
) =>
  injectAs(
    lendBoardPostRoute,
    {
      method: 'PUT',
      url: '/tournaments/3/lend',
      payload: { borrowerUserId },
    },
    user,
  )

describe('PUT /general/board/:id/lend', () => {
  it('should need the boardLend permission and publish the board topic', async () => {
    expect(await routeConfigsOf(lendBoardPostRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'boardLend',
          isPermissionNeeded: true,
          checkedPermissions: ['boardModerate'],
          liveUpdateTopics: [LiveUpdateTopic.BOARD],
        },
      },
    ])
  })

  it('should let the owner set the borrower', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 9 }),
    )
    const setMock = vi
      .spyOn(BoardPostsRepository.prototype, 'lend')
      .mockResolvedValue(true)

    const response = await lend(9)

    expect(response.statusCode).toBe(200)
    expect(setMock).toHaveBeenCalledWith(3, 9, expect.any(Date))
  })

  it('should only let the owner set the borrower', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const permissionMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue(null)
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    // the borrower is the caller, who tries to take someone else's cable
    const response = await lend(OTHER_ATTENDEE.userId, OTHER_ATTENDEE)

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(permissionMock).toHaveBeenCalledWith(2, 'boardModerate')
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should let boardModerate set the borrower', async () => {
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 9 }),
    )
    const setMock = vi
      .spyOn(BoardPostsRepository.prototype, 'lend')
      .mockResolvedValue(true)

    const response = await lend(9, OTHER_ATTENDEE)

    expect(response.statusCode).toBe(200)
    expect(setMock).toHaveBeenCalledWith(3, 9, expect.any(Date))
  })

  it('should clear the borrower on return', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ borrowerUserId: 9, lentAt: new Date() }),
    )
    const returnMock = vi
      .spyOn(BoardPostsRepository.prototype, 'markReturned')
      .mockResolvedValue(true)

    const response = await lend(null)

    expect(response.statusCode).toBe(200)
    expect(returnMock).toHaveBeenCalledWith(3)
  })

  it('should refuse a return when nothing is lent out', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(BoardPostsRepository.prototype, 'markReturned').mockResolvedValue(
      false,
    )

    const response = await lend(null)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardNotLent)
  })

  it('should answer 404 for a return of a post removed after the read', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(
        boardPost({ borrowerUserId: 9, lentAt: new Date() }),
      )
      .mockResolvedValueOnce(null)
    vi.spyOn(BoardPostsRepository.prototype, 'markReturned').mockResolvedValue(
      false,
    )

    const response = await lend(null)

    expect(response.statusCode).toBe(404)
  })

  it('should reject a borrower on a non-lend post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ kind: BoardPostKind.OFFER }),
    )
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    const response = await lend(9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLendInvalid)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should reject the owner as borrower', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    const response = await lend(ATTENDEE.userId)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLendInvalid)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should reject a resolved post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ resolvedAt: new Date('2026-11-21T09:00:00.000Z') }),
    )
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    const response = await lend(9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLendInvalid)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should reject a borrower that is not active', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 9, status: UserStatus.BLOCKED }),
    )
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    const response = await lend(9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should reject a borrower that does not exist', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    const response = await lend(99)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should refuse a new borrower while the thing is lent out', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost({ borrowerUserId: 9, lentAt: new Date() }),
    )
    const setMock = vi.spyOn(BoardPostsRepository.prototype, 'lend')

    const response = await lend(OTHER_ATTENDEE.userId)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should refuse the lend when another lend won the race', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(boardPost())
      .mockResolvedValueOnce(
        boardPost({ borrowerUserId: 12, lentAt: new Date() }),
      )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 9 }),
    )
    vi.spyOn(BoardPostsRepository.prototype, 'lend').mockResolvedValue(false)

    const response = await lend(9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLoanActive)
  })

  it('should refuse the lend when an edit resolved the post in between', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValueOnce(boardPost())
      .mockResolvedValueOnce(boardPost({ resolvedAt: new Date() }))
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 9 }),
    )
    vi.spyOn(BoardPostsRepository.prototype, 'lend').mockResolvedValue(false)

    const response = await lend(9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLendInvalid)
  })

  it('should answer userNotFound when the borrower is deleted after the check', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 9 }),
    )
    vi.spyOn(BoardPostsRepository.prototype, 'lend').mockRejectedValue(
      missingReferenceError(
        'boardPosts',
        'boardPosts_borrowerUserId_users_id_fkey',
      ),
    )

    const response = await lend(9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
  })

  it('should answer 404 for an unknown post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await lend(9)

    expect(response.statusCode).toBe(404)
  })
})
