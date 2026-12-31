import { describe, expect, it, vi } from 'vitest'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { ticketRow } from '../../../../tests/helpDesk/fixtures'
import mineRoute from './mine.route'
import type { ListHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'

describe('GET /general/help-desk/mine', () => {
  it('should need the helpDeskMine permission', async () => {
    const routes = await routeConfigsOf(mineRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ name: 'helpDeskMine', isPermissionNeeded: true })
    }
  })

  it('returns the answer', async () => {
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'findByUser',
    ).mockResolvedValue([
      ticketRow({ closedAt: new Date(), answer: 'Restart it.' }),
    ])

    const response = await injectAs(mineRoute, {
      method: 'GET',
      url: '/tournaments/mine',
    })

    expect(response.json<ListHelpDeskPayloadSchema>().tickets[0]?.answer).toBe(
      'Restart it.',
    )
  })

  it('returns the tickets of the requesting user and returns the image url', async () => {
    const findByUser = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'findByUser')
      .mockResolvedValue([
        ticketRow({ id: 2, imageFileId: 31 }),
        ticketRow({ id: 1 }),
      ])

    const response = await injectAs(mineRoute, {
      method: 'GET',
      url: '/tournaments/mine',
    })

    expect(response.statusCode).toBe(200)
    expect(findByUser).toHaveBeenCalledWith(5)
    expect(
      response
        .json<ListHelpDeskPayloadSchema>()
        .tickets.map((ticket: { id: number }) => ticket.id),
    ).toEqual([2, 1])
    expect(response.json<ListHelpDeskPayloadSchema>().tickets[0]).toMatchObject(
      {
        status: 'open',
        seat: 'A3',
        imageUrl: '/api/general/help-desk/2/image',
        asker: { id: 5, displayName: 'user1' },
      },
    )
  })
})
