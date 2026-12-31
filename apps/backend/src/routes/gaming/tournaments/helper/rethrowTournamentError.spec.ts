import { describe, expect, it } from 'vitest'
import setupFastify from '~/tests/setup/setupFastify'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import TournamentError from '../../../../services/tournament/TournamentError'
import rethrowTournamentError from './rethrowTournamentError'

describe('rethrowTournamentError', () => {
  it('should turn a tournament error into the custom error of its code', async () => {
    const app = await setupFastify()

    expect.assertions(3)
    try {
      rethrowTournamentError(
        app,
        new TournamentError(ErrorCodes.tournamentFull),
        'tournamentTeamJoin',
      )
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: 400,
        code: ErrorCodes.tournamentFull,
        origin: 'tournamentTeamJoin',
      })
      expect(error).not.toBeInstanceOf(TournamentError)
      expect((error as Error).message).toBe('The tournament is full')
    }
  })

  it('should rethrow every other error as it is', async () => {
    const app = await setupFastify()
    const error = new Error('boom')

    expect(() => rethrowTournamentError(app, error, 'tournamentStart')).toThrow(
      error,
    )
  })
})
