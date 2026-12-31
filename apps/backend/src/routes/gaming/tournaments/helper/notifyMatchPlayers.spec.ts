import { describe, expect, it, vi } from 'vitest'
import TournamentRepository from '../../../../db/repository/Tournament'
import { NotificationKey } from '../../../../services/notifications/messages'
import setupFastify from '../../../../../tests/setup/setupFastify'
import notifyMatchPlayers from './notifyMatchPlayers'

const setup = async () => {
  const fastify = await setupFastify()
  vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
    name: 'CS2',
  } as Awaited<ReturnType<TournamentRepository['findById']>>)
  const notify = vi.spyOn(fastify.notifier, 'notify').mockResolvedValue(true)
  const logError = vi.spyOn(fastify.log, 'error')
  return { fastify, notify, logError }
}

describe('notifyMatchPlayers', () => {
  it('tells the players of each notice with the tournament name', async () => {
    const { fastify, notify } = await setup()
    vi.spyOn(TournamentRepository.prototype, 'findMatchUserIds')
      .mockResolvedValueOnce([3, 4])
      .mockResolvedValueOnce([5])

    await notifyMatchPlayers(fastify, 1, [
      { matchIds: [10], key: NotificationKey.RESULT_SETTLED, exceptUserId: 3 },
      { matchIds: [], key: NotificationKey.RESULT_REPORTED },
      { matchIds: [11], key: NotificationKey.MATCH_READY },
    ])

    expect(notify).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenNthCalledWith(
      1,
      [3, 4],
      NotificationKey.RESULT_SETTLED,
      { tournament: 'CS2', tournamentId: 1 },
      3,
    )
    expect(notify).toHaveBeenNthCalledWith(
      2,
      [5],
      NotificationKey.MATCH_READY,
      { tournament: 'CS2', tournamentId: 1 },
      undefined,
    )
  })

  it('still sends the later notices when the lookup of one fails', async () => {
    const { fastify, notify, logError } = await setup()
    vi.spyOn(TournamentRepository.prototype, 'findMatchUserIds')
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce([5])

    await expect(
      notifyMatchPlayers(fastify, 1, [
        { matchIds: [10], key: NotificationKey.RESULT_SETTLED },
        { matchIds: [11], key: NotificationKey.MATCH_READY },
      ]),
    ).resolves.toBeUndefined()

    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledWith(
      [5],
      NotificationKey.MATCH_READY,
      { tournament: 'CS2', tournamentId: 1 },
      undefined,
    )
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('logs instead of throwing when the tournament lookup fails', async () => {
    const { fastify, notify, logError } = await setup()
    vi.spyOn(TournamentRepository.prototype, 'findById').mockRejectedValue(
      new Error('db down'),
    )

    await expect(
      notifyMatchPlayers(fastify, 1, [
        { matchIds: [10], key: NotificationKey.MATCH_READY },
      ]),
    ).resolves.toBeUndefined()

    expect(notify).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('reads nothing when no notice has matches', async () => {
    const { fastify, notify } = await setup()
    const findById = vi.spyOn(TournamentRepository.prototype, 'findById')

    await notifyMatchPlayers(fastify, 1, [
      { matchIds: [], key: NotificationKey.MATCH_READY },
    ])

    expect(findById).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })
})
