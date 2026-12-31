import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { MultipartFile } from '@fastify/multipart'
import { randomUUID } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import path from 'path'
import fs from 'fs'
import slugify from 'slugify'
import FilesRepository from '../../db/repository/Files'
import isDuplicateEntry from '../../db/isDuplicateEntry'
import hashFile from '../../services/files/hashFile'
import { BACKUP_SNAPSHOT_PREFIX } from '../../services/backup/transientUploadEntries'

export interface StoredFile {
  id: number
  filename: string
  filePath: string
}

// Only a file gets its size and checksum, a download offers both; an image is never hashed, as nothing shows them.
export interface CreateFile {
  (
    part: MultipartFile,
    isFile?: true,
  ): Promise<StoredFile & { size: number; checksum: string }>
  (part: MultipartFile, isFile: false): Promise<StoredFile>
}

// The onFile of the multipart plugin: streams an uploaded file into the incoming folder while the request arrives, so
// a file never sits in memory as a whole
export type ReceiveUpload = (
  request: FastifyRequest,
  part: MultipartFile,
) => Promise<void>

// Where the received file of a part lies, for a route that reads an upload in place instead of storing it; it stays
// there until the request is answered
export type ReceivedUploadPath = (part: MultipartFile) => string | undefined

// Stored file paths are relative to the upload folder, e.g. "/files/foo.png",
// so they double as the URL path below the public static route
export type ResolvePublicFile = (storedPath: string) => string

// Asynchronous, as a large download would hold every other request for the time of the unlink
export type RemoveFile = (storedPath: string) => Promise<void>

// the received file of a part, and the received files of a request that the cleanup deletes once it answered
const receivedFiles = new WeakMap<MultipartFile, string>()
const requestFiles = new WeakMap<FastifyRequest, string[]>()

const FILES_NAME_INDEX = 'files_name_unique'
// the length of the varchar(191) columns files.name and files.filePath
const FILE_PATH_MAX_LENGTH = 191

// Cuts a name to the given length and keeps its extension, which the download and the image type depend on. slugify
// leaves only ASCII, so the characters are the bytes.
const cutFilename = (filename: string, maxLength: number) => {
  if (filename.length <= maxLength) return filename
  const extension = path.extname(filename)
  if (extension.length >= maxLength) return filename.slice(0, maxLength)
  const base = filename
    .slice(0, maxLength - extension.length)
    .replace(/-+$/, '')
  return `${base}${extension}`
}

// How often a renamed upload tries another suffix, a clash of 8 random hex characters is already unlikely
const NAME_ATTEMPTS = 5

// The name with a random suffix before its extension, cut so that the suffix fits
const withRandomSuffix = (filename: string, maxLength: number) => {
  const suffix = `-${randomUUID().slice(0, 8)}`
  const cut = cutFilename(filename, maxLength - suffix.length)
  const extension = path.extname(cut)
  return `${cut.slice(0, cut.length - extension.length)}${suffix}${extension}`
}

const createFilePlugin: FastifyPluginAsync = async (fastify) => {
  const { uploadPaths } = fastify.config.APP_STATIC
  await fs.promises.mkdir(uploadPaths.filesPath, { recursive: true })
  await fs.promises.mkdir(uploadPaths.imagesPath, { recursive: true })
  await fs.promises.mkdir(uploadPaths.helpDeskPath, { recursive: true })
  // what is left in there belongs to requests of a process that is gone
  await fs.promises.rm(uploadPaths.incomingPath, {
    recursive: true,
    force: true,
  })
  await fs.promises.mkdir(uploadPaths.incomingPath, { recursive: true })
  // A backup's snapshot of the uploads outlives only a process that died while writing it, and its hard links would
  // keep the space of files removed since.
  const leftSnapshots = (
    await fs.promises.readdir(uploadPaths.uploadPath)
  ).filter((name) => name.startsWith(BACKUP_SNAPSHOT_PREFIX))
  for (const name of leftSnapshots) {
    await fs.promises.rm(path.join(uploadPaths.uploadPath, name), {
      recursive: true,
      force: true,
    })
  }

  const resolvePublicFile: ResolvePublicFile = (storedPath) =>
    path.join(uploadPaths.uploadPath, storedPath)

  const removeFile: RemoveFile = async (storedPath) => {
    await fs.promises.rm(resolvePublicFile(storedPath), { force: true })
  }

  const receiveUpload: ReceiveUpload = async (request, part) => {
    const incomingFile = path.join(uploadPaths.incomingPath, randomUUID())
    requestFiles.set(request, [
      ...(requestFiles.get(request) ?? []),
      incomingFile,
    ])
    await pipeline(
      part.file,
      fs.createWriteStream(incomingFile, { flags: 'wx' }),
    )
    // the stream ends early once the file exceeds the size limit
    if (part.file.truncated) {
      throw new fastify.multipartErrors.RequestFileTooLargeError()
    }
    receivedFiles.set(part, incomingFile)
  }

  const removeReceivedFiles = async (request: FastifyRequest) => {
    const files = requestFiles.get(request) ?? []
    requestFiles.delete(request)
    await Promise.all(
      files.map((file) => fs.promises.rm(file, { force: true })),
    )
  }
  // The parser writes every file to disk before the body schema runs, so only a route that declares multipart in its
  // `schema.consumes` takes one, and any other route refuses it before a byte is read, e.g. an anonymous login
  // that would otherwise fill the disk with a few large parallel requests
  fastify.addHook('onRequest', async (request) => {
    // isMultipart() is only set by the parser, which runs after this hook
    if (
      /^\s*multipart\//i.test(request.headers['content-type'] ?? '') &&
      !request.routeOptions.schema?.consumes?.includes('multipart/form-data')
    ) {
      throw fastify.httpErrors.unsupportedMediaType()
    }
  })

  // createFile moved the files it took, the rest was not used, e.g. as the request failed its validation
  fastify.addHook('onResponse', removeReceivedFiles)
  fastify.addHook('onRequestAbort', removeReceivedFiles)

  async function createFile(
    part: MultipartFile,
    isFile?: true,
  ): Promise<StoredFile & { size: number; checksum: string }>
  async function createFile(
    part: MultipartFile,
    isFile: false,
  ): Promise<StoredFile>
  async function createFile(
    part: MultipartFile,
    isFile = true,
  ): Promise<StoredFile & Partial<{ size: number; checksum: string }>> {
    const receivedFile = receivedFiles.get(part)
    if (!receivedFile) {
      throw new Error(`The file ${part.filename} was not received`)
    }
    const filesRepository = new FilesRepository(fastify.db)
    const usedPath = isFile ? uploadPaths.filesPath : uploadPaths.imagesPath
    const folder = `/${path
      .relative(uploadPaths.uploadPath, usedPath)
      .split(path.sep)
      .join('/')}/`
    // The static route ignores dotfiles, so a leading dot goes. A name of symbols or dots is left empty, and a name
    // that was only an extension (".png") is left without one, both get a random name, the latter with the extension
    const slug = slugify(part.filename)
    const withoutDots = slug.replace(/^\.+/, '')
    const isOnlyExtension = withoutDots !== slug && !withoutDots.includes('.')
    const safeName =
      withoutDots === ''
        ? randomUUID()
        : isOnlyExtension
          ? `${randomUUID()}.${withoutDots}`
          : withoutDots
    // the stored path holds the folder as well, so the name gets what the column leaves of it
    const uploadedName = cutFilename(
      safeName,
      FILE_PATH_MAX_LENGTH - folder.length,
    )

    // Claims the name on disk and in the files table, null when either holds it already. The empty file claims the
    // name in one step, so two uploads of the same name can't overwrite each other, and the row comes before the
    // received file is moved, so a taken name leaves the upload where it is for the next name
    const claimName = async (filename: string) => {
      const storedPath = `${folder}${filename}`
      try {
        await fs.promises.writeFile(path.join(usedPath, filename), '', {
          flag: 'wx',
        })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
          return null
        }
        throw error
      }
      try {
        const { id } = await filesRepository.create({
          name: filename,
          filePath: storedPath,
        })
        return { id, filename, filePath: storedPath }
      } catch (error) {
        await removeFile(storedPath)
        // the name is unique across both folders, so a file can't take the name of an image
        if (isDuplicateEntry(error, FILES_NAME_INDEX)) {
          return null
        }
        throw error
      }
    }

    // The name of a download file is what attendees download, so a taken one is refused. An image's name is never
    // shown, so it always gets a random suffix: its path never serves another picture, not even once it was deleted
    // and a logo.png uploaded again, so the browser may keep it for good (see uploadHeaders.ts)
    const suffixedName = () =>
      withRandomSuffix(uploadedName, FILE_PATH_MAX_LENGTH - folder.length)
    let claimed = await claimName(isFile ? uploadedName : suffixedName())
    for (
      let attempt = 0;
      !claimed && !isFile && attempt < NAME_ATTEMPTS;
      attempt++
    ) {
      claimed = await claimName(suffixedName())
    }
    if (!claimed) {
      throw fastify.customErrors.fileAlreadyExists({
        origin: 'createFile',
      })
    }

    // the rename puts the received file in place of the empty one
    const filePath = path.join(usedPath, claimed.filename)
    try {
      await fs.promises.rename(receivedFile, filePath)
      receivedFiles.delete(part)
      const hash = await (isFile ? hashFile(filePath) : {})
      return { ...claimed, ...hash }
    } catch (error) {
      await removeFile(claimed.filePath)
      await filesRepository.remove(claimed.id)
      throw error
    }
  }

  fastify.decorate('createFile', createFile)
  fastify.decorate('receiveUpload', receiveUpload)
  fastify.decorate('receivedUploadPath', (part: MultipartFile) =>
    receivedFiles.get(part),
  )
  fastify.decorate('resolvePublicFile', resolvePublicFile)
  fastify.decorate('removeFile', removeFile)
}

export default fastifyPlugin(createFilePlugin)
