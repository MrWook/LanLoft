import type { FastifyInstance, FastifyRequest } from 'fastify'
import BoardPostsRepository from '../../../../db/repository/BoardPosts'
import type { BoardPostsTable } from '../../../../db/schema/boardPosts'
import { auditRequest } from '../../../../services/auditLog/auditContext'
import canModerateBoard from './canModerateBoard'

// Loads the post for a change that only its owner or a moderator may make
const loadPostOf = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  id: number,
  origin: string,
): Promise<BoardPostsTable> => {
  const { user } = request
  const post = await new BoardPostsRepository(fastify.db).findById(id)
  if (!post) {
    throw fastify.customErrors.notFound({ origin })
  }

  if (post.userId !== user?.userId) {
    const isModerator = await canModerateBoard(fastify.db, user)
    if (!isModerator) {
      throw fastify.customErrors.accessDenied({ origin })
    }
    // The route belongs to the attendees, but a moderator acting on someone else's post is staff doing it.
    auditRequest(request, { targetId: id, scope: 'staff' })
  }

  return post
}

export default loadPostOf
