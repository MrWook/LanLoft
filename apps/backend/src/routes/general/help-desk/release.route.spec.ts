import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import Notifier from '../../../services/notifications/Notifier'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import { ticketRow } from '../../../../tests/helpDesk/fixtures'
import releaseRoute from './release.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const ORGA = { ...ATTENDEE, userId: 6, username: 'orga' }

const send = () =>
  injectAs(
    releaseRoute,
    { method: 'POST', url: '/help-desk/9/release' },
    ORGA,
    '/help-desk',
  )

describe('POST /general/help-desk/:id/release', () => {
  let findByIdMock: MockInstance<HelpDeskTicketsRepository['findById']>
  let releaseMock: MockInstance<HelpDeskTicketsRepository['release']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    findByIdMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'findById')
      .mockResolvedValue(ticketRow({ claimedByUserId: 6 }))
    releaseMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'release')
      .mockResolvedValue(true)
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need helpDeskClaim and publish HELP_DESK', async () => {
    expect(await routeConfigsOf(releaseRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'helpDeskClaim',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
        },
      },
    ])
  })

  it('hands the own claim back without a notification', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(releaseMock).toHaveBeenCalledExactlyOnceWith(9, 6, expect.any(Date))
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it("hands back somebody else's claim and notifies them", async () => {
    findByIdMock.mockResolvedValue(ticketRow({ claimedByUserId: 7 }))
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 6, username: 'orga', nickname: 'Orga Olli' }),
    )

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(releaseMock).toHaveBeenCalledExactlyOnceWith(9, 7, expect.any(Date))
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_HANDED_BACK,
      { displayName: 'Orga Olli' },
      6,
    )
  })

  it('refuses a ticket nobody holds', async () => {
    findByIdMock.mockResolvedValue(ticketRow())

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskNotClaimed)
    expect(releaseMock).not.toHaveBeenCalled()
  })

  it('refuses a closed ticket', async () => {
    findByIdMock.mockResolvedValue(
      ticketRow({ claimedByUserId: 6, closedAt: new Date() }),
    )

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskTicketClosed,
    )
    expect(releaseMock).not.toHaveBeenCalled()
  })

  it('reports a ticket closed in between as closed', async () => {
    findByIdMock
      .mockResolvedValueOnce(ticketRow({ claimedByUserId: 6 }))
      .mockResolvedValueOnce(
        ticketRow({ claimedByUserId: 6, closedAt: new Date() }),
      )
    releaseMock.mockResolvedValue(false)

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskTicketClosed,
    )
  })

  it('reports a claim lost in between as not claimed', async () => {
    findByIdMock
      .mockResolvedValueOnce(ticketRow({ claimedByUserId: 6 }))
      .mockResolvedValueOnce(ticketRow({ claimedByUserId: null }))
    releaseMock.mockResolvedValue(false)

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskNotClaimed)
  })

  it('404 for a missing ticket', async () => {
    findByIdMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(404)
    expect(releaseMock).not.toHaveBeenCalled()
  })
})
