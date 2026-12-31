import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type PlayingService from '../../../services/Playing'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import EtiPlayerLinksRepository from '../../../db/repository/EtiPlayerLinks'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import claimPlayerRoute from './claimPlayer.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const claim = async () => {
  const notifyChanged = vi.fn()
  const response = await injectAs(
    claimPlayerRoute,
    { method: 'POST', url: '/player/7/claim' },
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

describe('POST /gaming/playing/player/:id/claim', () => {
  it('should need the playingClaim permission', async () => {
    expect(await routeConfigsOf(claimPlayerRoute)).toEqual([
      {
        method: 'POST',
        config: { isPermissionNeeded: true, name: 'playingClaim' },
      },
    ])
  })

  it('claim should call notifyChanged', async () => {
    const claimMock = vi
      .spyOn(EtiPlayerLinksRepository.prototype, 'claim')
      .mockResolvedValue(true)

    const { response, notifyChanged } = await claim()

    expect(response.statusCode).toBe(204)
    expect(response.body).toBe('')
    expect(claimMock).toHaveBeenCalledExactlyOnceWith(7, ATTENDEE.userId)
    expect(notifyChanged).toHaveBeenCalledOnce()
  })

  it('should answer 404 for an unknown player', async () => {
    vi.spyOn(EtiPlayerLinksRepository.prototype, 'claim').mockResolvedValue(
      false,
    )
    vi.spyOn(
      EtiPlayerLinksRepository.prototype,
      'findByPlayerId',
    ).mockResolvedValue(undefined)

    const { response, notifyChanged } = await claim()

    expect(response.statusCode).toBe(404)
    expect(notifyChanged).not.toHaveBeenCalled()
  })

  it('should answer 409 for a player linked to someone else', async () => {
    vi.spyOn(EtiPlayerLinksRepository.prototype, 'claim').mockResolvedValue(
      false,
    )
    vi.spyOn(
      EtiPlayerLinksRepository.prototype,
      'findByPlayerId',
    ).mockResolvedValue({ userId: 9 })

    const { response, notifyChanged } = await claim()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.playerAlreadyLinked)
    expect(notifyChanged).not.toHaveBeenCalled()
  })

  // a second click, e.g. from another tab, finds the claim done
  it("should answer 204 for the caller's own player", async () => {
    vi.spyOn(EtiPlayerLinksRepository.prototype, 'claim').mockResolvedValue(
      false,
    )
    vi.spyOn(
      EtiPlayerLinksRepository.prototype,
      'findByPlayerId',
    ).mockResolvedValue({ userId: ATTENDEE.userId })

    const { response, notifyChanged } = await claim()

    expect(response.statusCode).toBe(204)
    expect(notifyChanged).not.toHaveBeenCalled()
  })
})
