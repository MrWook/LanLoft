import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import LiveUpdatesService from '../../../services/LiveUpdates'
import Notifier from '../../../services/notifications/Notifier'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { ticketRow } from '../../../../tests/helpDesk/fixtures'
import { PASSWORD_ALPHABET } from '../../../services/users/generatePassword'
import resetPasswordRoute from './resetPassword.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const ORGA = { ...ATTENDEE, userId: 6, username: 'orga', permissionGroupId: 3 }

// A password ticket the orga 6 holds, asked by the user 21
const claimedTicket = (
  overrides: Parameters<typeof ticketRow>[0] = {},
): ReturnType<typeof ticketRow> =>
  ticketRow({
    category: HelpDeskCategory.PASSWORD,
    userId: 21,
    claimedName: 'alice',
    claimedByUserId: 6,
    claimedAt: new Date('2026-11-21T10:05:00.000Z'),
    ...overrides,
  })

const prepare = (app: FastifyInstance) => {
  app.decorate('config', createTestConfig())
  app.decorate('liveUpdates', new LiveUpdatesService())
}

const send = async (
  prepareMore?: (app: FastifyInstance) => void,
  user: typeof ORGA = ORGA,
) =>
  await injectAs(
    resetPasswordRoute,
    { method: 'POST', url: '/help-desk/9/reset-password' },
    user,
    '/help-desk',
    (app) => {
      prepare(app)
      prepareMore?.(app)
    },
  )

describe('POST /general/help-desk/:id/reset-password', () => {
  let findByIdMock: MockInstance<HelpDeskTicketsRepository['findById']>
  let closeMock: MockInstance<HelpDeskTicketsRepository['close']>
  let reopenMock: MockInstance<HelpDeskTicketsRepository['reopen']>
  let updateMock: MockInstance<UsersRepository['update']>
  let heldMock: MockInstance<PermissionsRepository['findHeldRouteNames']>
  let closeUserMock: MockInstance<LiveUpdatesService['closeUser']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    findByIdMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'findById')
      .mockResolvedValue(claimedTicket())
    closeMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'close')
      .mockResolvedValue({ claimedByUserId: 6 })
    reopenMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'reopen')
      .mockResolvedValue(true)
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 21, username: 'alice', permissionGroupId: 2 }),
    )
    updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(storedUser({ id: 21 }))
    // The orga holds the help desk and a few more, the attendee group holds the help desk's ask routes.
    heldMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')
      .mockImplementation(async (groupId) =>
        groupId === 3
          ? ['helpDeskClaim', 'helpDeskCreate', 'usersList']
          : ['helpDeskCreate'],
      )
    closeUserMock = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need helpDeskClaim and publish HELP_DESK', async () => {
    expect(await routeConfigsOf(resetPasswordRoute)).toEqual([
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

  it('returns a password once and closes the ticket', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    const { password } = response.json<{ password: string }>()
    expect(password).toHaveLength(12)
    for (const character of password) {
      expect(PASSWORD_ALPHABET).toContain(character)
    }
    // The close checks under its lock that the caller still holds the ticket.
    expect(closeMock).toHaveBeenCalledExactlyOnceWith(
      9,
      expect.any(Date) as unknown,
      null,
      { claimedBy: 6 },
    )
    expect(updateMock).toHaveBeenCalledOnce()
    const [id, data] = updateMock.mock.calls[0]
    expect(id).toBe(21)
    expect(typeof data.password).toBe('string')
    expect(await bcrypt.compare(password, data.password ?? '')).toBe(true)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('forces a new password at the next login', async () => {
    await send()

    expect(updateMock.mock.calls[0][1].mustChangePassword).toBe(true)
  })

  it('ends the sessions of the user', async () => {
    await send()

    expect(updateMock.mock.calls[0][1].passwordChangedAt).toBeInstanceOf(Date)
    expect(closeUserMock).toHaveBeenCalledExactlyOnceWith(21)
  })

  it('refuses a caller who did not claim it', async () => {
    findByIdMock.mockResolvedValue(claimedTicket({ claimedByUserId: 7 }))

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.passwordResetInvalid,
    )
    expect(updateMock).not.toHaveBeenCalled()
    expect(closeMock).not.toHaveBeenCalled()
  })

  it('refuses an unclaimed ticket', async () => {
    findByIdMock.mockResolvedValue(claimedTicket({ claimedByUserId: null }))

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses a ticket without a user', async () => {
    findByIdMock.mockResolvedValue(claimedTicket({ userId: null }))

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.passwordResetInvalid,
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses a ticket of another category', async () => {
    findByIdMock.mockResolvedValue(
      claimedTicket({ category: HelpDeskCategory.NETWORK }),
    )

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses a reset of a closed ticket', async () => {
    findByIdMock.mockResolvedValue(claimedTicket({ closedAt: new Date() }))

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.passwordResetInvalid,
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses the second of two resets at once', async () => {
    closeMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(updateMock).not.toHaveBeenCalled()
    expect(closeUserMock).not.toHaveBeenCalled()
  })

  it('refuses a ticket released or taken over between the read and the close', async () => {
    // The read still names the caller, the close under the lock finds another claimer.
    closeMock.mockResolvedValue(null)
    const hashMock = vi.spyOn(bcrypt, 'hash')

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.passwordResetInvalid,
    )
    expect(hashMock).not.toHaveBeenCalled()
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('reopens the ticket and shows no password when the account is gone at the update', async () => {
    updateMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.passwordResetInvalid,
    )
    expect(response.json<Record<string, unknown>>()).not.toHaveProperty(
      'password',
    )
    expect(reopenMock).toHaveBeenCalledExactlyOnceWith(9, 6)
    expect(closeUserMock).not.toHaveBeenCalled()
  })

  it('reopens the ticket when the update fails', async () => {
    updateMock.mockRejectedValue(new Error('connection lost'))

    const response = await send()

    expect(response.statusCode).toBe(500)
    expect(reopenMock).toHaveBeenCalledExactlyOnceWith(9, 6)
    expect(closeUserMock).not.toHaveBeenCalled()
  })

  it('does not reopen the ticket of a reset that worked', async () => {
    await send()

    expect(reopenMock).not.toHaveBeenCalled()
  })

  it('404 for a missing ticket', async () => {
    findByIdMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(404)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses a staff account above the caller with 403', async () => {
    heldMock.mockImplementation(async (groupId) =>
      groupId === 3 ? ['helpDeskClaim'] : ['helpDeskClaim', 'usersList'],
    )

    const response = await send()

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.passwordResetForbidden,
    )
    expect(updateMock).not.toHaveBeenCalled()
    expect(closeMock).not.toHaveBeenCalled()
  })

  it('refuses a super user for a caller who is none', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 21, isSuper: true }),
    )

    const response = await send()

    expect(response.statusCode).toBe(403)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('lets a super user reset any account', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 21, isSuper: true }),
    )

    const response = await send(undefined, { ...ORGA, isSuper: true })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledOnce()
  })

  it('audits without the password', async () => {
    const { audits, prepare: capture } = captureAudits()

    const response = await send(capture)

    const { password } = response.json<{ password: string }>()
    expect(audits).toHaveLength(1)
    expect(audits[0]?.targetId).toBe(21)
    expect(JSON.stringify(audits[0])).not.toContain(password)
  })
})
