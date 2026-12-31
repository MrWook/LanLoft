import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import * as canHandleTickets from './helper/canHandleTickets'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import { ticketRow } from '../../../../tests/helpDesk/fixtures'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import closeRoute from './close.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const ORGA = { ...ATTENDEE, userId: 6, username: 'orga' }

const send = (
  user = ATTENDEE,
  prepare?: Parameters<typeof injectAs>[4],
  payload?: { answer: string },
) =>
  injectAs(
    closeRoute,
    { method: 'POST', url: '/help-desk/9/close', payload },
    user,
    '/help-desk',
    prepare,
  )

describe('POST /general/help-desk/:id/close', () => {
  let findByIdMock: MockInstance<HelpDeskTicketsRepository['findById']>
  let closeMock: MockInstance<HelpDeskTicketsRepository['close']>
  let notifyMock: MockInstance<Notifier['notify']>
  let canHandleMock: MockInstance<typeof canHandleTickets.default>

  beforeEach(() => {
    findByIdMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'findById')
      .mockResolvedValue(ticketRow({ claimedByUserId: 6 }))
    closeMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'close')
      .mockResolvedValue({ claimedByUserId: 6 })
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 5, username: 'user1' }),
    )
    canHandleMock = vi
      .spyOn(canHandleTickets, 'default')
      .mockResolvedValue(false)
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need helpDeskClose and publish HELP_DESK', async () => {
    expect(await routeConfigsOf(closeRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'helpDeskClose',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
        },
      },
    ])
  })

  it('the asker withdraws and the claimer hears of it', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledExactlyOnceWith(9, expect.any(Date), null)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [6],
      NotificationKey.HELP_DESK_WITHDRAWN,
      { displayName: 'user1' },
      5,
    )
  })

  it('the asker withdraws an unclaimed ticket without a notification', async () => {
    findByIdMock.mockResolvedValue(ticketRow())
    closeMock.mockResolvedValue({ claimedByUserId: null })

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledOnce()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('the withdrawal reaches the claimer of the moment of the close', async () => {
    closeMock.mockResolvedValue({ claimedByUserId: 7 })

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_WITHDRAWN,
      { displayName: 'user1' },
      5,
    )
  })

  it('the withdrawal notifies nobody when the claim was released in between', async () => {
    closeMock.mockResolvedValue({ claimedByUserId: null })

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('a handler closes and the asker hears of it', async () => {
    canHandleMock.mockResolvedValue(true)

    const response = await send(ORGA)

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledOnce()
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5],
      NotificationKey.HELP_DESK_CLOSED,
      {},
      6,
    )
  })

  it('stores the answer', async () => {
    canHandleMock.mockResolvedValue(true)

    const response = await send(ORGA, undefined, { answer: 'Restart it.' })

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledExactlyOnceWith(
      9,
      expect.any(Date),
      'Restart it.',
    )
  })

  it('closes without an answer', async () => {
    canHandleMock.mockResolvedValue(true)

    const response = await send(ORGA)

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledExactlyOnceWith(9, expect.any(Date), null)
  })

  it('sends the answer with HELP_DESK_CLOSED_ANSWER', async () => {
    canHandleMock.mockResolvedValue(true)

    await send(ORGA, undefined, { answer: 'Restart it.' })

    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5],
      NotificationKey.HELP_DESK_CLOSED_ANSWER,
      { answer: 'Restart it.' },
      6,
    )
  })

  it('tells the account holder of a closed password request without the answer', async () => {
    canHandleMock.mockResolvedValue(true)
    findByIdMock.mockResolvedValue(
      ticketRow({ category: HelpDeskCategory.PASSWORD, claimedByUserId: 6 }),
    )

    const response = await send(ORGA, undefined, { answer: 'Come by at 3.' })

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5],
      NotificationKey.HELP_DESK_PASSWORD_CLOSED,
      {},
      6,
    )
  })

  it('cuts a long answer in the notification', async () => {
    canHandleMock.mockResolvedValue(true)
    const answer = 'a'.repeat(500)

    await send(ORGA, undefined, { answer })

    expect(closeMock).toHaveBeenCalledExactlyOnceWith(
      9,
      expect.any(Date),
      answer,
    )
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5],
      NotificationKey.HELP_DESK_CLOSED_ANSWER,
      { answer: `${'a'.repeat(199)}…` },
      6,
    )
  })

  it('refuses an answer of whitespace only', async () => {
    const response = await send(ORGA, undefined, { answer: '   ' })

    expect(response.statusCode).toBe(400)
    expect(closeMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('ignores an answer of the asker who withdraws', async () => {
    const response = await send(ATTENDEE, undefined, { answer: 'Mine' })

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledExactlyOnceWith(9, expect.any(Date), null)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [6],
      NotificationKey.HELP_DESK_WITHDRAWN,
      { displayName: 'user1' },
      5,
    )
  })

  it("audits a handler's close as staff, the asker's withdrawal without a scope", async () => {
    canHandleMock.mockResolvedValue(true)
    const handler = captureAudits()
    const asker = captureAudits()

    await send(ORGA, handler.prepare)
    await send(ATTENDEE, asker.prepare)

    expect(handler.audits[0]).toMatchObject({ targetId: 9, scope: 'staff' })
    expect(asker.audits[0]?.scope).toBeUndefined()
  })

  it("refuses to close another user's ticket", async () => {
    const response = await send(ORGA)

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(closeMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('refuses a closed ticket', async () => {
    findByIdMock.mockResolvedValue(ticketRow({ closedAt: new Date() }))

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskTicketClosed,
    )
    expect(closeMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('refuses a ticket closed in between', async () => {
    closeMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskTicketClosed,
    )
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('404 for a missing ticket', async () => {
    findByIdMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(404)
  })
})
