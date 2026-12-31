import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'

enum FileBodyType {
  FILE_NAME = 'fileName',
  IMAGE_NAME = 'imageName',
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  // const schema = {
  //   description: 'Create downloads entry',
  //   tags: ['downloads'],
  //   body: Type.Object({
  //     language: Type.String(),
  //     text: Type.String(),
  //   }),
  //   response: {
  //     200: Type.Object({
  //       id: Type.Number(),
  //     }),
  //     404: { $ref: 'HttpError' },
  //   },
  // }

  fastify.post<{ Body: { name: string } }>(
    '/downloads',
    { config: { isPermissionNeeded: true, name: 'downloadsCreate' } },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)
      const filesRepository = new FilesRepository(fastify.db)

      const files = request.files()
      let fileId
      let imageId
      // eslint-disable-next-line no-restricted-syntax
      for await (const part of files) {
        if (
          !Object.values(FileBodyType).includes(part.fieldname as FileBodyType)
        ) {
          // eslint-disable-next-line no-continue
          continue
        }
        const createdFileId = await fastify.createFile(part)
        if (part.fieldname === FileBodyType.FILE_NAME) {
          fileId = createdFileId
        }
        if (part.fieldname === FileBodyType.IMAGE_NAME) {
          imageId = createdFileId
        }
      }

      if (!fileId || !imageId) {
        if (fileId) {
          await filesRepository.remove(fileId)
        }
        if (imageId) {
          await filesRepository.remove(imageId)
        }
        throw fastify.customErrors.paramsInvalid({
          origin: 'downloads: create',
          ids: {
            fileId,
            imageId,
          },
        })
      }

      return await downloadsRepository.create({
        fileId,
        imageId,
        name: request.body.name,
      })
    },
  )
}

export default routes
