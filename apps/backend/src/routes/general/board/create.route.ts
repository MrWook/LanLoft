import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createBoardPostBodySchema,
  createBoardPostPayloadSchema,
} from '@repo/shared/src/api/general/board/createBoardPost.schema'
import BoardPostsRepository, {
  isMissingBoardAuthor,
} from '../../../db/repository/BoardPosts'
import emptyToNull from './helper/emptyToNull'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Put a post on the lost and found and lending board',
    tags: ['board'],
    body: createBoardPostBodySchema,
    response: {
      200: createBoardPostPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'boardCreate',
        liveUpdateTopics: [LiveUpdateTopic.BOARD],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'boardCreate')
      let id: number
      try {
        id = await new BoardPostsRepository(fastify.db).create(userId, {
          kind: request.body.kind,
          title: request.body.title.trim(),
          body: emptyToNull(request.body.body),
          createdAt: new Date(),
        })
      } catch (error) {
        // the author was deleted after the request was authenticated
        if (isMissingBoardAuthor(error)) {
          throw fastify.customErrors.userNotFound({ origin: 'boardCreate' })
        }
        throw error
      }

      return { id }
    },
  )
}

export default routes
