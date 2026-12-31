import { describe, expect, it, vi } from 'vitest'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentRemindersRepository from '../../../db/repository/TournamentReminders'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { storedTournament } from '../../../../tests/tournament/stored'
import remindRoute from './remind.route'

const remind = async (method: 'PUT' | 'DELETE', id = 3) =>
  await injectAs(remindRoute, { method, url: `/tournaments/${id}/remind` })

const tournamentFound = (status = TournamentStatus.REGISTRATION) =>
  vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
    ...storedTournament({ id: 3, status }),
    gameEtiId: null,
  })

describe('PUT/DELETE /gaming/tournaments/:id/remind', () => {
  it('needs a permission', async () => {
    expect(await routeConfigsOf(remindRoute)).toEqual([
      {
        method: 'PUT',
        config: { name: 'tournamentRemind', isPermissionNeeded: true },
      },
      {
        method: 'DELETE',
        config: { name: 'tournamentRemind', isPermissionNeeded: true },
      },
    ])
  })

  it('sets a reminder on a tournament', async () => {
    tournamentFound()
    const setMock = vi
      .spyOn(TournamentRemindersRepository.prototype, 'set')
      .mockResolvedValue(true)

    const response = await remind('PUT')

    expect(response.statusCode).toBe(200)
    expect(setMock).toHaveBeenCalledExactlyOnceWith(3, 5)
  })

  it('removes it', async () => {
    const removeMock = vi
      .spyOn(TournamentRemindersRepository.prototype, 'remove')
      .mockResolvedValue()

    const response = await remind('DELETE')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3, 5)
  })

  it('answers 404 for an unknown tournament', async () => {
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue(null)
    const setMock = vi.spyOn(TournamentRemindersRepository.prototype, 'set')

    const response = await remind('PUT', 99)

    expect(response.statusCode).toBe(404)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('answers 404 for a draft', async () => {
    tournamentFound(TournamentStatus.DRAFT)
    const setMock = vi.spyOn(TournamentRemindersRepository.prototype, 'set')

    const response = await remind('PUT')

    expect(response.statusCode).toBe(404)
    expect(setMock).not.toHaveBeenCalled()
  })

  it.each([TournamentStatus.RUNNING, TournamentStatus.DONE])(
    'refuses a reminder on a tournament that is %s, as it would never be sent',
    async (status) => {
      tournamentFound(status)
      const setMock = vi.spyOn(TournamentRemindersRepository.prototype, 'set')

      const response = await remind('PUT')

      expect(response.statusCode).toBe(400)
      expect(response.json<{ code: string }>().code).toBe('tournamentNotOpen')
      expect(setMock).not.toHaveBeenCalled()
    },
  )

  it('answers 404 for a tournament deleted after it was read', async () => {
    tournamentFound()
    vi.spyOn(TournamentRemindersRepository.prototype, 'set').mockResolvedValue(
      false,
    )

    const response = await remind('PUT')

    expect(response.statusCode).toBe(404)
  })

  it('answers 401 without a login', async () => {
    const setMock = vi.spyOn(TournamentRemindersRepository.prototype, 'set')

    const response = await injectAs(
      remindRoute,
      { method: 'PUT', url: '/tournaments/3/remind' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(setMock).not.toHaveBeenCalled()
  })
})
