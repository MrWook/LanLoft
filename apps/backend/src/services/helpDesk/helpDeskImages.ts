import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import type { MultipartFile } from '@fastify/multipart'
import { HELP_DESK_IMAGE_MAX_BYTES } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import FilesRepository from '../../db/repository/Files'

// The folder of the pictures below the uploads, which the static route does not serve (it ignores dot folders).
const STORED_FOLDER = '/.private/help-desk'

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
])
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff])
const SNIFFED_BYTES = 12

// The name of the client decides nothing here: a file that calls itself .png may hold anything, so the type comes from
// the first bytes.
const sniffExtension = (head: Buffer): '.png' | '.jpg' | '.webp' | null => {
  if (head.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return '.png'
  }
  if (head.subarray(0, JPEG_SIGNATURE.length).equals(JPEG_SIGNATURE)) {
    return '.jpg'
  }
  if (
    head.subarray(0, 4).toString('latin1') === 'RIFF' &&
    head.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return '.webp'
  }
  return null
}

const readHead = async (filePath: string): Promise<Buffer> => {
  const handle = await fs.open(filePath, 'r')
  try {
    const head = Buffer.alloc(SNIFFED_BYTES)
    const { bytesRead } = await handle.read(head, 0, SNIFFED_BYTES, 0)
    return head.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

export const isMultipartFile = (value: unknown): value is MultipartFile =>
  typeof value === 'object' &&
  value !== null &&
  'filename' in value &&
  'mimetype' in value &&
  'file' in value

// The multipart plugin streamed the part into the incoming folder, which the global limit lets grow to 8 GiB, so the
// limit of a picture is checked on the file. The file moves out of the incoming folder only once it passed, so a
// refused picture is removed with the request.
export const storeHelpDeskImage = async (
  fastify: FastifyInstance,
  part: MultipartFile,
): Promise<{ fileId: number; path: string }> => {
  const received = fastify.receivedUploadPath(part)
  if (received === undefined) {
    throw new Error('The picture was not received by the upload plugin')
  }
  const { size } = await fs.stat(received)
  if (size > HELP_DESK_IMAGE_MAX_BYTES) {
    throw fastify.customErrors.helpDeskImageTooLarge({
      origin: 'helpDeskImage',
    })
  }
  const extension = sniffExtension(await readHead(received))
  if (extension === null) {
    throw fastify.customErrors.orderImageType({ origin: 'helpDeskImage' })
  }

  const name = `${randomUUID()}${extension}`
  const storedPath = `${STORED_FOLDER}/${name}`
  const { helpDeskPath } = fastify.config.APP_STATIC.uploadPaths
  await fs.mkdir(helpDeskPath, { recursive: true })
  await fs.rename(received, path.join(helpDeskPath, name))
  try {
    const file = await new FilesRepository(fastify.db).create({
      name,
      filePath: storedPath,
    })
    return { fileId: file.id, path: storedPath }
  } catch (error) {
    await fastify.removeFile(storedPath)
    throw error
  }
}

// A file that is gone already is no reason to stop, and a failure is logged: the rows are committed, so a file that
// stays behind is only an orphan. The archive removes the images of the screen's panels with it too, so the message
// names no help desk.
export const removeHelpDeskImages = async (
  fastify: FastifyInstance,
  paths: readonly string[],
): Promise<void> => {
  for (const storedPath of paths) {
    try {
      await fastify.removeFile(storedPath)
    } catch (error) {
      fastify.log.error({ err: error }, 'Could not delete a stored picture')
    }
  }
}
