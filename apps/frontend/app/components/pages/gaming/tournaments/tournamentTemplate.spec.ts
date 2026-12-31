import { describe, expect, it } from 'vitest'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { createDetails } from '~~/tests/utils/tournamentDetails'
import { toTemplateBody } from './tournamentTemplate'

describe('toTemplateBody', () => {
  const partyStart = new Date('2019-11-22T14:00:00.000Z')

  it('should take the tournament with its settings and its start as an offset from the party', () => {
    const { tournament } = createDetails()

    expect(toTemplateBody(tournament, 'Finals', partyStart)).toEqual({
      name: 'Finals',
      gameName: 'Counter-Strike 2',
      mode: TournamentMode.SINGLE_ELIMINATION,
      teamSize: 5,
      minTeamSize: 5,
      maxTeams: 16,
      description: 'Bring your own mouse',
      rules: 'No cheating',
      settings: tournament.settings,
      startOffsetMinutes: 240,
    })
  })

  it('should send no rounds for a Swiss tournament whose rounds follow its teams', () => {
    // A template refuses rounds of 0, so the rounds the details leave out stay out
    const { tournament } = createDetails({
      tournament: { mode: TournamentMode.SWISS },
    })

    const body = toTemplateBody(tournament, 'Swiss', partyStart)

    expect(body.settings).not.toHaveProperty('rounds')
    expect(body.settings).toMatchObject({ topCut: 0 })
  })
})
