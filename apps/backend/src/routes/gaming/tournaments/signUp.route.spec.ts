import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import { storedTournament } from '../../../../tests/tournament/stored'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import signUpRoute from './signUp.route'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'

const OPEN = [TournamentStatus.REGISTRATION, TournamentStatus.CHECK_IN]

const findTournament = (teamSize: number) =>
  vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
    ...storedTournament({
      id: 3,
      status: TournamentStatus.REGISTRATION,
      teamSize,
    }),
    gameEtiId: null,
  })

const signUp = async (payload: object = {}, url = '/tournaments/3/teams') =>
  await injectAs(signUpRoute, { method: 'POST', url, payload })

describe('POST /gaming/tournaments/:id/teams', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(signUpRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentJoin',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it.each([
    ['without a name', {}],
    ['with a name, which is ignored', { name: 'Ignored' }],
  ])(
    'should name the team of a single player after their username %s',
    async (_name, payload) => {
      findTournament(1)
      const createTeamMock = vi
        .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
        .mockResolvedValue({ id: 11, groupChange: noFeatureGroupChange() })

      const response = await signUp(payload)

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({ id: 11 })
      expect(createTeamMock).toHaveBeenCalledWith(
        3,
        {
          name: 'user1',
          status: TournamentTeamStatus.REGISTERED,
          members: [{ userId: 5 }],
        },
        OPEN,
      )
    },
  )

  it('should publish conversation.changed to the members of the team group, the added and the removed', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    findTournament(2)
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    ).mockResolvedValue({
      id: 12,
      groupChange: {
        conversationId: 12,
        added: [4],
        removed: [6],
        memberIds: [3, 4],
      },
    })

    const response = await injectAs(
      signUpRoute,
      {
        method: 'POST',
        url: '/tournaments/3/teams',
        payload: { name: 'Team Rocket' },
      },
      undefined,
      undefined,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(sendToUsers).toHaveBeenCalledWith([3, 4, 6], {
      kind: 'conversation.changed',
      conversationId: 12,
    })
  })

  it('should cut a username that does not fit a team name', async () => {
    findTournament(1)
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockResolvedValue({ id: 11, groupChange: noFeatureGroupChange() })

    const response = await injectAs(
      signUpRoute,
      { method: 'POST', url: '/tournaments/3/teams', payload: {} },
      { ...ATTENDEE, username: 'x'.repeat(100) },
    )

    expect(response.statusCode).toBe(200)
    expect(createTeamMock).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ name: 'x'.repeat(64) }),
      OPEN,
    )
  })

  it('should number the name of a single player when it is taken', async () => {
    findTournament(1)
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockRejectedValueOnce(
        new TournamentError(ErrorCodes.tournamentTeamNameTaken),
      )
      .mockRejectedValueOnce(
        new TournamentError(ErrorCodes.tournamentTeamNameTaken),
      )
      .mockResolvedValue({ id: 11, groupChange: noFeatureGroupChange() })

    const response = await injectAs(
      signUpRoute,
      { method: 'POST', url: '/tournaments/3/teams', payload: {} },
      { ...ATTENDEE, username: 'x'.repeat(100) },
    )

    expect(response.statusCode).toBe(200)
    expect(
      createTeamMock.mock.calls.map(([, team]) => team.name.slice(56)),
    ).toEqual(['x'.repeat(8), 'xxxx (2)', 'xxxx (3)'])
    expect(createTeamMock.mock.calls[2][1].name).toHaveLength(64)
  })

  it('should give up numbering after ten taken names', async () => {
    findTournament(1)
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockRejectedValue(
        new TournamentError(ErrorCodes.tournamentTeamNameTaken),
      )

    const response = await signUp()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.tournamentTeamNameTaken,
    )
    expect(createTeamMock).toHaveBeenCalledTimes(10)
    expect(createTeamMock).toHaveBeenLastCalledWith(
      3,
      expect.objectContaining({ name: 'user1 (10)' }),
      OPEN,
    )
  })

  it('should not number the name a team chose', async () => {
    findTournament(3)
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockRejectedValue(
        new TournamentError(ErrorCodes.tournamentTeamNameTaken),
      )

    const response = await signUp({ name: 'Team Rocket' })

    expect(response.statusCode).toBe(400)
    expect(createTeamMock).toHaveBeenCalledOnce()
  })

  it('should make the user the captain of a team with the given name', async () => {
    findTournament(3)
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockResolvedValue({ id: 12, groupChange: noFeatureGroupChange() })

    const response = await signUp({ name: ' Team Rocket ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 12 })
    expect(createTeamMock).toHaveBeenCalledWith(
      3,
      {
        name: 'Team Rocket',
        status: TournamentTeamStatus.REGISTERED,
        members: [{ userId: 5 }],
      },
      OPEN,
    )
  })

  it('should need a name for a tournament of teams', async () => {
    findTournament(2)
    const createTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    )

    const response = await signUp({})

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
    expect(createTeamMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue(null)
    const createTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    )

    const response = await signUp()

    expect(response.statusCode).toBe(404)
    expect(createTeamMock).not.toHaveBeenCalled()
  })

  it.each([
    ErrorCodes.tournamentNotOpen,
    ErrorCodes.tournamentFull,
    ErrorCodes.tournamentAlreadySignedUp,
    ErrorCodes.tournamentTeamNameTaken,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      findTournament(2)
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'createTeam',
      ).mockRejectedValue(new TournamentError(code))

      const response = await signUp({ name: 'Team Rocket' })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 401 without a user', async () => {
    const findByIdMock = vi.spyOn(TournamentRepository.prototype, 'findById')
    const response = await injectAs(
      signUpRoute,
      { method: 'POST', url: '/tournaments/3/teams', payload: {} },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a blank name', { name: '   ' }],
    ['a name that is too long', { name: 'x'.repeat(65) }],
  ])('should reject %s', async (_name, payload) => {
    const findByIdMock = vi.spyOn(TournamentRepository.prototype, 'findById')

    const response = await signUp(payload)

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(TournamentRepository.prototype, 'findById')

    const response = await signUp({}, '/tournaments/abc/teams')

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})
