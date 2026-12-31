import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { MultipartFile } from '@fastify/multipart'
import {
  createDownloadsBodySchema,
  createDownloadsPayloadSchema,
} from '@repo/shared/src/api/general/downloads/createDownloads.schema'
import {
  DOWNLOAD_CHECKSUM_PATTERN,
  isAllowedDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'
import isDuplicateEntry from '../../../db/isDuplicateEntry'

const NAME_INDEX = 'downloads_name_unique'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create downloads entry',
    tags: ['downloads'],
    body: createDownloadsBodySchema,
    response: {
      200: createDownloadsPayloadSchema,
      400: { $ref: 'HttpError' },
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
      const filesRepository = new FilesRepository(fastify.db)
      const name = request.body.name.value.trim()
      const downloadNameTaken = () =>
        fastify.customErrors.downloadNameTaken({ origin: 'downloadsCreate' })

      const downloadSourceInvalid = () =>
        fastify.customErrors.downloadSourceInvalid({
          origin: 'downloadsCreate',
        })

      // an empty field of the form counts as not given
      const url = request.body.url?.value.trim() ?? ''
      const typedSize = request.body.size?.value.trim() ?? ''
      const typedChecksum = request.body.checksum?.value.trim() ?? ''
      const file = request.body.file as MultipartFile | undefined
      // exactly one of file and url, checked before anything is stored
      if (Boolean(file) === (url !== '')) {
        throw downloadSourceInvalid()
      }
      // a typed size or checksum belongs to a link, a file gets both computed and must not have them dropped silently
      if (file && (typedSize !== '' || typedChecksum !== '')) {
        throw downloadSourceInvalid()
      }
      if (url !== '' && !isAllowedDownloadUrl(url)) {
        throw downloadSourceInvalid()
      }
      if (typedSize !== '' && !/^\d+$/.test(typedSize)) {
        throw downloadSourceInvalid()
      }
      if (
        typedChecksum !== '' &&
        !DOWNLOAD_CHECKSUM_PATTERN.test(typedChecksum)
      ) {
        throw downloadSourceInvalid()
      }
      const linkChecksum =
        typedChecksum === '' ? null : typedChecksum.toLowerCase()
      const linkSize = typedSize === '' ? null : Number(typedSize)
      if (linkSize !== null && !Number.isSafeInteger(linkSize)) {
        throw downloadSourceInvalid()
      }

      // before the files are stored, the insert below still catches a download of the same name created meanwhile
      const existing = await downloadsRepository.findByName(name)
      if (existing) {
        throw downloadNameTaken()
      }

      const image = request.body.image as MultipartFile
      // A step that fails takes the files stored before it along, as they would block the next try of the same file.
      // A failed cleanup is logged and leaves the file behind, it must not hide the error that made it necessary
      const storedFiles: { id: number; filePath: string }[] = []
      const removeStoredFiles = async () => {
        for (const storedFile of storedFiles) {
          try {
            await filesRepository.remove(storedFile.id)
            await fastify.removeFile(storedFile.filePath)
          } catch (error) {
            request.log.error({ err: error }, 'Could not delete a stored file')
          }
        }
      }

      try {
        // the size and checksum of a file are computed while storing it
        const storedFile = file ? await fastify.createFile(file) : null
        if (storedFile) {
          storedFiles.push(storedFile)
        }
        const storedImage = await fastify.createFile(image, false)
        storedFiles.push(storedImage)
        // an empty field of the form counts as no description
        const description = request.body.description?.value.trim() ?? ''

        const result = await downloadsRepository.create({
          fileId: storedFile?.id ?? null,
          imageId: storedImage.id,
          name,
          description: description === '' ? null : description,
          url: storedFile ? null : url,
          size: storedFile ? storedFile.size : linkSize,
          checksum: storedFile
            ? storedFile.checksum.toLowerCase()
            : linkChecksum,
        })
        return {
          ...result,
          filename: storedFile?.filename ?? null,
          imageName: storedImage.filename,
        }
      } catch (error) {
        await removeStoredFiles()
        if (isDuplicateEntry(error, NAME_INDEX)) {
          throw downloadNameTaken()
        }
        throw error
      }
    },
  )
}

export default routes
