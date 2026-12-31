import { describe, expect, it, vi } from 'vitest'
import GameFollowsRepository from '../../db/repository/GameFollows'
import setupFastify from '../../../tests/setup/setupFastify'
import Notifier from './Notifier'
import { NotificationKey } from './messages'
import notifyGameFollowers from './notifyGameFollowers'

const params = { creator: 'Neo', game: 'Quake' }

const run = async (excludeUserIds: readonly number[] = []) => {
  const app = await setupFastify()
  await notifyGameFollowers(app, {
    gameName: 'Quake',
    key: NotificationKey.FOLLOWED_GAME_SEARCH,
    params,
    excludeUserIds,
  })
  return app
}

describe('notifyGameFollowers', () => {
  it('notifies only active followers', async () => {
    // the repository reads the active ones only (see its spec)
    const followersMock = vi
      .spyOn(GameFollowsRepository.prototype, 'findFollowers')
      .mockResolvedValue([3, 4])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    await run()

    expect(followersMock).toHaveBeenCalledWith('Quake')
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [3, 4],
      NotificationKey.FOLLOWED_GAME_SEARCH,
      params,
    )
  })

  it('leaves out the excluded users', async () => {
    vi.spyOn(
      GameFollowsRepository.prototype,
      'findFollowers',
    ).mockResolvedValue([3, 4, 5])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    await run([4])

    expect(notifyMock).toHaveBeenCalledWith(
      [3, 5],
      NotificationKey.FOLLOWED_GAME_SEARCH,
      params,
    )
  })

  it('does nothing without followers', async () => {
    vi.spyOn(
      GameFollowsRepository.prototype,
      'findFollowers',
    ).mockResolvedValue([4])
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    await run([4])

    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('logs and swallows a failure', async () => {
    vi.spyOn(
      GameFollowsRepository.prototype,
      'findFollowers',
    ).mockRejectedValue(new Error('db down'))

    await expect(run()).resolves.toBeDefined()
  })
})
