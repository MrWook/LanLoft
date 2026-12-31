import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import SeatingRepository from '../../../db/repository/Seating'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import * as findHelpDeskRecipients from './helper/findHelpDeskRecipients'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const send = (body: object = { category: 'network', text: 'need a cable' }) =>
  injectAs(createRoute, {
    method: 'POST',
    url: '/tournaments',
    body,
  })

describe('POST /general/help-desk', () => {
  let createMock: MockInstance<HelpDeskTicketsRepository['create']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    createMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'create')
      .mockResolvedValue(9)
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'countUnclosedByUser',
    ).mockResolvedValue(0)
    vi.spyOn(SeatingRepository.prototype, 'findSeatLabelOf').mockResolvedValue(
      'A3',
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 5, username: 'user1', nickname: 'Nick' }),
    )
    vi.spyOn(findHelpDeskRecipients, 'default').mockResolvedValue([7])
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need helpDeskCreate, publish HELP_DESK and limit to 5 in 15 minutes', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'helpDeskCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
          rateLimit: expect.objectContaining({
            max: 5,
            timeWindow: '15 minutes',
          }) as unknown,
        },
      },
    ])
  })

  it('stores the trimmed text with the seat of the asker', async () => {
    const response = await send({
      category: 'network',
      text: '  need a cable ',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      userId: 5,
      category: 'network',
      text: 'need a cable',
      seatLabel: 'A3',
      createdAt: expect.any(Date) as Date,
    })
  })

  it('notifies the duty with the seat', async () => {
    await send()

    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_REQUEST,
      { displayName: 'Nick', seat: 'A3', text: 'need a cable' },
      5,
    )
  })

  it('creates the ticket without a notification when nobody is on duty', async () => {
    vi.spyOn(findHelpDeskRecipients, 'default').mockResolvedValue([])

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledOnce()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('sends the text without a seat', async () => {
    vi.spyOn(SeatingRepository.prototype, 'findSeatLabelOf').mockResolvedValue(
      null,
    )

    await send()

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ seatLabel: null }),
    )
    expect(notifyMock).toHaveBeenCalledWith(
      [7],
      NotificationKey.HELP_DESK_REQUEST_NO_SEAT,
      expect.objectContaining({ displayName: 'Nick', text: 'need a cable' }),
      5,
    )
  })

  it('refuses a fourth open ticket', async () => {
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'countUnclosedByUser',
    ).mockResolvedValue(3)

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskTooManyOpen)
    expect(createMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('refuses a blank text', async () => {
    const response = await send({ category: 'network', text: '   ' })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('limits one user to 5 tickets in 15 minutes', async () => {
    const app = await setupFastify()
    await registerRateLimit(app)
    app.addHook('onRequest', async (req) => {
      req.user = {
        userId: 5,
        username: 'user1',
        permissionGroupId: 2,
        isSuper: false,
        exp: new Date(),
      }
    })
    app.register(createRoute, { prefix: '/help-desk' })
    const ask = async () =>
      await app.inject({
        method: 'POST',
        url: '/help-desk',
        body: { category: 'other', text: 'help' },
      })

    for (let i = 0; i < 5; i++) {
      expect((await ask()).statusCode).toBe(200)
    }
    const sixth = await ask()
    expect(sixth.statusCode).toBe(429)
    expect(sixth.json<ErrorBody>().code).toBe(ErrorCodes.tooManyRequests)
  })
})
