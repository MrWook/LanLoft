import { describe, expect, it, vi } from 'vitest'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, boardPost } from '../../../../tests/board/fixtures'
import borrowRequestRoute from './borrowRequest.route'

const request = (user: typeof ATTENDEE | null = OTHER_ATTENDEE) =>
  injectAs(
    borrowRequestRoute,
    { method: 'POST', url: '/tournaments/3/borrow-request' },
    user,
  )

describe('POST /general/board/:id/borrow-request', () => {
  it('should need the boardBorrowRequest permission and publish nothing itself', async () => {
    expect(await routeConfigsOf(borrowRequestRoute)).toEqual([
      {
        method: 'POST',
        config: { name: 'boardBorrowRequest', isPermissionNeeded: true },
      },
    ])
  })

  it('should notify the owner with the title and the name of the asker', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 6, username: 'user2', nickname: 'Two' }),
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue()

    const response = await request()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [ATTENDEE.userId],
      NotificationKey.BOARD_BORROW_REQUEST,
      { title: 'Network cable', displayName: 'Two' },
      OTHER_ATTENDEE.userId,
    )
  })

  it('should use the username of an asker without a nickname', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 6, username: 'user2', nickname: null }),
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue()

    await request()

    expect(notifyMock).toHaveBeenCalledWith(
      [ATTENDEE.userId],
      NotificationKey.BOARD_BORROW_REQUEST,
      { title: 'Network cable', displayName: 'user2' },
      OTHER_ATTENDEE.userId,
    )
  })

  it.each([
    ['a post that is not a lend post', { kind: BoardPostKind.OFFER }],
    ['a lent post', { borrowerUserId: 9 }],
    ['a resolved post', { resolvedAt: new Date('2026-11-21T09:00:00.000Z') }],
  ])('should refuse %s', async (_name, overrides) => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(overrides),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await request()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe(ErrorCodes.boardLendInvalid)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should refuse the owner asking for their own thing', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await request(ATTENDEE)

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe(ErrorCodes.boardLendInvalid)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await request()

    expect(response.statusCode).toBe(404)
  })
})
