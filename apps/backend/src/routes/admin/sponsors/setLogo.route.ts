import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sponsorLogoBodySchema,
  sponsorLogoPayloadSchema,
  sponsorParamsSchema,
} from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository, {
  type SponsorLogoHolder,
} from '../../../db/repository/Sponsors'
import isCatalogImage from '../orders/catalog/helper/isCatalogImage'
import removeSponsorLogo from './helper/removeSponsorLogo'
import checkUploadSpace from '../../../fastify/hooks/checkUploadSpace'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Set the logo of a sponsor, the old one is deleted',
    tags: ['sponsors'],
    params: sponsorParamsSchema,
    body: sponsorLogoBodySchema,
    response: {
      200: sponsorLogoPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }
  fastify.put(
    '/:id/logo',
    {
      schema,
      onRequest: checkUploadSpace,
      config: {
        isPermissionNeeded: true,
        name: 'sponsorsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
      },
    },
    async (request) => {
      const { id } = request.params
      const logo = request.body.logo as MultipartFile
      // The same formats as the order images: the file is served from the public folder, so an svg or html page
      // would run its script on the origin of the app.
      if (!isCatalogImage(logo)) {
        throw fastify.customErrors.sponsorLogoType({
          origin: 'sponsorsEdit',
        })
      }
      const sponsorsRepository = new SponsorsRepository(fastify.db)

      // Only spares storing a file for an unknown sponsor, the logo to delete is the one the swap replaces
      const current = await sponsorsRepository.findLogo(id)
      if (!current) {
        throw fastify.customErrors.notFound({ origin: 'sponsorsEdit' })
      }

      const { id: fileId, filePath } = await fastify.createFile(logo, false)
      // A failed cleanup is logged and leaves the file behind, it must not hide the error that made it necessary
      const discardNewLogo = async () => {
        try {
          await removeSponsorLogo(fastify, { id: fileId, filePath })
        } catch (error) {
          request.log.error({ err: error }, 'Could not delete the new logo')
        }
      }

      let replaced: SponsorLogoHolder | null
      try {
        replaced = await sponsorsRepository.setLogo(id, fileId)
      } catch (error) {
        await discardNewLogo()
        throw error
      }
      if (!replaced) {
        // the sponsor was deleted meanwhile
        await discardNewLogo()
        throw fastify.customErrors.notFound({ origin: 'sponsorsEdit' })
      }
      // the sponsor let go of its old logo, so that can go now
      await removeSponsorLogo(fastify, replaced.logo)

      return { logoUrl: filePath }
    },
  )
}

export default routes
