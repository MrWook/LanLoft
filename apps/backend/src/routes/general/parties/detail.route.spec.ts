import { describe, expect, it, vi } from 'vitest'
import PartiesRepository from '../../../db/repository/Parties'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import {
  sessionCookies,
  setupPartiesApp,
} from '../../../../tests/parties/partiesApp'
import { emptyRecap } from '../../../../tests/db/repositories/PartiesTest'
import detailRoute from './detail.route'
import type { PartyDetailPayload } from '@repo/shared/src/api/general/parties/partyDetail.schema'

const party = () => ({
  id: 3,
  name: 'LanLoft 2026',
  start: new Date('2026-11-20T00:00:00.000Z'),
  end: new Date('2026-11-22T00:00:00.000Z'),
  createdAt: new Date('2026-11-23T10:00:00.000Z'),
  recap: emptyRecap(),
})

describe('GET /general/parties/:id', () => {
  it('is public', async () => {
    // Fastify adds a HEAD next to every GET
    const routes = await routeConfigsOf(detailRoute)
    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'partyDetail', isPermissionNeeded: false },
      },
    ])
  })

  it('detail of an unknown id is 404', async () => {
    const findByIdMock = vi
      .spyOn(PartiesRepository.prototype, 'findById')
      .mockResolvedValue(null)
    const app = await setupPartiesApp(detailRoute)

    const response = await app.inject({ method: 'GET', url: '/parties/99' })

    expect(response.statusCode).toBe(404)
    expect(findByIdMock).toHaveBeenCalledWith(99)
  })

  it('leaves money out for guests', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(party())
    const app = await setupPartiesApp(detailRoute)

    const guest = await app.inject({ method: 'GET', url: '/parties/3' })
    const invalid = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: { authorization: 'not-a-token' },
    })
    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'attendee'),
    })

    for (const response of [guest, invalid, attendee]) {
      expect(response.statusCode).toBe(200)
      expect(response.json<PartyDetailPayload>().recap).not.toHaveProperty(
        'money',
      )
    }
    expect(guest.json()).toMatchObject({
      id: 3,
      name: 'LanLoft 2026',
      start: '2026-11-20T00:00:00.000Z',
      end: '2026-11-22T00:00:00.000Z',
      createdAt: '2026-11-23T10:00:00.000Z',
    })
  })

  it('shows the money to whoever may see the orders report', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(party())
    const app = await setupPartiesApp(detailRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'admin'),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<PartyDetailPayload>().recap.money).toEqual(
      emptyRecap().money,
    )
  })

  it('sends a stored recap without sponsors and one with them', async () => {
    const findById = vi.spyOn(PartiesRepository.prototype, 'findById')
    const app = await setupPartiesApp(detailRoute)

    findById.mockResolvedValueOnce(party())
    const without = await app.inject({ method: 'GET', url: '/parties/3' })
    findById.mockResolvedValueOnce({
      ...party(),
      recap: {
        ...emptyRecap(),
        sponsors: [{ name: 'Acme', link: 'https://acme.example' }],
      },
    })
    const withSponsors = await app.inject({ method: 'GET', url: '/parties/3' })

    expect(without.statusCode).toBe(200)
    expect(without.json<PartyDetailPayload>().recap).not.toHaveProperty(
      'sponsors',
    )
    expect(withSponsors.json<PartyDetailPayload>().recap.sponsors).toEqual([
      { name: 'Acme', link: 'https://acme.example' },
    ])
  })

  const recapWithClicks = () => ({
    ...party(),
    recap: {
      ...emptyRecap(),
      sponsorClicks: [{ name: 'Acme', clicks: 12 }],
    },
  })

  it('returns the clicks to sponsorsAdminList', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithClicks(),
    )
    const app = await setupPartiesApp(detailRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'admin', 'sponsorsAdminList'),
    })

    expect(response.json<PartyDetailPayload>().recap.sponsorClicks).toEqual([
      { name: 'Acme', clicks: 12 },
    ])
  })

  it('drops the clicks for an attendee', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithClicks(),
    )
    const app = await setupPartiesApp(detailRoute)

    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'attendee', 'sponsorsAdminList'),
    })
    // an admin without that permission is no sponsors admin either
    const moneyAdmin = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'admin'),
    })

    expect(attendee.statusCode).toBe(200)
    expect(attendee.json<PartyDetailPayload>().recap).not.toHaveProperty(
      'sponsorClicks',
    )
    expect(moneyAdmin.json<PartyDetailPayload>().recap).not.toHaveProperty(
      'sponsorClicks',
    )
  })

  it('drops the clicks for a guest', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithClicks(),
    )
    const app = await setupPartiesApp(detailRoute)

    const guest = await app.inject({ method: 'GET', url: '/parties/3' })

    expect(guest.statusCode).toBe(200)
    expect(guest.json<PartyDetailPayload>().recap).not.toHaveProperty(
      'sponsorClicks',
    )
  })

  const recapWithRatings = () => ({
    ...party(),
    recap: {
      ...emptyRecap(),
      ratings: {
        food: { average: 4.5, count: 2 },
        network: { average: null, count: 0 },
        organisation: { average: 3, count: 1 },
        overall: { average: 5, count: 1 },
      },
    },
  })

  it('returns the ratings to a feedbackList holder', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithRatings(),
    )
    const app = await setupPartiesApp(detailRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'admin', 'feedbackList'),
    })

    expect(response.json<PartyDetailPayload>().recap.ratings).toEqual(
      recapWithRatings().recap.ratings,
    )
  })

  it('drops the ratings for a guest', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithRatings(),
    )
    const app = await setupPartiesApp(detailRoute)

    const guest = await app.inject({ method: 'GET', url: '/parties/3' })

    expect(guest.statusCode).toBe(200)
    expect(guest.json<PartyDetailPayload>().recap).not.toHaveProperty('ratings')
  })

  it('drops the ratings for an attendee', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithRatings(),
    )
    const app = await setupPartiesApp(detailRoute)

    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'attendee', 'feedbackList'),
    })

    expect(attendee.statusCode).toBe(200)
    expect(attendee.json<PartyDetailPayload>().recap).not.toHaveProperty(
      'ratings',
    )
  })

  const recapWithDownloads = () => ({
    ...party(),
    recap: {
      ...emptyRecap(),
      downloads: [{ name: 'Patch', fetchCount: 7 }],
    },
  })

  it('returns the top downloads to downloadsEdit', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithDownloads(),
    )
    const app = await setupPartiesApp(detailRoute)

    const response = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'admin', 'downloadsEdit'),
    })

    expect(response.json<PartyDetailPayload>().recap.downloads).toEqual([
      { name: 'Patch', fetchCount: 7 },
    ])
  })

  it('drops the top downloads for an attendee and a guest', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findById').mockResolvedValue(
      recapWithDownloads(),
    )
    const app = await setupPartiesApp(detailRoute)

    const guest = await app.inject({ method: 'GET', url: '/parties/3' })
    const attendee = await app.inject({
      method: 'GET',
      url: '/parties/3',
      cookies: sessionCookies(app, 'attendee', 'downloadsEdit'),
    })

    for (const response of [guest, attendee]) {
      expect(response.statusCode).toBe(200)
      expect(response.json<PartyDetailPayload>().recap).not.toHaveProperty(
        'downloads',
      )
    }
  })
})
