import fs from 'fs'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listDownloadsPayloadSchema,
  listDownloadsQuerySchema,
} from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import agentFetchName from './helper/agentFetchName'
import holdsPermission from '../../../fastify/plugins/authenticate/holdsPermission'
import heldOf from './helper/agentHeldOf'

// The report's schema already limits the address to http(s), but a link on the page is no place to rely on one check.
const readLanBase = (publicUrl: string | null): string | null => {
  if (publicUrl === null) {
    return null
  }
  try {
    const { protocol } = new URL(publicUrl)
    return protocol === 'http:' || protocol === 'https:'
      ? publicUrl.replace(/\/+$/, '')
      : null
  } catch {
    return null
  }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List downloads',
    tags: ['downloads'],
    querystring: listDownloadsQuerySchema,
    response: {
      200: listDownloadsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  // in bytes, null when the file is missing on the disk
  const getFileSize = async (filePath: string | null) => {
    if (!filePath) {
      return null
    }
    try {
      const stats = await fs.promises.stat(fastify.resolvePublicFile(filePath))
      return stats.isFile() ? stats.size : null
    } catch {
      return null
    }
  }

  // The link to the agent's copy, only while the agent answers, its downloads role still reports (the poll role keeps
  // the heartbeat fresh without it) and it has the file whole: a fetched download when its
  // report says ready, a loose file while the agent still lists it.
  const getLanUrl = (
    download: Awaited<ReturnType<DownloadsRepository['findAll']>>[number],
  ) => {
    const publicUrl = readLanBase(fastify.downloadAgent.publicUrl)
    if (
      publicUrl === null ||
      !fastify.gameServerPoll.isAgentOnline() ||
      !fastify.downloadAgent.isReporting()
    ) {
      return null
    }
    const isAgentFile = download.agentFileName !== null
    const isReady = isAgentFile
      ? fastify.downloadAgent
          .looseFiles()
          .some((loose) => loose.name === download.agentFileName)
      : fastify.downloadAgent.statusOf(download.id, heldOf(download))
          ?.status === 'ready'
    if (!isReady) {
      return null
    }
    // the agent serves a loose file from the top of its folder, and a fetched download under the id of its download
    if (download.agentFileName !== null) {
      return `${publicUrl}/files/${encodeURIComponent(download.agentFileName)}`
    }
    return `${publicUrl}/files/${download.id}/${encodeURIComponent(agentFetchName(download))}`
  }

  // a download of the agent itself is no fetch, so it has no progress
  const getLanStatus = (
    download: Awaited<ReturnType<DownloadsRepository['findAll']>>[number],
  ) => {
    const reported =
      download.agentFileName === null
        ? fastify.downloadAgent.statusOf(download.id, heldOf(download))
        : null
    if (!reported) {
      return null
    }
    if (reported.status === 'ready') {
      return { status: reported.status, percent: 100 }
    }
    const { size } = download
    return {
      status: reported.status,
      percent:
        size !== null && size > 0
          ? Math.min(100, Math.floor((reported.bytes / size) * 100))
          : null,
    }
  }

  fastify.get(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'downloadsList',
      },
    },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      // The counts are for the editors; everyone else gets null, not 0, so the list does not hint at them
      const canSeeCounts = await holdsPermission(
        fastify,
        request,
        'downloadsEdit',
      )
      const downloads = await downloadsRepository.findAll(
        request.query.gameName,
      )
      return await Promise.all(
        downloads.map(async (download) => {
          // a download of the agent itself has no upload, its size is the one the agent reported
          const uploadSize = await getFileSize(download.filePath)
          return {
            ...download,
            fetchCount: canSeeCounts ? download.fetchCount : null,
            fileSize:
              download.agentFileName === null
                ? uploadSize
                : download.agentFileSize,
            isAgentFile: download.agentFileName !== null,
            lanUrl: getLanUrl(download),
            lanStatus: getLanStatus(download),
          }
        }),
      )
    },
  )
}

export default routes
