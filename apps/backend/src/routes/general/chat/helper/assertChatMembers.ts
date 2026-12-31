import type { FastifyInstance } from 'fastify'
import AttendeesRepository from '../../../../db/repository/Attendees'
import ChatBlocksRepository from '../../../../db/repository/chat/ChatBlocks'
import PermissionsRepository from '../../../../db/repository/Permissions'

// A user may be written to only while they are an attendee who may list the chat and haven't blocked the writer. Every
// failure looks like a missing user, so a request can't tell a blocker from a stranger. The writer is no candidate:
// the routes add them themselves.
const assertChatMembers = async (
  fastify: FastifyInstance,
  writerId: number,
  candidateIds: readonly number[],
): Promise<void> => {
  const ids = [...new Set(candidateIds)].filter((id) => id !== writerId)
  if (!ids.length) {
    return
  }

  const attendees = await new AttendeesRepository(fastify.db).findAll()
  const attendeeIds = new Set(attendees.map((attendee) => attendee.id))
  if (!ids.every((id) => attendeeIds.has(id))) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  const holderIds = await new PermissionsRepository(fastify.db).findHolderIds(
    ids,
    'chatList',
  )
  if (!ids.every((id) => holderIds.includes(id))) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  const blockerIds = await new ChatBlocksRepository(fastify.db).findBlockersOf(
    writerId,
    ids,
  )
  if (blockerIds.length) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }
}

export default assertChatMembers
