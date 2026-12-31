import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { removeDownloadsParamsSchema } from '@repo/shared/src/api/general/downloads/removeDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import { goRateLimit } from './helper/downloadRateLimit'

// What the redirect may lead to: a stored link of another scheme (a javascript: link) is no redirect, and a file: or
// UNC link stays a plain link that the page offers for copying.
const REDIRECT_PROTOCOLS: readonly string[] = ['http:', 'https:', 'steam:']

// The parsed link, which percent-encodes a path and punycodes a host, so a character above U+00FF cannot break the
// Location header; undefined for a link that may not be redirected to.
const redirectTarget = (link: string | null) => {
  if (!link || !URL.canParse(link)) {
    return undefined
  }
  const url = new URL(link)
  return REDIRECT_PROTOCOLS.includes(url.protocol) ? url.href : undefined
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Count the fetch of a download that is a link and redirect to it',
    tags: ['downloads'],
    params: removeDownloadsParamsSchema,
    response: {
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  // Public: the downloads page is open to guests
  fastify.get(
    '/:id/go',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'downloadsGo',
        rateLimit: goRateLimit,
      },
    },
    async (request, reply) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)
      const download = await downloadsRepository.findById(request.params.id)
      const link = redirectTarget(download?.url ?? null)
      if (!download || !link) {
        throw fastify.customErrors.notFound({ origin: 'downloadsGo' })
      }

      // A link checker or an unfurler only asks with HEAD
      if (request.method !== 'HEAD') {
        await downloadsRepository.countFetch(download.id)
      }

      // A browser must not replay the redirect from its cache, or the fetch would go uncounted
      reply.header('Cache-Control', 'no-store')
      return reply.redirect(link, 302)
    },
  )
}

export default routes
