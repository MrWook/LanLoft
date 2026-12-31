import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { agentStatusPayloadSchema } from '@repo/shared/src/api/general/downloads/agent/agentStatus.schema'
import DownloadsRepository from '../../../../db/repository/Downloads'
import heldOf from '../helper/agentHeldOf'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The state of the download agent: whether it answers, its disk and the files it holds',
    tags: ['downloads'],
    response: {
      200: agentStatusPayloadSchema,
    },
  }

  fastify.get(
    '/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsEdit',
      },
    },
    async () => {
      const downloads = await new DownloadsRepository(fastify.db).findAll()
      // An offline agent's last report is stale, so it counts for nothing then, and so does a report no round renewed
      // while the poll role alone kept the heartbeat fresh.
      const isOnline =
        fastify.gameServerPoll.isAgentOnline() &&
        fastify.downloadAgent.isReporting()
      const refused = isOnline
        ? downloads
            .filter((download) => {
              const status = fastify.downloadAgent.statusOf(
                download.id,
                heldOf(download),
              )?.status
              return status === 'failed' || status === 'noSpace'
            })
            .map((download) => download.id)
        : []
      return {
        online: isOnline,
        roles: fastify.downloadAgent.roles(),
        publicUrl: fastify.downloadAgent.publicUrl,
        freeBytes: isOnline ? fastify.downloadAgent.freeBytes() : null,
        looseFiles: isOnline ? [...fastify.downloadAgent.looseFiles()] : [],
        refused,
      }
    },
  )
}

export default routes
