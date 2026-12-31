import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import {
  sessionCookies,
  setupPartiesApp,
} from '../../../../tests/parties/partiesApp'
import { emptyRecap } from '../../../../tests/db/repositories/PartiesTest'
import buildRecap from '../../../services/parties/buildRecap'
import liveRoute from './live.route'
import type { PartyRecapLivePayload } from '@repo/shared/src/api/general/parties/partyRecapLive.schema'

vi.mock('../../../services/parties/buildRecap', () => ({ default: vi.fn() }))

// The builder always adds the money.
const recap = () => ({
  ...emptyRecap(),
  topGames: [{ name: 'Counter-Strike 2', players: 12 }],
  money: {
    itemTotals: [],
    revenue: [],
    discounts: [],
    totalGiven: 0,
    balance: { topUps: 500, payouts: 0, spent: 0, outstanding: 500, debt: 0 },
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
    expect(invalid.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
      'money',
    )
    expect(attendee.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
      'money',
    )
    expect(admin.json<PartyRecapLivePayload>().recap.money).toEqual(
      recap().money,
    )
  })
  // The orders report refuses a user who must change the password, so the recap does too.
  it('leaves money out for an admin who must change the password', async () => {
    vi.mocked(buildRecap).mockResolvedValue(recap())
    const app = await setupPartiesApp(liveRoute)
    const cookies = sessionCookies(app, 'admin')
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 1,
      isSuper: false,
      mustChangePassword: true,
      passwordChangedAt: null,
    })

    const response = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies,
    })

    expect(response.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
      'money',
    )
  })

  it('returns the clicks to sponsorsAdminList', async () => {
    vi.mocked(buildRecap).mockResolvedValue({
      ...recap(),
      sponsorClicks: [{ name: 'Acme', clicks: 12 }],
    })
    const app = await setupPartiesApp(liveRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'admin', 'sponsorsAdminList'),
    })

    expect(response.json<PartyRecapLivePayload>().recap.sponsorClicks).toEqual([
      { name: 'Acme', clicks: 12 },
    ])
  })

  it('drops the clicks for an attendee and a guest', async () => {
    vi.mocked(buildRecap).mockResolvedValue({
      ...recap(),
      sponsorClicks: [{ name: 'Acme', clicks: 12 }],
    })
    const app = await setupPartiesApp(liveRoute)

    const guest = await app.inject({ method: 'GET', url: '/parties/live' })
    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'attendee', 'sponsorsAdminList'),
    })

    for (const response of [guest, attendee]) {
      expect(response.statusCode).toBe(200)
      expect(response.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
        'sponsorClicks',
      )
    }
  })

  const ratings = {
    food: { average: 4.5, count: 2 },
    network: { average: null, count: 0 },
    organisation: { average: 3, count: 1 },
    overall: { average: 5, count: 1 },
  }

  it('returns the ratings to a feedbackList holder', async () => {
    vi.mocked(buildRecap).mockResolvedValue({ ...recap(), ratings })
    const app = await setupPartiesApp(liveRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'admin', 'feedbackList'),
    })

    expect(response.json<PartyRecapLivePayload>().recap.ratings).toEqual(
      ratings,
    )
  })

  it('drops the ratings for a guest', async () => {
    vi.mocked(buildRecap).mockResolvedValue({ ...recap(), ratings })
    const app = await setupPartiesApp(liveRoute)

    const response = await app.inject({ method: 'GET', url: '/parties/live' })

    expect(response.statusCode).toBe(200)
    expect(response.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
      'ratings',
    )
  })

  it('drops the ratings for an attendee', async () => {
    vi.mocked(buildRecap).mockResolvedValue({ ...recap(), ratings })
    const app = await setupPartiesApp(liveRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'attendee', 'feedbackList'),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
      'ratings',
    )
  })

  it('returns the top downloads to downloadsEdit', async () => {
    vi.mocked(buildRecap).mockResolvedValue({
      ...recap(),
      downloads: [{ name: 'Patch', fetchCount: 7 }],
    })
    const app = await setupPartiesApp(liveRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'admin', 'downloadsEdit'),
    })

    expect(response.json<PartyRecapLivePayload>().recap.downloads).toEqual([
      { name: 'Patch', fetchCount: 7 },
    ])
  })

  it('drops the top downloads for an attendee and a guest', async () => {
    vi.mocked(buildRecap).mockResolvedValue({
      ...recap(),
      downloads: [{ name: 'Patch', fetchCount: 7 }],
    })
    const app = await setupPartiesApp(liveRoute)

    const guest = await app.inject({ method: 'GET', url: '/parties/live' })
    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/live',
      cookies: sessionCookies(app, 'attendee', 'downloadsEdit'),
    })

    for (const response of [guest, attendee]) {
      expect(response.statusCode).toBe(200)
      expect(response.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
        'downloads',
      )
    }
  })
})
