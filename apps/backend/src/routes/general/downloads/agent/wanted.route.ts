import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { agentWantedPayloadSchema } from '@repo/shared/src/api/general/downloads/agent/agentWanted.schema'
import agentFetchName from '../helper/agentFetchName'
import DownloadsRepository from '../../../../db/repository/Downloads'
import { agentTokenPreHandler } from '../../../gaming/game-server/agent/helper/checkAgentToken'

// Only a link the agent can fetch over http is wanted; steam://, file:// and shares stay on the page alone.
const isHttpUrl = (url: string) => {
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the downloads the download agent keeps in the LAN',
    tags: ['downloads'],
    response: {
      200: agentWantedPayloadSchema,
      401: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/wanted',
    {
      schema,
      preHandler: agentTokenPreHandler(fastify),
      config: {
        isPermissionNeeded: false,
        name: 'downloadsAgentWanted',
        rateLimit: { max: 60, timeWindow: '1 minute' },
      },
    },
    async (request) => {
      const downloads = await new DownloadsRepository(fastify.db).findAll()
      // The upload is fetched from the public file route, so the agent needs no login; the origin is the one the agent
      // reached the backend by.
      const origin = `${request.protocol}://${request.host}`
      return downloads.flatMap((download) => {
        // a download of the agent itself is a file the agent has already, so there is nothing to fetch
        if (download.agentFileName !== null) {
          return []
        }
        if (download.fileId !== null && download.filename) {
          return [
            {
              downloadId: download.id,
              name: agentFetchName(download),
              size: download.size,
              checksum: download.checksum,
              source: `${origin}/api/files/${encodeURIComponent(download.filename)}`,
            },
          ]
        }
        if (download.url !== null && isHttpUrl(download.url)) {
          return [
            {
              downloadId: download.id,
              name: agentFetchName(download),
              size: download.size,
              checksum: download.checksum,
              source: download.url,
            },
          ]
        }
        return []
      })
    },
  )
}

export default routes
