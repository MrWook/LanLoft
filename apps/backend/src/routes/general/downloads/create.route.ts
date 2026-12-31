import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { MultipartFile } from '@fastify/multipart'
import {
  createDownloadsBodySchema,
  createDownloadsPayloadSchema,
} from '@repo/shared/src/api/general/downloads/createDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create downloads entry',
    tags: ['downloads'],
    body: createDownloadsBodySchema,
    response: {
      200: createDownloadsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsCreate',
        liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
      },
    },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      const file = request.body.file as MultipartFile
      const image = request.body.image as MultipartFile
      const { id: fileId, filename: fileFileName } =
        await fastify.createFile(file)
      const { id: imageId, filename: fileImageName } = await fastify.createFile(
        image,
        false,
      )
      // an empty field of the form counts as no description
      const description = request.body.description?.value.trim() ?? ''

      const result = await downloadsRepository.create({
        fileId,
        imageId,
        name: request.body.name.value,
        description: description === '' ? null : description,
      })
      return {
        ...result,
        filename: fileFileName,
        imageName: fileImageName,
      }
    },
  )
}

export default routes
