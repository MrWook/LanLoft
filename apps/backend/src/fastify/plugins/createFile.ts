import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { MultipartFile } from '@fastify/multipart'
import path from 'path'
import fs from 'fs'
import FilesRepository from '../../db/repository/Files'

export type CreateFile = (
  part: MultipartFile,
  isFile?: boolean,
) => Promise<number>

const customErrorsPlugin: FastifyPluginAsync = async (fastify) => {
  const createFile: CreateFile = async (part: MultipartFile, isFile = true) => {
    const filesRepository = new FilesRepository(fastify.db)
    const { publicPaths } = fastify.config.APP_STATIC
    const usedPath = isFile ? publicPaths.filesPath : publicPaths.imagesPath
    const filePath = path.join(usedPath, part.filename)
    const fileAlreadyExists = fs.existsSync(filePath)
    if (fileAlreadyExists) {
      throw fastify.customErrors.fileAlreadyExists({
        origin: 'files: filesCreate',
      })
    }
    const result = await filesRepository.create({
      name: part.filename,
      filePath: filePath.split('/public')[1],
    })
    const buffer = await part.toBuffer()
    fs.writeFileSync(filePath, buffer)

    return result.id
  }

  fastify.decorate('createFile', createFile)
}

export default fastifyPlugin(customErrorsPlugin)
