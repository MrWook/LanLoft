import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type PlayingService from '../../../services/Playing'
import EtiPlayerLinksRepository from '../../../db/repository/EtiPlayerLinks'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import unclaimPlayerRoute from './unclaimPlayer.route'

const unclaim = async () => {
  const notifyChanged = vi.fn()
  const response = await injectAs(
    unclaimPlayerRoute,
    { method: 'DELETE', url: '/player/7/claim' },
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

describe('DELETE /gaming/playing/player/:id/claim', () => {
  it('should need the playingClaim permission', async () => {
    expect(await routeConfigsOf(unclaimPlayerRoute)).toEqual([
      {
        method: 'DELETE',
        config: { isPermissionNeeded: true, name: 'playingClaim' },
      },
    ])
  })

  it("should remove the caller's own link", async () => {
    const unclaimMock = vi
      .spyOn(EtiPlayerLinksRepository.prototype, 'unclaim')
      .mockResolvedValue(true)

    const { response, notifyChanged } = await unclaim()

    expect(response.statusCode).toBe(204)
    expect(unclaimMock).toHaveBeenCalledExactlyOnceWith(7, ATTENDEE.userId)
    expect(notifyChanged).toHaveBeenCalledOnce()
  })

  it('should answer 404 when the caller holds no link to the player', async () => {
    vi.spyOn(EtiPlayerLinksRepository.prototype, 'unclaim').mockResolvedValue(
      false,
    )

    const { response, notifyChanged } = await unclaim()

    expect(response.statusCode).toBe(404)
    expect(notifyChanged).not.toHaveBeenCalled()
  })
})
