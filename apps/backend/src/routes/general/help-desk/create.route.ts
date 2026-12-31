import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  HELP_DESK_IMAGE_MAX_BYTES,
  HELP_DESK_MAX_OPEN_PER_USER,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import {
  createHelpDeskTicketFormSchema,
  createHelpDeskTicketPayloadSchema,
} from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import FilesRepository from '../../../db/repository/Files'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import SeatingRepository from '../../../db/repository/Seating'
import UsersRepository from '../../../db/repository/Users'
import {
  isMultipartFile,
  removeHelpDeskImages,
  storeHelpDeskImage,
} from '../../../services/helpDesk/helpDeskImages'
import isCatalogImage from '../../admin/orders/catalog/helper/isCatalogImage'
import { NotificationKey } from '../../../services/notifications/messages'
import findHelpDeskRecipients from './helper/findHelpDeskRecipients'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import checkUploadSpace from '../../../fastify/hooks/checkUploadSpace'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Ask the orga on duty for help, which sends them a notification',
    tags: ['help-desk'],
    body: createHelpDeskTicketFormSchema,
    response: {
      200: createHelpDeskTicketPayloadSchema,
      400: { $ref: 'HttpError' },
      413: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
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
        name: 'helpDeskCreate',
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
        // The plugin stops the stream of a picture at the limit, instead of at the global 8 GiB that an attendee must
        // not be able to fill the disk with.
        multipartOptions: {
          limits: { fileSize: HELP_DESK_IMAGE_MAX_BYTES, files: 1 },
        },
        // Every ticket pings the duty, and closing one frees a slot of the open limit, so open and close cycles would
        // flood their phones. The authentication hook runs before the one of the limit, so the user is known here.
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            `help-desk-${request.user?.userId.toString() ?? request.ip}`,
        },
      },
      // The plugin's error for a picture over the limit becomes the one of the help desk, which the frontend words.
      errorHandler: (error, request, reply) => {
        if (error.code === 'FST_REQ_FILE_TOO_LARGE') {
          reply.send(
            fastify.customErrors.helpDeskImageTooLarge({
              origin: 'helpDeskCreate',
            }),
          )
          return
        }
        fastify.errorHandler(error, request, reply)
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'helpDeskCreate')
      const tickets = new HelpDeskTicketsRepository(fastify.db)

      // Two requests at once can both pass this check. That is acceptable, since the limit only guards against spam.
      const openCount = await tickets.countUnclosedByUser(userId)
      if (openCount >= HELP_DESK_MAX_OPEN_PER_USER) {
        throw fastify.customErrors.helpDeskTooManyOpen({
          origin: 'helpDeskCreate',
        })
      }

      const text = request.body.text.value.trim()
      const { image } = request.body
      // The type is checked before anything is stored; the bytes are checked when the picture is stored.
      if (image !== undefined && !isMultipartFile(image)) {
        throw fastify.customErrors.paramsInvalid({ origin: 'helpDeskCreate' })
      }
      if (image !== undefined && !isCatalogImage(image)) {
        throw fastify.customErrors.orderImageType({ origin: 'helpDeskCreate' })
      }
      const seat = await new SeatingRepository(fastify.db).findSeatLabelOf(
        userId,
      )
      const now = new Date()
      const stored = await (image === undefined
        ? null
        : storeHelpDeskImage(fastify, image))
      let id: number
      try {
        id = await tickets.create({
          userId,
          category: request.body.category.value,
          text,
          seatLabel: seat,
          imageFileId: stored?.fileId ?? null,
          createdAt: now,
        })
      } catch (error) {
        // A picture without a ticket would stay on the disk for good, so it goes with the failed insert. A failed
        // cleanup is logged, it must not hide the error that made it necessary.
        if (stored !== null) {
          try {
            await new FilesRepository(fastify.db).remove(stored.fileId)
          } catch (cleanupError) {
            request.log.error(
              { err: cleanupError },
              'Could not delete the file row of a help desk picture',
            )
          }
          await removeHelpDeskImages(fastify, [stored.path])
        }
        throw error
      }

      const asker = await new UsersRepository(fastify.db).findById(userId)
      const recipients = await findHelpDeskRecipients(fastify.db, now, userId)
      const displayName = asker?.nickname ?? asker?.username ?? ''
      if (recipients.length > 0) {
        await fastify.notifier.notify(
          recipients,
          seat === null
            ? NotificationKey.HELP_DESK_REQUEST_NO_SEAT
            : NotificationKey.HELP_DESK_REQUEST,
          { displayName, seat: seat ?? '', text },
          userId,
        )
      }

      return { id }
    },
  )
}

export default routes
