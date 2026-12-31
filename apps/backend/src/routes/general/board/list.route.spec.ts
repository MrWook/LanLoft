import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import BoardPostsRepository, {
  type BoardPostListRow,
} from '../../../db/repository/BoardPosts'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listBoardRoute from './list.route'

const row = (overrides: Partial<BoardPostListRow> = {}): BoardPostListRow => ({
  id: 3,
  kind: BoardPostKind.LEND,
  title: 'Network cable',
  body: 'Ten meters',
  resolvedAt: null,
  createdAt: new Date('2026-11-21T10:00:00.000Z'),
  lentAt: null,
  authorId: 5,
  authorUsername: 'user1',
  authorNickname: null,
  borrowerId: null,
  borrowerUsername: null,
  borrowerNickname: null,
  ...overrides,
})

describe('GET /general/board', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need the boardList permission', async () => {
    const routes = await routeConfigsOf(listBoardRoute)

    expect(routes.length).toBeGreaterThan(0)
    // fastify also registers a HEAD route for a GET route
    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ name: 'boardList', isPermissionNeeded: true })
    }
  })

  it('should list the posts with the nickname or the username', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-21T12:00:00.000Z'))
    const findMock = vi
      .spyOn(BoardPostsRepository.prototype, 'findVisible')
      .mockResolvedValue([
        row(),
        row({
          id: 4,
          authorNickname: 'Nick',
          borrowerId: 9,
          borrowerUsername: 'bob',
          borrowerNickname: null,
          lentAt: new Date('2026-11-21T11:00:00.000Z'),
          resolvedAt: new Date('2026-11-21T09:00:00.000Z'),
        }),
      ])

    const response = await injectAs(listBoardRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledWith(new Date('2026-11-21T12:00:00.000Z'))
    expect(response.json()).toEqual({
      posts: [
        {
          id: 3,
          kind: 'lend',
          title: 'Network cable',
          body: 'Ten meters',
          resolvedAt: null,
          createdAt: '2026-11-21T10:00:00.000Z',
          author: { id: 5, displayName: 'user1' },
          borrower: null,
          lentAt: null,
        },
        {
          id: 4,
          kind: 'lend',
          title: 'Network cable',
          body: 'Ten meters',
          resolvedAt: '2026-11-21T09:00:00.000Z',
          createdAt: '2026-11-21T10:00:00.000Z',
          author: { id: 5, displayName: 'Nick' },
          borrower: { id: 9, displayName: 'bob' },
          lentAt: '2026-11-21T11:00:00.000Z',
        },
      ],
    })
  })

  it('should not show a loan date for a post whose borrower was deleted', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findVisible').mockResolvedValue([
      row({ lentAt: new Date('2026-11-21T11:00:00.000Z') }),
    ])

    const response = await injectAs(listBoardRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.json().posts[0]).toMatchObject({
      borrower: null,
      lentAt: null,
    })
  })

  it('should list nothing on an empty board', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findVisible').mockResolvedValue(
      [],
    )

    const response = await injectAs(listBoardRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.json()).toEqual({ posts: [] })
  })
})
