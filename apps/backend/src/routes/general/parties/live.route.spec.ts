import { describe, expect, it, vi } from 'vitest'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import {
  sessionCookies,
  setupPartiesApp,
} from '../../../../tests/parties/partiesApp'
import { emptyRecap } from '../../../../tests/db/repositories/PartiesTest'
import buildRecap from '../../../services/parties/buildRecap'
import liveRoute from './live.route'

vi.mock('../../../services/parties/buildRecap', () => ({ default: vi.fn() }))

// The builder always adds the money
const recap = () => ({
  ...emptyRecap(),
  topGames: [{ name: 'Counter-Strike 2', players: 12 }],
  money: {
    itemTotals: [],
    revenue: [],
    balance: { topUps: 500, payouts: 0, spent: 0, outstanding: 500 },
  },
})

describe('GET /general/parties/live', () => {
  it('is public', async () => {
    // Fastify adds a HEAD next to every GET
    const routes = await routeConfigsOf(liveRoute)
    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'partyRecapLive', isPermissionNeeded: false },
      },
    ])
  })

  it('live returns the current recap without login', async () => {
    vi.mocked(buildRecap).mockResolvedValue(recap())
    const app = await setupPartiesApp(liveRoute)

    const response = await app.inject({ method: 'GET', url: '/parties/live' })

    expect(response.statusCode).toBe(200)
    const { money, ...withoutMoney } = recap()
    expect(money).toBeDefined()
    expect(response.json()).toEqual({ recap: withoutMoney })
  })

  it('leaves money out for guests', async () => {
    vi.mocked(buildRecap).mockResolvedValue(recap())
    const app = await setupPartiesApp(liveRoute)

    const invalid = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: { authorization: 'not-a-token' },
    })
    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'attendee'),
    })
    const admin = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'admin'),
    })

    expect(invalid.statusCode).toBe(200)
    expect(invalid.json().recap).not.toHaveProperty('money')
    expect(attendee.json().recap).not.toHaveProperty('money')
    expect(admin.json().recap.money).toEqual(recap().money)
  })
})
