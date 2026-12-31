import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { agentDownloadReportBodySchema } from '@repo/shared/src/api/general/downloads/agent/agentDownloadReport.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  agentTokenPreHandler,
  sentAgentToken,
} from '../../../gaming/game-server/agent/helper/checkAgentToken'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Take the state of the download agent',
    tags: ['downloads'],
    body: agentDownloadReportBodySchema,
    response: {
      204: { type: 'null' },
      401: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/report',
    {
      schema,
      preHandler: agentTokenPreHandler(fastify),
      config: {
        isPermissionNeeded: false,
        name: 'downloadsAgentReport',
        rateLimit: { max: 60, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      // The report is the heartbeat of an agent that has no poll role, and it is refused when the admin replaced the
      // token since the preHandler checked it.
      const isTouched = await fastify.gameServerPoll.touchAgent(
        sentAgentToken(request) ?? '',
      )
      if (!isTouched) {
        throw fastify.customErrors.agentTokenInvalid()
      }
      const isChanged = fastify.downloadAgent.receive(request.body)
      if (isChanged) {
        fastify.liveUpdates.publish([LiveUpdateTopic.DOWNLOADS])
      }
      return reply.code(204).send()
    },
  )
}

export default routes
