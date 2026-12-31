import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type PlayingService from '../../../services/Playing'
import EtiPlayerLinksRepository from '../../../db/repository/EtiPlayerLinks'
import UsersRepository from '../../../db/repository/Users'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import editPlayerLinkRoute from './editPlayerLink.route'

const edit = async (payload: unknown) => {
  const notifyChanged = vi.fn()
  const response = await injectAs(
    editPlayerLinkRoute,
    { method: 'PUT', url: '/player/7/link', payload: payload as object },
    ATTENDEE,
    '',
    (app: FastifyInstance) => {
      app.decorate('playingService', {
        notifyChanged,
      } as unknown as PlayingService)
    },
  )
  return { response, notifyChanged }
}

describe('PUT /gaming/playing/player/:id/link', () => {
  it('should need the playingLinkEdit permission', async () => {
    expect(await routeConfigsOf(editPlayerLinkRoute)).toEqual([
      {
        method: 'PUT',
        config: { isPermissionNeeded: true, name: 'playingLinkEdit' },
      },
    ])
  })

  it('should link the player to the user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 21 }),
    )
    const setMock = vi
      .spyOn(EtiPlayerLinksRepository.prototype, 'set')
      .mockResolvedValue(true)

    const { response, notifyChanged } = await edit({ userId: 21 })

    expect(response.statusCode).toBe(204)
    expect(setMock).toHaveBeenCalledExactlyOnceWith(7, 21)
    expect(notifyChanged).toHaveBeenCalledOnce()
  })

  it('should clear the link', async () => {
    const findUserMock = vi.spyOn(UsersRepository.prototype, 'findById')
    const setMock = vi
      .spyOn(EtiPlayerLinksRepository.prototype, 'set')
      .mockResolvedValue(true)

    const { response, notifyChanged } = await edit({ userId: null })

    expect(response.statusCode).toBe(204)
    expect(setMock).toHaveBeenCalledExactlyOnceWith(7, null)
    expect(findUserMock).not.toHaveBeenCalled()
    expect(notifyChanged).toHaveBeenCalledOnce()
  })

  it('should answer 404 for an unknown player', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 21 }),
    )
    vi.spyOn(EtiPlayerLinksRepository.prototype, 'set').mockResolvedValue(false)

    const { response, notifyChanged } = await edit({ userId: 21 })

    expect(response.statusCode).toBe(404)
    expect(notifyChanged).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const setMock = vi.spyOn(EtiPlayerLinksRepository.prototype, 'set')

    const { response } = await edit({ userId: 21 })

    expect(response.statusCode).toBe(404)
    expect(setMock).not.toHaveBeenCalled()
  })

  // the picker offers the active users only, so a link never names someone the list would not show
  it('should answer 404 for a user who is not active', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 21, status: UserStatus.BLOCKED }),
    )
    const setMock = vi.spyOn(EtiPlayerLinksRepository.prototype, 'set')

    const { response } = await edit({ userId: 21 })

    expect(response.statusCode).toBe(404)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should answer 400 without a userId', async () => {
    const setMock = vi.spyOn(EtiPlayerLinksRepository.prototype, 'set')

    const { response } = await edit({})

    expect(response.statusCode).toBe(400)
    expect(setMock).not.toHaveBeenCalled()
  })
})
