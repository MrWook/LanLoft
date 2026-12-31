import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sponsorLogoPayloadSchema,
  sponsorParamsSchema,
} from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import removeSponsorLogo from './helper/removeSponsorLogo'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove the logo of a sponsor, which is then shown by name',
    tags: ['sponsors'],
    params: sponsorParamsSchema,
    response: {
      200: sponsorLogoPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/logo',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'sponsorsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
      },
    },
    async (request) => {
      // the sponsor lets go of the logo first, since it references the row
      const replaced = await new SponsorsRepository(fastify.db).setLogo(
        request.params.id,
        null,
      )
      if (!replaced) {
        throw fastify.customErrors.notFound({ origin: 'sponsorsEdit' })
      }
      await removeSponsorLogo(fastify, replaced.logo)
      return { logoUrl: null }
    },
  )
}

export default routes
