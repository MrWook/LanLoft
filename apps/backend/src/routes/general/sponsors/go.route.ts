import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { sponsorParamsSchema } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import SponsorClicksRepository from '../../../db/repository/SponsorClicks'

const REPEAT_WINDOW_MS = 60_000
// What the redirect may lead to: a stored link of another scheme (a javascript: link) is no redirect
const HTTP_PROTOCOLS: readonly string[] = ['http:', 'https:']

// The parsed link, which percent-encodes a path and punycodes a host, so a character above U+00FF cannot break the
// Location header; undefined for a link that is no http(s) URL.
const redirectTarget = (link: string | null | undefined) => {
  if (!link || !URL.canParse(link)) {
    return undefined
  }
  const url = new URL(link)
  return HTTP_PROTOCOLS.includes(url.protocol) ? url.href : undefined
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      "Count a click on the sponsor's link and redirect to it; the same visitor counts once a minute",
    tags: ['sponsors'],
    params: sponsorParamsSchema,
    response: {
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  // When a visitor's click on a sponsor counted last, by `<ip>:<sponsorId>`. It lives in memory: a restart lets one
  // repeat through, which costs nothing.
  const lastCounted = new Map<string, number>()

  // Public: the start page links to it for every visitor, guests included
  fastify.get(
    '/:id/go',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'sponsorsGo',
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const { id } = request.params
      const storedLink = await new SponsorsRepository(fastify.db).findLink(id)
      const link = redirectTarget(storedLink)
      if (!link) {
        throw fastify.customErrors.notFound({ origin: 'sponsorsGo' })
      }

      const now = Date.now()
      for (const [key, countedAt] of lastCounted) {
        if (now - countedAt >= REPEAT_WINDOW_MS) {
          lastCounted.delete(key)
        }
      }
      const key = `${request.ip}:${id}`
      if (!lastCounted.has(key)) {
        // Only a counted click blocks the next one, so a failed count does not swallow it. A sponsor deleted after the
        // read above counts nothing, but the visitor still gets the link they clicked.
        const isCounted = await new SponsorClicksRepository(fastify.db).count(
          id,
        )
        if (isCounted) {
          lastCounted.set(key, now)
        }
      }

      // A browser must not replay the redirect from its cache, or the click would go uncounted
      reply.header('Cache-Control', 'no-store')
      return reply.redirect(link, 302)
    },
  )
}

export default routes
