import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { MultipartFile } from '@fastify/multipart'
import {
  editDownloadsBodySchema,
  editDownloadsParamsSchema,
  editDownloadsPayloadSchema,
} from '@repo/shared/src/api/general/downloads/editDownloads.schema'
import DownloadsRepository, {
  type DownloadFiles,
} from '../../../db/repository/Downloads'
import type { DownloadsTableNew } from '../../../db/schema/independent/downloads'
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
    description:
      'Edit a downloads entry, a new file or image replaces the old one, which is deleted',
    tags: ['downloads'],
    params: editDownloadsParamsSchema,
    body: editDownloadsBodySchema,
    response: {
      200: editDownloadsPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }

  fastify.put(
    '/:id',
    {
      schema,
      onRequest: checkUploadSpace,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsEdit',
        liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
      },
    },
    async (request) => {
      const { id } = request.params
      const downloadsRepository = new DownloadsRepository(fastify.db)
      const filesRepository = new FilesRepository(fastify.db)
      const name = request.body.name.value.trim()
      const downloadNameTaken = () =>
        fastify.customErrors.downloadNameTaken({ origin: 'downloadsEdit' })
      const downloadSourceInvalid = () =>
        fastify.customErrors.downloadSourceInvalid({ origin: 'downloadsEdit' })
      const notFound = () =>
        fastify.customErrors.notFound({ origin: 'downloadsEdit' })

      const file = request.body.file as MultipartFile | undefined
      const image = request.body.image as MultipartFile | undefined
      const source = readDownloadSource(request.body, Boolean(file))
      // a loose file of the agent is published with the create only, so a form that names one is refused
      if (!source || source.agentFile) {
        throw downloadSourceInvalid()
      }
      // Served from the public folder like the other images, so a zip or an svg is refused before anything is stored
      if (image && !isCatalogImage(image)) {
        throw fastify.customErrors.orderImageType({
          origin: 'downloadsEdit',
        })
      }

      // The form is a full save, so a missing categoryId, gameName or isMustHave resets it.
      const placement = readDownloadPlacement(request.body)
      const missingPlacement = await findMissingPlacement(fastify.db, placement)
      if (missingPlacement === 'category') {
        throw fastify.customErrors.downloadCategoryInvalid({
          origin: 'downloadsEdit',
        })
      }
      if (missingPlacement === 'game') {
        throw fastify.customErrors.downloadGameInvalid({
          origin: 'downloadsEdit',
        })
      }

      // Only spares storing files for an unknown download, the files to delete are the ones the edit replaces
      const current = await downloadsRepository.findById(id)
      if (!current) {
        throw notFound()
      }
      // without a new file and a url, the download keeps its file or its loose file, so a link has to name its url again
      if (
        !file &&
        source.url === null &&
        current.fileId === null &&
        current.agentFileName === null
      ) {
        throw downloadSourceInvalid()
      }
      const holder = await downloadsRepository.findByName(name)
      if (holder && holder.id !== id) {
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

      let replaced: DownloadFiles | null
      const data: Partial<DownloadsTableNew> = { name, ...placement }
      try {
        // the size and checksum of a file are computed while storing it
        const storedFile = await (file ? fastify.createFile(file) : null)
        if (storedFile) {
          storedFiles.push(storedFile)
          data.fileId = storedFile.id
          data.url = null
          data.size = storedFile.size
          data.checksum = storedFile.checksum.toLowerCase()
          data.agentFileName = null
          data.agentFileSize = null
        } else if (source.url !== null) {
          data.fileId = null
          data.url = source.url
          data.size = source.size
          data.checksum = source.checksum
          data.agentFileName = null
          data.agentFileSize = null
        }
        if (image) {
          const storedImage = await fastify.createFile(image, false)
          storedFiles.push(storedImage)
          data.imageId = storedImage.id
        }
        // an empty field of the form counts as no description
        const description = request.body.description?.value.trim() ?? ''
        data.description = description === '' ? null : description

        replaced = await downloadsRepository.edit(id, data)
      } catch (error) {
        await removeStoredFiles()
        if (isDuplicateEntry(error, NAME_INDEX)) {
          throw downloadNameTaken()
        }
        // The category or the game was deleted after the check above, so the foreign key refuses the save.
        const vanished = findVanishedPlacement(error)
        if (vanished === 'category') {
          throw fastify.customErrors.downloadCategoryInvalid({
            origin: 'downloadsEdit',
          })
        }
        if (vanished === 'game') {
          throw fastify.customErrors.downloadGameInvalid({
            origin: 'downloadsEdit',
          })
        }
        throw error
      }
      if (!replaced) {
        // the download was deleted meanwhile
        await removeStoredFiles()
        throw notFound()
      }

      // The download let go of these files, so they can go now. The file comes first, so a failed delete leaves the
      // row that names it; a failure is logged only, as the edit itself is saved.
      const released = [
        ...(data.fileId !== undefined && replaced.fileId !== data.fileId
          ? [{ id: replaced.fileId, filePath: replaced.filePath }]
          : []),
        ...(data.imageId !== undefined
          ? [{ id: replaced.imageId, filePath: replaced.imagePath }]
          : []),
      ]
      for (const { id: releasedId, filePath } of released) {
        if (releasedId === null) {
          continue
        }
        try {
          if (filePath) {
            await fastify.removeFile(filePath)
          }
          await filesRepository.remove(releasedId)
        } catch (error) {
          request.log.error(
            { err: error },
            'Could not delete a replaced download file',
          )
        }
      }

      return { id, name }
    },
  )
}

export default routes
