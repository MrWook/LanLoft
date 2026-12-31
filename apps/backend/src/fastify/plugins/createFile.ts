import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { MultipartFile } from '@fastify/multipart'
import path from 'path'
import fs from 'fs'
import slugify from 'slugify'
import FilesRepository from '../../db/repository/Files'

export type CreateFile = (
  part: MultipartFile,
  isFile?: boolean,
) => Promise<{ id: number; filename: string; filePath: string }>

// Stored file paths are relative to the public folder, e.g. "/files/foo.png",
// so they double as the URL path below the public static route
export type ResolvePublicFile = (storedPath: string) => string

export type RemoveFile = (storedPath: string) => void

const createFilePlugin: FastifyPluginAsync = async (fastify) => {
  const resolvePublicFile: ResolvePublicFile = (storedPath) => {
    const { publicPath } = fastify.config.APP_STATIC.publicPaths
    return path.join(publicPath, storedPath)
  }

  const removeFile: RemoveFile = (storedPath) => {
    fs.rmSync(resolvePublicFile(storedPath), { force: true })
  }

  const createFile: CreateFile = async (part: MultipartFile, isFile = true) => {
    const filesRepository = new FilesRepository(fastify.db)
    const { publicPaths } = fastify.config.APP_STATIC
    const usedPath = isFile ? publicPaths.filesPath : publicPaths.imagesPath
    const filename = slugify(part.filename)
    const filePath = path.join(usedPath, filename)
    const fileAlreadyExists = fs.existsSync(filePath)
    if (fileAlreadyExists) {
      throw fastify.customErrors.fileAlreadyExists({
        origin: 'files: filesCreate',
      })
    }
    const storedPath = `/${path
      .relative(publicPaths.publicPath, filePath)
      .split(path.sep)
      .join('/')}`

    const buffer = await part.toBuffer()
    fs.writeFileSync(filePath, buffer)
    try {
      const result = await filesRepository.create({
        name: filename,
        filePath: storedPath,
      })
      return {
        id: result.id,
        filename,
        filePath: storedPath,
      }
    } catch (error) {
      removeFile(storedPath)
      throw error
    }
  }

  fastify.decorate('createFile', createFile)
  fastify.decorate('resolvePublicFile', resolvePublicFile)
  fastify.decorate('removeFile', removeFile)
}

export default fastifyPlugin(createFilePlugin)
