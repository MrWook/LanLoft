import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { MultipartFile } from '@fastify/multipart'
import path from 'path'
import fs from 'fs'
import { pipeline } from 'node:stream/promises'
import FilesRepository from '../db/repository/Files'

export type CreateFile = (part: MultipartFile) => Promise<number>

const customErrorsPlugin: FastifyPluginAsync = async (fastify) => {
  const createFile: CreateFile = async (part: MultipartFile) => {
    const filesRepository = new FilesRepository(fastify.db)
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
    await pipeline(part.file, fs.createWriteStream(filePath))

    return result.id
  }

  fastify.decorate('createFile', createFile)
}

export default fastifyPlugin(customErrorsPlugin)
