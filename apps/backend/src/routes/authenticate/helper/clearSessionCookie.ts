import type { FastifyInstance, FastifyReply } from 'fastify'

// Ends the session of the browser: the logout and the deletion of the own account send it
const clearSessionCookie = (fastify: FastifyInstance, reply: FastifyReply) => {
  return reply.setCookie(fastify.config.APP_STATIC.jwt.cookieName, '', {
    maxAge: 1,
    expires: new Date(),
    // domain: 'your.domain',
    path: '/',
    // has to match the attributes of the login cookie
    secure: fastify.config.APP_FRONTEND.startsWith('https://'),
    httpOnly: true,
    sameSite: 'lax',
  })
}

export default clearSessionCookie
