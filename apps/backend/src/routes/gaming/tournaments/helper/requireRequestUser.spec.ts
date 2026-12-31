import { describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { ATTENDEE } from '../../../../../tests/tournament/routeHarness'
import requireRequestUser from './requireRequestUser'

describe('requireRequestUser', () => {
  const setup = async (): Promise<FastifyInstance> => await setupFastify()

  it('should return the user the authentication hook set', async () => {
    const fastify = await setup()

    expect(
      requireRequestUser(fastify, { user: ATTENDEE }, 'tournamentJoin'),
    ).toEqual(ATTENDEE)
  })

  it('should ask for the authentication when there is no user', async () => {
    const fastify = await setup()

    expect(() =>
      requireRequestUser(fastify, { user: null }, 'tournamentJoin'),
    ).toThrow(
      expect.objectContaining({
        statusCode: 401,
        code: 'authenticationNeeded',
      }),
    )
  })
})
