import { afterEach, describe, expect, it, vi } from 'vitest'
import BoardPostsRepository, {
  type BoardLoanRow,
} from '../../../db/repository/BoardPosts'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import openLoansRoute from './openLoans.route'

const row = (overrides: Partial<BoardLoanRow> = {}): BoardLoanRow => ({
  id: 3,
  title: 'Network cable',
  lentAt: new Date('2026-11-21T10:00:00.000Z'),
  ownerUsername: 'owner',
  ownerNickname: null,
  borrowerUsername: 'borrower',
  borrowerNickname: null,
  ...overrides,
})

const list = async () => {
  const app = await setupFastify()
  app.register(openLoansRoute, { prefix: '/parties' })
  return await app.inject({ method: 'GET', url: '/parties/open-loans' })
}

describe('GET /admin/parties/open-loans', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('needs the permission to archive', async () => {
    const routes = await routeConfigsOf(openLoansRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({
        isPermissionNeeded: true,
        name: 'partiesArchive',
      })
    }
  })

  it('lists the lent things with the nicknames, or the usernames without one', async () => {
    vi.spyOn(BoardPostsRepository.prototype, 'findLent').mockResolvedValue([
      row(),
      row({
        id: 4,
        title: 'Headset',
        lentAt: null,
        ownerNickname: 'Anna',
        borrowerNickname: 'Ben',
      }),
    ])

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      loans: [
        {
          id: 3,
          title: 'Network cable',
          owner: 'owner',
          borrower: 'borrower',
          lentAt: '2026-11-21T10:00:00.000Z',
        },
        {
          id: 4,
          title: 'Headset',
          owner: 'Anna',
          borrower: 'Ben',
          lentAt: null,
        },
      ],
    })
  })
})
