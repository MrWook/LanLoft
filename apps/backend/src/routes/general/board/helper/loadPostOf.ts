import type { FastifyInstance } from 'fastify'
import BoardPostsRepository from '../../../../db/repository/BoardPosts'
import type { BoardPostsTable } from '../../../../db/schema/boardPosts'
import canModerateBoard, { type RequestUser } from './canModerateBoard'

// Loads the post for a change that only its owner or a moderator may make
const loadPostOf = async (
  fastify: FastifyInstance,
  user: RequestUser,
  id: number,
  origin: string,
): Promise<BoardPostsTable> => {
  const post = await new BoardPostsRepository(fastify.db).findById(id)
  if (!post) {
    throw fastify.customErrors.notFound({ origin })
  }

  if (
    post.userId !== user?.userId &&
    !(await canModerateBoard(fastify.db, user))
  ) {
    throw fastify.customErrors.accessDenied({ origin })
  }

  return post
}

export default loadPostOf
