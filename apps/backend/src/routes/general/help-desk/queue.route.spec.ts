import { describe, expect, it, vi } from 'vitest'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { ticketRow } from '../../../../tests/helpDesk/fixtures'
import queueRoute from './queue.route'
import type { ListHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'

describe('GET /general/help-desk', () => {
  it('should need helpDeskQueue', async () => {
    const routes = await routeConfigsOf(queueRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({
        name: 'helpDeskQueue',
        isPermissionNeeded: true,
      })
    }
  })

  it('returns the unclosed tickets as entries and return the image url', async () => {
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'findUnclosed',
    ).mockResolvedValue([
      ticketRow({ id: 1, imageFileId: 31 }),
      ticketRow({
        id: 2,
        claimedByUserId: 6,
        claimerUsername: 'orga',
        claimerNickname: 'Orga',
      }),
    ])

    const response = await injectAs(
      queueRoute,
      {
        method: 'GET',
        url: '/help-desk',
      },
      ATTENDEE,
      '/help-desk',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<ListHelpDeskPayloadSchema>().tickets).toHaveLength(2)
    expect(response.json<ListHelpDeskPayloadSchema>().tickets[0]).toMatchObject(
      {
        id: 1,
        status: 'open',
        seat: 'A3',
        imageUrl: '/api/general/help-desk/1/image',
        asker: { id: 5, displayName: 'user1' },
        claimer: null,
      },
    )
    expect(response.json<ListHelpDeskPayloadSchema>().tickets[1]).toMatchObject(
      {
        status: 'claimed',
        imageUrl: null,
        claimer: { id: 6, displayName: 'Orga' },
      },
    )
  })
})
