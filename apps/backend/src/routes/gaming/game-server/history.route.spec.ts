import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameServerHistoryPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/gameServerHistory.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import GameServerStatusEventsRepository from '../../../db/repository/GameServerStatusEvents'
import setupFastify from '../../../../tests/setup/setupFastify'
import historyRoute from './history.route'

const now = new Date('2026-11-21T12:00:00.000Z')
const hoursBefore = (hours: number) =>
  new Date(now.getTime() - hours * 60 * 60 * 1000)

const setup = (existingServer = true) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  vi.spyOn(GameServersRepository.prototype, 'findById').mockResolvedValue(
    existingServer ? ({ id: 1 } as never) : null,
  )
  const findSince = vi
    .spyOn(GameServerStatusEventsRepository.prototype, 'findSince')
    .mockResolvedValue([])
  const findLastBefore = vi
    .spyOn(GameServerStatusEventsRepository.prototype, 'findLastBefore')
    .mockResolvedValue(null)
  return { findSince, findLastBefore }
}

const getHistory = async (query = '') => {
  const app = await setupFastify()
  app.register(historyRoute)
  return await app.inject({ method: 'GET', url: `/1/history${query}` })
}

describe('GET /gaming/game-server/:id/history', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['', 24],
    ['?hours=0', 1],
    ['?hours=-5', 1],
    ['?hours=6', 6],
    ['?hours=168', 168],
    ['?hours=500', 168],
  ])('clamps hours to 1-168 (%s asks %s hours)', async (query, hours) => {
    const { findSince } = setup()

    const response = await getHistory(query)

    expect(response.statusCode).toBe(200)
    expect(findSince).toHaveBeenCalledExactlyOnceWith(1, hoursBefore(hours))
  })

  it('returns onlineBefore, the state at the start of the window', async () => {
    const { findLastBefore } = setup()
    findLastBefore.mockResolvedValue({ online: true, at: hoursBefore(30) })
    vi.spyOn(
      GameServerStatusEventsRepository.prototype,
      'findSince',
    ).mockResolvedValue([{ online: false, at: hoursBefore(2) }])

    const response = await getHistory()

    expect(response.json<GameServerHistoryPayloadSchema>()).toEqual({
      events: [{ online: false, at: hoursBefore(2).toISOString() }],
      onlineBefore: true,
    })
    expect(findLastBefore).toHaveBeenCalledWith(1, hoursBefore(24))
  })

  it('returns a null onlineBefore for a server that was not logged before the window', async () => {
    setup()

    const response = await getHistory()

    expect(response.json<GameServerHistoryPayloadSchema>()).toEqual({
      events: [],
      onlineBefore: null,
    })
  })

  it('answers 404 for an unknown server', async () => {
    setup(false)

    const response = await getHistory()

    expect(response.statusCode).toBe(404)
  })
})
