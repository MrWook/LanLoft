import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import { ticketRow } from '../../../../tests/helpDesk/fixtures'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import claimRoute from './claim.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { missingReferenceError } from '~/tests/utils/missingReferenceError'

const ORGA = { ...ATTENDEE, userId: 6, username: 'orga' }

const send = () =>
  injectAs(
    claimRoute,
    { method: 'POST', url: '/help-desk/9/claim' },
    ORGA,
    '/help-desk',
  )

describe('POST /general/help-desk/:id/claim', () => {
  let findByIdMock: MockInstance<HelpDeskTicketsRepository['findById']>
  let claimMock: MockInstance<HelpDeskTicketsRepository['claim']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    findByIdMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'findById')
      .mockResolvedValue(ticketRow())
    claimMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'claim')
      .mockResolvedValue(true)
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 6, username: 'orga', nickname: 'Two' }),
    )
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need helpDeskClaim and publish HELP_DESK', async () => {
    expect(await routeConfigsOf(claimRoute)).toEqual([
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

  it('claims and tells the asker', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(claimMock).toHaveBeenCalledExactlyOnceWith(9, 6, expect.any(Date))
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5],
      NotificationKey.HELP_DESK_CLAIMED,
      { displayName: 'Two' },
      6,
    )
  })

  it('tells the account holder of a password request what was asked for their account', async () => {
    findByIdMock.mockResolvedValue(
      ticketRow({ category: HelpDeskCategory.PASSWORD }),
    )

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5],
      NotificationKey.HELP_DESK_PASSWORD_CLAIMED,
      { displayName: 'Two' },
      6,
    )
  })

  it('refuses a ticket claimed in between', async () => {
    claimMock.mockResolvedValue(false)

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskTicketTaken)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('answers userNotFound when the claimer was deleted meanwhile', async () => {
    claimMock.mockRejectedValue(
      missingReferenceError(
        'helpDeskTickets',
        'helpDeskTickets_claimedByUserId_users_id_fkey',
      ),
    )

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('refuses a ticket somebody holds already', async () => {
    findByIdMock.mockResolvedValue(ticketRow({ claimedByUserId: 7 }))

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskTicketTaken)
    expect(claimMock).not.toHaveBeenCalled()
  })

  it('refuses a closed ticket', async () => {
    findByIdMock.mockResolvedValue(ticketRow({ closedAt: new Date() }))

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskTicketClosed,
    )
    expect(claimMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('404 for a missing ticket', async () => {
    findByIdMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(404)
    expect(claimMock).not.toHaveBeenCalled()
  })
})
