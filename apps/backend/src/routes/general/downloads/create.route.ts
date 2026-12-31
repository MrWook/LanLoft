import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { MultipartFile } from '@fastify/multipart'
import {
  createDownloadsBodySchema,
  createDownloadsPayloadSchema,
} from '@repo/shared/src/api/general/downloads/createDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import isCatalogImage from '../../admin/orders/catalog/helper/isCatalogImage'
import readDownloadSource from './helper/readDownloadSource'
import {
  findMissingPlacement,
  findVanishedPlacement,
  readDownloadPlacement,
} from './helper/readDownloadPlacement'
import checkUploadSpace from '../../../fastify/hooks/checkUploadSpace'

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
      507: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }

  fastify.post(
    '',
    {
      schema,
      onRequest: checkUploadSpace,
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

      const file = request.body.file as MultipartFile | undefined
      // exactly one of file, url and a loose file of the agent, checked before anything is stored
      const source = readDownloadSource(request.body, Boolean(file))
      if (!source || (!file && source.url === null && !source.agentFile)) {
        throw downloadSourceInvalid()
      }
      const { agentFile } = source
      // The agent's last report is the only proof the file is there, and it may be gone by the time the form is sent
      if (
        agentFile &&
        !fastify.downloadAgent
          .looseFiles()
          .some(
            (loose) =>
              loose.name === agentFile.name && loose.size === agentFile.size,
          )
      ) {
        throw fastify.customErrors.downloadAgentFileMissing({
          origin: 'downloadsCreate',
        })
      }

      const image = request.body.image as MultipartFile
      // Served from the public folder like the other images, so a zip or an svg is refused before anything is stored
      if (!isCatalogImage(image)) {
        throw fastify.customErrors.orderImageType({
          origin: 'downloadsCreate',
        })
      }

      // checked before the files are stored
      const placement = readDownloadPlacement(request.body)
      const missingPlacement = await findMissingPlacement(fastify.db, placement)
      if (missingPlacement === 'category') {
        throw fastify.customErrors.downloadCategoryInvalid({
          origin: 'downloadsCreate',
        })
      }
      if (missingPlacement === 'game') {
        throw fastify.customErrors.downloadGameInvalid({
          origin: 'downloadsCreate',
        })
      }

      // before the files are stored, the insert below still catches a download of the same name created meanwhile
      const existing = await downloadsRepository.findByName(name)
      if (existing) {
        throw downloadNameTaken()
      }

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
        const storedFile = await (file ? fastify.createFile(file) : null)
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
          url: source.url,
          size: storedFile ? storedFile.size : source.size,
          checksum: storedFile
            ? storedFile.checksum.toLowerCase()
            : source.checksum,
          agentFileName: agentFile?.name ?? null,
          agentFileSize: agentFile?.size ?? null,
          ...placement,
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
        // The category or the game was deleted after the check above, so the foreign key refuses the save.
        const vanished = findVanishedPlacement(error)
        if (vanished === 'category') {
          throw fastify.customErrors.downloadCategoryInvalid({
            origin: 'downloadsCreate',
          })
        }
        if (vanished === 'game') {
          throw fastify.customErrors.downloadGameInvalid({
            origin: 'downloadsCreate',
          })
        }
        throw error
      }
    },
  )
}

export default routes
