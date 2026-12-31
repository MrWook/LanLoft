import type { FastifyInstance } from 'fastify'
import { CHAT_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/chat/chat.schema'

// The length is counted after the trim and in characters like the column, so a padded name that fits is valid and an
// emoji counts once.
const parseRoomName = (
  fastify: FastifyInstance,
  name: string,
  origin: string,
): string => {
  const trimmed = name.trim()
  const { length } = Array.from(trimmed)
  if (length < 1 || length > CHAT_NAME_MAX_LENGTH) {
    throw fastify.customErrors.paramsInvalid({ origin })
  }
  return trimmed
}

export default parseRoomName
