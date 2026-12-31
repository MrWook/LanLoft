import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import GameFollowsRepository from '../../../db/repository/GameFollows'
import TournamentRepository from '../../../db/repository/Tournament'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import setupFastify from '../../../../tests/setup/setupFastify'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import { storedTournament } from '../../../../tests/tournament/stored'
import statusRoute from './status.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// The orga who changes the status is user 5, who follows no game unless a spec says so
const inject = async (payload: object, url = '/tournaments/3/status') =>
  await injectAs(statusRoute, { method: 'PUT', url, payload })

const NOT_STARTED = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

describe('PUT /gaming/tournaments/:id/status', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(statusRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentStatus',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it.each([
    [TournamentStatus.DRAFT, NOT_STARTED],
    // An opening only counts when it changes the row, so of two at once only one tells the followers
    [
      TournamentStatus.REGISTRATION,
      [TournamentStatus.DRAFT, TournamentStatus.CHECK_IN],
    ],
    [TournamentStatus.CHECK_IN, NOT_STARTED],
  ])(
    'should set the status %s from a tournament that is not started',
    async (status, from) => {
      const setStatusMock = vi
        .spyOn(TournamentRepository.prototype, 'setStatus')
        .mockResolvedValue(true)
      vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
        ...storedTournament({ id: 3, status: TournamentStatus.REGISTRATION }),
        gameEtiId: null,
      })

      const response = await inject({ status })

      expect(response.statusCode).toBe(200)
      expect(setStatusMock).toHaveBeenCalledWith(3, from, status)
    },
  )

  it('should refuse a tournament that has started', async () => {
    vi.spyOn(TournamentRepository.prototype, 'setStatus').mockResolvedValue(
      false,
    )
    const findMock = vi
      .spyOn(TournamentRepository.prototype, 'findById')
      .mockResolvedValue({
        ...storedTournament({ id: 3, status: TournamentStatus.RUNNING }),
        gameEtiId: null,
      })

    const response = await inject({ status: TournamentStatus.REGISTRATION })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotOpen')
    expect(findMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(TournamentRepository.prototype, 'setStatus').mockResolvedValue(
      false,
    )
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await inject({ status: TournamentStatus.REGISTRATION })

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['running', TournamentStatus.RUNNING],
    ['done', TournamentStatus.DONE],
    ['unknown', 'paused'],
  ])('should reject the status %s in the body', async (_name, status) => {
    const setStatusMock = vi.spyOn(TournamentRepository.prototype, 'setStatus')

    const response = await inject({ status })

    expect(response.statusCode).toBe(400)
    expect(setStatusMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const setStatusMock = vi.spyOn(TournamentRepository.prototype, 'setStatus')

    const response = await inject(
      { status: TournamentStatus.REGISTRATION },
      '/tournaments/abc/status',
    )

    expect(response.statusCode).toBe(400)
    expect(setStatusMock).not.toHaveBeenCalled()
  })

  describe('the followers of the game', () => {
    const setup = (
      before: TournamentStatus = TournamentStatus.DRAFT,
      gameName: string | null = 'Quake',
    ) => {
      // The stored row, which setStatus changes only from one of the given statuses, as the database does. The write
      // takes a moment, so two requests at once both read the row before either changed it.
      const stored = { status: before }
      vi.spyOn(TournamentRepository.prototype, 'setStatus').mockImplementation(
        async (_id, from, to) => {
          await new Promise((resolve) => setTimeout(resolve, 20))
          if (!from.includes(stored.status)) {
            return false
          }
          stored.status = to
          return true
        },
      )
      vi.spyOn(TournamentRepository.prototype, 'findById').mockImplementation(
        () =>
          Promise.resolve({
            ...storedTournament({
              id: 3,
              name: 'LAN Cup',
              status: stored.status,
              gameName,
            }),
            gameEtiId: null,
          }),
      )
      vi.spyOn(
        TournamentRepository.prototype,
        'findMemberUserIds',
      ).mockResolvedValue([7])
      const followersMock = vi
        .spyOn(GameFollowsRepository.prototype, 'findFollowers')
        .mockResolvedValue([6, 7, 8])
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)
      return { followersMock, notifyMock }
    }

    it('should notify the followers when the sign-up opens', async () => {
      const { followersMock, notifyMock } = setup()

      const response = await inject({ status: TournamentStatus.REGISTRATION })

      expect(response.statusCode).toBe(200)
      expect(followersMock).toHaveBeenCalledWith('Quake')
      expect(notifyMock).toHaveBeenCalledWith(
        [6, 8],
        NotificationKey.FOLLOWED_GAME_TOURNAMENT,
        { tournament: 'LAN Cup', tournamentId: 3, game: 'Quake' },
      )
    })

    it('should leave out the orga who opened it', async () => {
      const { notifyMock } = setup()
      vi.spyOn(
        GameFollowsRepository.prototype,
        'findFollowers',
      ).mockResolvedValue([ATTENDEE.userId, 6])

      await inject({ status: TournamentStatus.REGISTRATION })

      expect(notifyMock).toHaveBeenCalledWith(
        [6],
        NotificationKey.FOLLOWED_GAME_TOURNAMENT,
        { tournament: 'LAN Cup', tournamentId: 3, game: 'Quake' },
      )
    })

    it('should leave out a follower already signed up', async () => {
      const { notifyMock } = setup()
      vi.spyOn(
        GameFollowsRepository.prototype,
        'findFollowers',
      ).mockResolvedValue([7])

      await inject({ status: TournamentStatus.REGISTRATION })

      expect(notifyMock).not.toHaveBeenCalled()
    })

    it.each([TournamentStatus.DRAFT, TournamentStatus.CHECK_IN])(
      'should notify nothing for the status %s',
      async (status) => {
        const { notifyMock } = setup(TournamentStatus.REGISTRATION)

        await inject({ status })

        expect(notifyMock).not.toHaveBeenCalled()
      },
    )

    it('should notify nothing when the sign-up was open already', async () => {
      const { notifyMock } = setup(TournamentStatus.REGISTRATION)

      const response = await inject({ status: TournamentStatus.REGISTRATION })

      expect(response.statusCode).toBe(200)
      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should notify once for two openings at once', async () => {
      const { notifyMock } = setup()

      const responses = await Promise.all([
        inject({ status: TournamentStatus.REGISTRATION }),
        inject({ status: TournamentStatus.REGISTRATION }),
      ])

      expect(responses.map((response) => response.statusCode)).toEqual([
        200, 200,
      ])
      expect(notifyMock).toHaveBeenCalledOnce()
    })

    it('should notify nothing for a tournament without a game', async () => {
      const { followersMock, notifyMock } = setup(TournamentStatus.DRAFT, null)

      await inject({ status: TournamentStatus.REGISTRATION })

      expect(followersMock).not.toHaveBeenCalled()
      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should change the status when the notification fails', async () => {
      const { notifyMock } = setup()
      notifyMock.mockRejectedValue(new Error('push down'))

      const response = await inject({ status: TournamentStatus.REGISTRATION })

      expect(response.statusCode).toBe(200)
    })
  })
})
