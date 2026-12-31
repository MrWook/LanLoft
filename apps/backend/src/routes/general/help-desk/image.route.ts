import path from 'node:path'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { helpDeskTicketParamsSchema } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import findSessionUser from '../../../fastify/plugins/authenticate/findSessionUser'
import type { JwtContent } from '../../../types'
import canHandleTickets from './helper/canHandleTickets'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The picture of a help desk ticket, for the asker and whoever handles tickets',
    tags: ['help-desk'],
    params: helpDeskTicketParamsSchema,
    response: {
      401: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:id/image',
    {
      schema,
      // The route holds no permission, since the asker of a ticket has none for it: the handler checks the viewer, so
      // it reads the session itself, the way the me route does.
      config: { isPermissionNeeded: false, name: 'helpDeskImage' },
    },
    async (request, reply) => {
      const verify = async (): Promise<JwtContent | null> => {
        try {
          // verifies signature and expiry
          return await request.jwtVerify<JwtContent>()
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
        } catch (unknownError) {
          return null
        }
      }
      const token = await verify()
      const session = await (token === null || typeof token.exp !== 'number'
        ? null
        : findSessionUser(fastify.db, token))
      // A user who must change the password is refused every protected route, as findRequestUser refuses them, so
      // the picture of a ticket stays held back from them too.
      if (token === null || session === null || session.mustChangePassword) {
        throw fastify.customErrors.authenticationNeeded({
          origin: 'helpDeskImage',
        })
      }

      const notFound = fastify.customErrors.notFound({
        origin: 'helpDeskImage',
      })
      const tickets = new HelpDeskTicketsRepository(fastify.db)
      const ticket = await tickets.findById(request.params.id)
      if (!ticket) {
        throw notFound
      }
      // Another attendee gets the same answer as for a ticket that does not exist, so a guessed id leaks nothing.
      if (ticket.userId !== token.userId) {
        const isHandler = await canHandleTickets(fastify.db, {
          userId: token.userId,
          exp: new Date(token.exp * 1000),
          username: session.username,
          permissionGroupId: session.permissionGroupId,
          isSuper: session.isSuper,
          viewAs: session.viewAs,
        })
        if (!isHandler) {
          throw notFound
        }
      }
      const storedPath = await tickets.findImagePath(ticket.id)
      if (storedPath === null) {
        throw notFound
      }

      // The root is the private folder itself: the static plugin ignores dot folders below its root, and this one is
      // none of its public roots.
      return reply
        .header('Cache-Control', 'private, no-cache')
        .header('X-Content-Type-Options', 'nosniff')
        .sendFile(
          path.basename(storedPath),
          fastify.config.APP_STATIC.uploadPaths.helpDeskPath,
          { cacheControl: false },
        )
    },
  )
}

export default routes
