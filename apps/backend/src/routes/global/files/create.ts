import { pipeline } from 'node:stream/promises'
import fs from 'fs'
import path from 'path'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import FilesRepository from '../../../db/repository/Files'

// curl -X POST -F upload=@./apps/backend/src/public/image-not-found.png http:/localhost:3000/api/files
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  // Schema doesn't seem to work correctly
  // const schema = {
  //   description: 'Create files entry',
  //   tags: ['files'],
  //   body: Type.Optional(
  //     Type.Object({
  //       upload: Type.Optional(
  //         Type.Union([
  //           Type.Object({ isFile: Type.Boolean() }),
  //           Type.Array(Type.Object({ isFile: Type.Boolean() })),
  //         ]),
  //       ),
  //     }),
  //   ),
  //   response: {
  //     404: { $ref: 'HttpError' },
  //   },
  //   consumes: ['multipart/form-data'],
  // }
  // body: Type.Optional(
  //   Type.Object({
  //     upload: Type.Optional(
  //       Type.Object({ isFile: Type.Boolean({ default: true }) }),
  //     ),
  //   }),
  // ),
  fastify.post(
    '/files',
    { config: { isPermissionNeeded: false, name: 'filesCreate' } },
    async (request) => {
      const filesRepository = new FilesRepository(fastify.db)
      const files = request.files()
      const fileIds = []
      // eslint-disable-next-line no-restricted-syntax
      for await (const part of files) {
        const { filesPath } = fastify.config.APP_STATIC.publicPaths
        const filePath = path.join(filesPath, part.filename)
        const fileAlreadyExists = fs.existsSync(filePath)
        if (fileAlreadyExists) {
          throw fastify.customErrors.fileAlreadyExists({
            origin: 'files: filesCreate',
          })
        }
        const result = await filesRepository.create({
          name: part.filename,
          filePath,
        })
        fileIds.push(result.id)
        await pipeline(part.file, fs.createWriteStream(filePath))
      }
      return fileIds
    },
  )
}

export default routes
