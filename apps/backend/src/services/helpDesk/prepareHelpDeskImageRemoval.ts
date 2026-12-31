import type { FastifyInstance } from 'fastify'
import HelpDeskTicketsRepository from '../../db/repository/HelpDeskTickets'
import type { Executor } from '../../db/repository/chat/ChatConversations'
import { removeHelpDeskImages } from './helpDeskImages'

// The pictures of the tickets of a user that is deleted. `remove` runs in the transaction of the delete, which takes
// the file rows with it and keeps their paths; `removeFiles` deletes the files once that transaction committed, so a
// refused delete leaves the pictures.
const prepareHelpDeskImageRemoval = (
  fastify: FastifyInstance,
  userId: number,
) => {
  let paths: string[] = []
  return {
    remove: async (executor: Executor): Promise<void> => {
      paths = await new HelpDeskTicketsRepository(
        fastify.db,
      ).removeImageFilesOfUser(userId, executor)
    },
    removeFiles: async (): Promise<void> => {
      await removeHelpDeskImages(fastify, paths)
    },
  }
}

export default prepareHelpDeskImageRemoval
