import { afterEach, describe, expect, it, vi } from 'vitest'
import { DO_NOT_DISTURB_FOREVER } from '@repo/shared/src/api/profile/doNotDisturb.schema'
import UsersRepository from '../../db/repository/Users'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { chatLiveUpdates, configsOf } from '../../../tests/chat/chatRoutes'
import {
  ATTENDEE,
  injectAs,
  storedUser,
} from '../../../tests/tournament/routeHarness'
import route from './doNotDisturb.route'

const NOW = new Date('2026-12-26T12:00:00.000Z')

const setup = () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  const updateMock = vi
    .spyOn(UsersRepository.prototype, 'update')
    .mockResolvedValue(storedUser({ id: ATTENDEE.userId }))
  const { liveUpdates, prepare } = chatLiveUpdates()
  const setMock = vi.spyOn(liveUpdates, 'setDoNotDisturb')
  const put = async (payload: object) =>
    await injectAs(
      route,
      { method: 'PUT', url: '/profile/do-not-disturb', payload },
      ATTENDEE,
      '/profile',
      prepare,
    )
  return { updateMock, setMock, put }
}

describe('PUT /profile/do-not-disturb', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should be an attendee route with its own permission', async () => {
    expect(await configsOf(route)).toEqual([
      {
        method: 'PUT',
        config: { name: 'doNotDisturb', isPermissionNeeded: true },
      },
    ])
  })

  it('should set do not disturb for an hour', async () => {
    const { updateMock, setMock, put } = setup()
    const until = new Date('2026-12-26T13:00:00.000Z')

    const response = await put({ until: until.toISOString() })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ until: until.toISOString() })
    expect(updateMock).toHaveBeenCalledWith(ATTENDEE.userId, {
      doNotDisturbUntil: until,
    })
    expect(setMock).toHaveBeenCalledWith(ATTENDEE.userId, until)
  })

  it('should take the far date of until I switch it off', async () => {
    const { setMock, put } = setup()

    const response = await put({ until: DO_NOT_DISTURB_FOREVER })

    expect(response.statusCode).toBe(200)
    expect(setMock).toHaveBeenCalledWith(
      ATTENDEE.userId,
      new Date(DO_NOT_DISTURB_FOREVER),
    )
  })

  it('should clear it', async () => {
    const { updateMock, setMock, put } = setup()

    const response = await put({ until: null })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ until: null })
    expect(updateMock).toHaveBeenCalledWith(ATTENDEE.userId, {
      doNotDisturbUntil: null,
    })
    expect(setMock).toHaveBeenCalledWith(ATTENDEE.userId, null)
  })

  it.each([
    ['a time in the past', '2026-12-26T11:59:59.000Z'],
    ['the present', NOW.toISOString()],
  ])('should refuse %s', async (_name, until) => {
    const { updateMock, setMock, put } = setup()

    const response = await put({ until })

    expect(response.statusCode).toBe(400)
    expect(response.json<{ code: string }>().code).toBe(
      ErrorCodes.doNotDisturbInPast,
    )
    expect(updateMock).not.toHaveBeenCalled()
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should refuse a text that is no time', async () => {
    const { updateMock, put } = setup()

    const response = await put({ until: 'tomorrow' })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer userNotFound for a user who is gone', async () => {
    const { updateMock, setMock, put } = setup()
    updateMock.mockResolvedValue(null)

    const response = await put({ until: null })

    expect(response.json<{ code: string }>().code).toBe(ErrorCodes.userNotFound)
    expect(setMock).not.toHaveBeenCalled()
  })
})
