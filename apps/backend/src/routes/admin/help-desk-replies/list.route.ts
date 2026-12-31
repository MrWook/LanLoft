import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listHelpDeskRepliesPayloadSchema,
  listHelpDeskRepliesQuerySchema,
} from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'
import SettingsRepository from '../../../db/repository/Settings'
import { HELP_DESK_HANDLE_PERMISSION } from '../../general/help-desk/helper/canHandleTickets'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the saved answers of the help desk in one language, the party language without one',
    tags: ['help-desk'],
    querystring: listHelpDeskRepliesQuerySchema,
    response: {
      200: listHelpDeskRepliesPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  // The duty reads the list to close a request, so it needs no right to change it.
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: HELP_DESK_HANDLE_PERMISSION },
    },
    async (request) => {
      const partyLanguage = await new SettingsRepository(fastify.db).findValue(
        'language',
      )
      const language =
        request.query.language ?? (partyLanguage === 'de' ? 'de' : 'en')
      const replies = await new HelpDeskRepliesRepository(
        fastify.db,
      ).findByLanguage(language)
      return { language, replies }
    },
  )
}

export default routes
