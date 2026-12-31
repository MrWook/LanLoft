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
import setupFastify from '../../../../tests/setup/setupFastify'
import borrowRequestRoute from './borrowRequest.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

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
        config: {
          name: 'boardBorrowRequest',
          isPermissionNeeded: true,
        },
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
      .mockResolvedValue(true)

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
      .mockResolvedValue(true)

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
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLendInvalid)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should refuse the owner asking for their own thing', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await request(ATTENDEE)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.boardLendInvalid)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown post', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await request()

    expect(response.statusCode).toBe(404)
  })

  it('should let one asker ask for one post only once in five minutes', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findById').mockResolvedValue(
      boardPost(),
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 6, username: 'user2' }),
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await setupFastify()
    let user = OTHER_ATTENDEE
    app.addHook('onRequest', async (req) => {
      req.user = user
    })
    app.register(borrowRequestRoute, { prefix: '/board' })
    const ask = async (id: number) =>
      await app.inject({ method: 'POST', url: `/board/${id}/borrow-request` })

    expect((await ask(3)).statusCode).toBe(200)
    const again = await ask(3)
    expect(again.statusCode).toBe(429)
    expect(again.json<ErrorBody>().code).toBe(ErrorCodes.tooManyRequests)
    // another post and another asker each have a cooldown of their own
    expect((await ask(4)).statusCode).toBe(200)
    user = { ...OTHER_ATTENDEE, userId: 7 }
    expect((await ask(3)).statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledTimes(3)
  })

  it('should not start the cooldown with a refused request', async () => {
    const findByIdMock = vi
      .spyOn(BoardPostsRepository.prototype, 'findById')
      .mockResolvedValue(boardPost({ kind: BoardPostKind.OFFER }))
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 6, username: 'user2' }),
    )
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    const app = await setupFastify()
    app.addHook('onRequest', async (req) => {
      req.user = OTHER_ATTENDEE
    })
    app.register(borrowRequestRoute, { prefix: '/board' })
    const ask = async () =>
      await app.inject({ method: 'POST', url: '/board/3/borrow-request' })

    expect((await ask()).statusCode).toBe(400)
    findByIdMock.mockResolvedValue(boardPost())
    expect((await ask()).statusCode).toBe(200)
  })
})
