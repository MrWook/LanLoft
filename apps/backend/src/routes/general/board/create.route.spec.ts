import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import createBoardPostRoute from './create.route'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { missingReferenceError } from '~/tests/utils/missingReferenceError'

const post = (payload: object) =>
  injectAs(createBoardPostRoute, {
    method: 'POST',
    url: '/tournaments',
    payload,
  })

describe('POST /general/board', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need the boardCreate permission and publish the board topic', async () => {
    expect(await routeConfigsOf(createBoardPostRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'boardCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.BOARD],
        },
      },
    ])
  })

  it('should create a post for the caller', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-21T12:00:00.000Z'))
    const createMock = vi
      .spyOn(BoardPostsRepository.prototype, 'create')
      .mockResolvedValue(8)

    const response = await post({
      kind: 'lost',
      title: ' Headset ',
      body: ' Black, left cup broken ',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 8 })
    expect(createMock).toHaveBeenCalledWith(ATTENDEE.userId, {
      kind: 'lost',
      title: 'Headset',
      body: 'Black, left cup broken',
      createdAt: new Date('2026-11-21T12:00:00.000Z'),
    })
  })

  it('should answer userNotFound when the author is deleted mid-request', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'create').mockRejectedValue(
      missingReferenceError('boardPosts', 'boardPosts_userId_users_id_fkey'),
    )

    const response = await post({ kind: 'lost', title: 'Headset', body: '' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
  })

  it('should store an empty body as none', async () => {
    const createMock = vi
      .spyOn(BoardPostsRepository.prototype, 'create')
      .mockResolvedValue(8)

    await post({ kind: 'offer', title: 'Spare mouse', body: '  ' })

    expect(createMock).toHaveBeenCalledWith(
      ATTENDEE.userId,
      expect.objectContaining({ body: null }),
    )
  })

  it.each([
    [
      'a title over 80 characters',
      { kind: 'lost', title: 'x'.repeat(81), body: '' },
    ],
    ['a blank title', { kind: 'lost', title: '   ', body: '' }],
    ['an unknown kind', { kind: 'sell', title: 'x', body: '' }],
    [
      'a body over 1000 characters',
      { kind: 'lost', title: 'x', body: 'y'.repeat(1001) },
    ],
  ])('should reject %s', async (_name, payload) => {
    const createMock = vi.spyOn(BoardPostsRepository.prototype, 'create')

    const response = await post(payload)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
