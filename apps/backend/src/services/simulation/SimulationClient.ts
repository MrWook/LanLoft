import type { FastifyInstance } from 'fastify'
import { toTokenTime } from '../../fastify/plugins/authenticate/passwordChangedAt'
import UsersRepository from '../../db/repository/Users'
import type { SimUser } from './simulatedUsers'

export interface SimulationRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  // with the /api prefix
  url: string
  body?: unknown
  query?: Record<string, string>
}

export interface SimulationResponse {
  statusCode: number
  json: unknown
}

// Sends requests through the server's own routes as a simulated user, so every action goes through the same checks,
// permissions and live updates as a real one.
export default class SimulationClient {
  private tokens = new Map<number, string>()

  constructor(private fastify: FastifyInstance) {}

  // The claims of setSessionCookie; the token is signed once per user for the run
  private async tokenOf(user: SimUser): Promise<string> {
    const cached = this.tokens.get(user.id)
    if (cached) {
      return cached
    }
    const stored = await new UsersRepository(this.fastify.db).findById(user.id)
    if (!stored) {
      throw new Error(`The simulated user ${user.username} no longer exists`)
    }
    const { expiresInDays } = this.fastify.config.APP_STATIC.jwt
    const token = this.fastify.jwt.sign(
      {
        userId: stored.id,
        username: stored.username,
        permissionGroupId: stored.permissionGroupId,
        isSuper: stored.isSuper,
        passwordChangedAt: toTokenTime(stored.passwordChangedAt),
      },
      { sub: stored.username, expiresIn: `${expiresInDays.toString()}d` },
    )
    this.tokens.set(user.id, token)
    return token
  }

  async request(
    user: SimUser,
    { method, url, body, query }: SimulationRequest,
  ): Promise<SimulationResponse> {
    const token = await this.tokenOf(user)
    const response = await this.fastify.inject({
      method,
      url,
      query,
      payload: body === undefined ? undefined : (body as object),
      cookies: { [this.fastify.config.APP_STATIC.jwt.cookieName]: token },
    })
    // A password change or a block ends the session of the token; dropping it lets the next request sign a fresh one
    // once the user may act again.
    if (response.statusCode === 401) {
      this.tokens.delete(user.id)
    }
    const isJson = (response.headers['content-type'] ?? '').includes(
      'application/json',
    )
    return {
      statusCode: response.statusCode,
      json:
        isJson && response.body !== ''
          ? (JSON.parse(response.body) as unknown)
          : null,
    }
  }
}
