import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  profileDetailPayloadSchema,
  profileEditBodySchema,
} from '@repo/shared/src/api/profile/profile.schema'
import UsersRepository from '../../db/repository/Users'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profileEdit'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the profile of the logged in user',
    tags: ['Profile'],
    body: profileEditBodySchema,
    response: {
      200: profileDetailPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        // the nickname shows wherever a user's name does: the attendees, the users list, the board, the duty plan, the
        // help desk, the food runs, a linked player on the playing page, the seating plan (with the clan tag) and the
        // players of the game search
        liveUpdateTopics: [
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.BOARD,
          LiveUpdateTopic.DUTY,
          LiveUpdateTopic.HELP_DESK,
          LiveUpdateTopic.FOOD_RUNS,
          LiveUpdateTopic.PLAYING,
          LiveUpdateTopic.SEATING,
          LiveUpdateTopic.GAME_SEARCH,
        ],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const usersRepository = new UsersRepository(fastify.db)
      const result = await usersRepository.updateProfile(userId, request.body)
      if (result === 'nicknameTaken') {
        throw fastify.customErrors.nicknameTaken({ origin: ROUTE_NAME })
      }

      // the stored values, as the repository trims them and turns blanks into null
      const user = await usersRepository.findById(userId)
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }
      return {
        username: user.username,
        nickname: user.nickname,
        clanTag: user.clanTag,
        steam: user.steam,
        discord: user.discord,
        battleNet: user.battleNet,
        epic: user.epic,
      }
    },
  )
}

export default routes
