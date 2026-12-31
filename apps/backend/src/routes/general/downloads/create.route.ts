import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import DownloadsRepository from '../../../db/repository/Downloads'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create downloads entry',
    tags: ['downloads'],
    body: Type.Object({
      file: Type.Ref('#multipartSharedSchema', {
        isFile: true,
      }),
      image: Type.Ref('#multipartSharedSchema', {
        isFile: true,
      }),
      name: Type.Object({
        value: Type.String(),
      }),
    }),
    response: {
      200: Type.Object({
        id: Type.Number(),
        name: Type.String(),
        fileName: Type.String(),
        imageName: Type.String(),
      }),
      404: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }

  fastify.post(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'downloadsCreate' } },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      const file = request.body.file as MultipartFile
      const image = request.body.image as MultipartFile
      const fileId = await fastify.createFile(file)
      const imageId = await fastify.createFile(image, false)

      const result = await downloadsRepository.create({
        fileId,
        imageId,
        name: request.body.name.value,
      })
      return {
        ...result,
        fileName: file.filename,
        imageName: image.filename,
      }
    },
  )
}

export default routes
