import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { exportProfilePayloadSchema } from '@repo/shared/src/api/profile/exportProfile.schema'
import exportUserData from '../../services/users/exportUserData'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profileExport'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Download the data the app keeps about the logged in user',
    tags: ['Profile'],
    response: {
      200: exportProfilePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/export',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request, reply) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const data = await exportUserData(fastify.db, userId)
      if (!data) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }

      return reply
        .header(
          'content-disposition',
          'attachment; filename="lanloft-data.json"',
        )
        .send(data)
    },
  )
}

export default routes
