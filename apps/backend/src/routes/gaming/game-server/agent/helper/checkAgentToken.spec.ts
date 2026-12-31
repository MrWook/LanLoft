import { afterEach, describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../../../db/repository/Settings'
import setupFastify from '../../../../../../tests/setup/setupFastify'
import { ErrorCodes } from '../../../../../fastify/errors/customErrors'
import { agentTokenPreHandler, isAgentTokenValid } from './checkAgentToken'
import type { ErrorBody } from '~/tests/utils/errorBody'

const TOKEN = 'x'.repeat(32)

describe('isAgentTokenValid', () => {
  it('should refuse every token while none is stored', () => {
    expect(isAgentTokenValid(TOKEN, '')).toBe(false)
  })

  it('should refuse a missing token', () => {
    expect(isAgentTokenValid(undefined, TOKEN)).toBe(false)
  })

  it('should refuse a wrong token of another length', () => {
    expect(isAgentTokenValid('short', TOKEN)).toBe(false)
  })

  it('should accept the stored token', () => {
    expect(isAgentTokenValid(TOKEN, TOKEN)).toBe(true)
  })
})

describe('agentTokenPreHandler', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const setupApp = async (stored: string | null) => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
      stored,
    )
    const app = await setupFastify()
    app.get('/ping', { preHandler: agentTokenPreHandler(app) }, async () => ({
      ok: true,
    }))
    return app
  }

  it('should refuse a request without the header', async () => {
    const app = await setupApp(TOKEN)
    const response = await app.inject({ method: 'GET', url: '/ping' })

    expect(response.statusCode).toBe(401)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.agentTokenInvalid)
  })

  it('should refuse a request while no token is stored', async () => {
    const app = await setupApp('')
    const response = await app.inject({
      method: 'GET',
      url: '/ping',
      headers: { authorization: `Bearer ${TOKEN}` },
    })

    expect(response.statusCode).toBe(401)
  })

  it('should accept the bearer token that is stored', async () => {
    const app = await setupApp(TOKEN)
    const response = await app.inject({
      method: 'GET',
      url: '/ping',
      headers: { authorization: `Bearer ${TOKEN}` },
    })

    expect(response.statusCode).toBe(200)
  })
})
