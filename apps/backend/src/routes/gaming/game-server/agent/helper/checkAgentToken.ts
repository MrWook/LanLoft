import { createHash, timingSafeEqual } from 'node:crypto'
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify'
import SettingsRepository from '../../../../../db/repository/Settings'

const BEARER_PREFIX = 'Bearer '

const digest = (value: string) => createHash('sha256').update(value).digest()

// An empty stored token switches the agent off, so it never matches. Comparing digests keeps the comparison at one
// length, whatever the sender sent, and timingSafeEqual keeps its time from telling how much of the token was right.
export function isAgentTokenValid(
  sent: string | undefined,
  stored: string,
): boolean {
  if (!stored || !sent) {
    return false
  }
  return timingSafeEqual(digest(sent), digest(stored))
}

export function agentTokenPreHandler(
  fastify: FastifyInstance,
): preHandlerAsyncHookHandler {
  return async (request) => {
    const header = request.headers.authorization
    const sent = header?.startsWith(BEARER_PREFIX)
      ? header.slice(BEARER_PREFIX.length)
      : undefined
    const stored = await new SettingsRepository(fastify.db).findValue(
      'gameServerPollAgentToken',
    )
    if (!isAgentTokenValid(sent, stored ?? '')) {
      throw fastify.customErrors.agentTokenInvalid()
    }
  }
}
