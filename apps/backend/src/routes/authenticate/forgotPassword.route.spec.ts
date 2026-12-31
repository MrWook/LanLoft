import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { FastifyInstance } from 'fastify'
import MenuRepository from '../../db/repository/Menu'
import HelpDeskTicketsRepository from '../../db/repository/HelpDeskTickets'
import SeatingRepository from '../../db/repository/Seating'
import UsersRepository from '../../db/repository/Users'
import Notifier from '../../services/notifications/Notifier'
import { NotificationKey } from '../../services/notifications/messages'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import setupFastify from '../../../tests/setup/setupFastify'
import registerRateLimit from '../../../tests/setup/registerRateLimit'
import {
  routeConfigsOf,
  storedUser,
} from '../../../tests/tournament/routeHarness'
import * as findHelpDeskRecipients from '../general/help-desk/helper/findHelpDeskRecipients'
import forgotPasswordRoute from './forgotPassword.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const helpDeskEntry = {
  id: 35,
  titleKey: 'helpDesk',
  isActive: true,
  icon: '',
  path: '',
  position: 0,
  sidebarGroupId: null,
}

const setupApp = async (): Promise<FastifyInstance> => {
  const app = await setupFastify()
  await registerRateLimit(app)
  app.register(forgotPasswordRoute, { prefix: '/authenticate' })
  await app.ready()
  return app
}

const ask = async (
  app: FastifyInstance,
  body: { name: string; where: string } = { name: 'alice', where: 'row 3' },
) =>
  await app.inject({
    method: 'POST',
    url: '/authenticate/forgot-password',
    payload: body,
  })

describe('POST /authenticate/forgot-password', () => {
  let createMock: MockInstance<
    HelpDeskTicketsRepository['createPasswordRequest']
  >
  let countMock: MockInstance<
    HelpDeskTicketsRepository['countOpenPasswordRequests']
  >
  let findUsersMock: MockInstance<UsersRepository['findActiveByName']>
  let notifyMock: MockInstance<Notifier['notify']>
  let seatMock: MockInstance<SeatingRepository['findSeatLabelOf']>

  beforeEach(() => {
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      helpDeskEntry,
    ])
    createMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'createPasswordRequest')
      .mockResolvedValue(9)
    countMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'countOpenPasswordRequests')
      .mockResolvedValue(0)
    findUsersMock = vi
      .spyOn(UsersRepository.prototype, 'findActiveByName')
      .mockResolvedValue([storedUser({ id: 21, username: 'alice' })])
    seatMock = vi
      .spyOn(SeatingRepository.prototype, 'findSeatLabelOf')
      .mockResolvedValue('A3')
    vi.spyOn(findHelpDeskRecipients, 'default').mockResolvedValue([7])
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('needs no permission and limits to 3 per 15 minutes', async () => {
    expect(await routeConfigsOf(forgotPasswordRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'forgotPassword',
          isPermissionNeeded: false,
          rateLimit: { max: 3, timeWindow: '15 minutes' },
          liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
        },
      },
    ])
  })

  it('creates a password ticket linked to the found user', async () => {
    const app = await setupApp()

    const response = await ask(app)

    expect(response.statusCode).toBe(202)
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      claimedName: 'alice',
      userId: 21,
      seatLabel: 'A3',
      text: 'row 3',
    })
  })

  it('creates one with the typed name for an unknown name', async () => {
    findUsersMock.mockResolvedValue([])
    const app = await setupApp()

    const response = await ask(app, { name: 'nobody', where: '' })

    expect(response.statusCode).toBe(202)
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      claimedName: 'nobody',
      userId: null,
      seatLabel: null,
      text: '',
    })
  })

  it('links no user for two matches', async () => {
    findUsersMock.mockResolvedValue([
      storedUser({ id: 21, username: 'alice' }),
      storedUser({ id: 22, username: 'x', nickname: 'alice' }),
    ])
    const app = await setupApp()

    const response = await ask(app)

    expect(response.statusCode).toBe(202)
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      claimedName: 'alice',
      userId: null,
      seatLabel: null,
      text: 'row 3',
    })
  })

  it('answers the same for a known and an unknown name', async () => {
    const app = await setupApp()
    const known = await ask(app, { name: 'alice', where: 'row 3' })
    findUsersMock.mockResolvedValue([])
    const unknown = await ask(app, { name: 'nobody', where: 'row 3' })

    expect(unknown.statusCode).toBe(known.statusCode)
    expect(unknown.statusCode).toBe(202)
    expect(unknown.body).toBe(known.body)
    expect(known.body).toBe('null')
    // The date and the count of the rate limit differ by the order of the two requests, nothing else may.
    const withoutVolatile = (headers: typeof known.headers) =>
      Object.fromEntries(
        Object.entries(headers).filter(
          ([header]) => header !== 'date' && header !== 'x-ratelimit-remaining',
        ),
      )
    expect(withoutVolatile(unknown.headers)).toEqual(
      withoutVolatile(known.headers),
    )
    expect(unknown.headers['content-length']).toBe(
      known.headers['content-length'],
    )
    // the unknown name looks up a seat too, so its answer takes as long
    expect(seatMock).toHaveBeenCalledTimes(2)
    expect(seatMock).toHaveBeenNthCalledWith(1, 21)
    expect(seatMock).toHaveBeenNthCalledWith(2, 0)
  })

  it('answers 429 after 3 requests', async () => {
    const app = await setupApp()

    for (let i = 0; i < 3; i++) {
      expect((await ask(app)).statusCode).toBe(202)
    }
    const fourth = await ask(app)

    expect(fourth.statusCode).toBe(429)
    expect(fourth.json<ErrorBody>().code).toBe(ErrorCodes.tooManyRequests)
  })

  it('refuses a request beyond 20 open ones, sending the asker to the desk', async () => {
    countMock.mockResolvedValue(20)
    const app = await setupApp()
    const warn = vi.spyOn(app.log, 'warn')

    const response = await ask(app)

    expect(response.statusCode).toBe(503)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskPasswordRequestsFull,
    )
    // refused before the name is looked up, so the answer tells nothing about the name
    expect(findUsersMock).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('answers 404 helpDeskOff while the help desk is off', async () => {
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      { ...helpDeskEntry, isActive: false },
    ])
    const app = await setupApp()

    const response = await ask(app)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskOff)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('notifies the duty with the place', async () => {
    const app = await setupApp()

    await ask(app)

    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_PASSWORD_REQUEST,
      { displayName: 'alice', text: 'row 3' },
    )
  })

  it('notifies the duty without a dangling place when there is none', async () => {
    findUsersMock.mockResolvedValue([])
    const app = await setupApp()

    await ask(app, { name: 'nobody', where: '' })

    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_PASSWORD_REQUEST_NO_TEXT,
      { displayName: 'nobody', text: '' },
    )
  })

  it('refuses a name of spaces only', async () => {
    const app = await setupApp()

    const response = await ask(app, { name: '   ', where: 'row 3' })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
