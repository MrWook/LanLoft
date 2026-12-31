import type { FastifyInstance, FastifyReply } from 'fastify'
import { addDays } from 'date-fns'
import type { UsersTable } from '../../../db/schema/users'
import { toTokenTime } from '../../../fastify/plugins/authenticate/passwordChangedAt'
import { getSessionEpoch } from '../../../fastify/plugins/authenticate/sessionEpoch'

// Logs the user in with this reply: at the login, and after a change of their password, which ends every token issued
// before it, so the session that changed it goes on. Returns when the session ends
const setSessionCookie = async (
  fastify: FastifyInstance,
  reply: FastifyReply,
  user: Pick<
    UsersTable,
    'id' | 'username' | 'permissionGroupId' | 'isSuper' | 'passwordChangedAt'
  >,
  // the group the admin views the app as; none at the login, and a new token without it ends the view
  viewAsGroupId: number | null = null,
) => {
  const expiresIn = fastify.config.APP_STATIC.jwt.expiresInDays
  const token = await reply.jwtSign(
    {
      userId: user.id,
      username: user.username,
      permissionGroupId: user.permissionGroupId,
      isSuper: user.isSuper,
      passwordChangedAt: toTokenTime(user.passwordChangedAt),
      sessionEpoch: getSessionEpoch(),
      ...(viewAsGroupId === null ? {} : { viewAsGroupId }),
    },
    {
      // no aud: the secret signs nothing but these sessions, and a claim nobody verifies only suggests a check
      sub: user.username,
      expiresIn: `${expiresIn.toString()}d`,
    },
  )
  reply.setCookie(fastify.config.APP_STATIC.jwt.cookieName, token, {
    // domain: 'your.domain',
    path: '/',
    // https only when the frontend is served via https, LAN setups often use plain http
    secure: fastify.config.APP_FRONTEND.startsWith('https://'),
    httpOnly: true,
    sameSite: 'lax',
  })
  return addDays(new Date(), expiresIn)
}

export default setSessionCookie
