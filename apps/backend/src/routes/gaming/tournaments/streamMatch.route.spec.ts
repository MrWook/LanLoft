import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { STAFF_GROUP_PERMISSIONS } from '../../../db/seeds/predefinedPermissionGroups'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import streamMatchRoute from './streamMatch.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const markMatch = async (
  payload: object,
  url = '/tournaments/3/stream-match',
) => await injectAs(streamMatchRoute, { method: 'PUT', url, payload }, null)

describe('PUT /gaming/tournaments/:id/stream-match', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(streamMatchRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentStreamMatch',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should leave the permission to the staff, so an attendee gets a 403', () => {
    expect(STAFF_GROUP_PERMISSIONS.tournaments).toContain(
      'tournamentStreamMatch',
    )
  })

  it('should mark a match as on stream', async () => {
    const setStreamMatchMock = vi
      .spyOn(TournamentMatchesRepository.prototype, 'setStreamMatch')
      .mockResolvedValue(true)

    const response = await markMatch({ matchId: 8 })

    expect(response.statusCode).toBe(200)
    expect(setStreamMatchMock).toHaveBeenCalledWith(3, 8)
  })

  it('should clear the mark with null and not take it for 0', async () => {
    const setStreamMatchMock = vi
      .spyOn(TournamentMatchesRepository.prototype, 'setStreamMatch')
      .mockResolvedValue(true)

    const response = await markMatch({ matchId: null })

    expect(response.statusCode).toBe(200)
    expect(setStreamMatchMock).toHaveBeenCalledWith(3, null)
  })

  it('should refuse a match of another tournament with 404', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setStreamMatch',
    ).mockResolvedValue(false)

    const response = await markMatch({ matchId: 77 })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })

  it('should reject a body without a match id', async () => {
    const setStreamMatchMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setStreamMatch',
    )

    const response = await markMatch({})

    expect(response.statusCode).toBe(400)
    expect(setStreamMatchMock).not.toHaveBeenCalled()
  })
})
