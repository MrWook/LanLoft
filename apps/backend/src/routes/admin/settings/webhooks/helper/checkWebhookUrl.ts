import type { FastifyInstance } from 'fastify'
import assertPublicAddress from '../../../../../services/webhooks/assertPublicAddress'

// Refuses a URL that is not https with a host, one with a user name or password (fetch refuses to send it and quotes
// the URL, password and all, in its error), and one whose host resolves into a private network. A host that does not
// resolve at all is refused the same way, since the sender could not reach it either.
const checkWebhookUrl = async (
  fastify: FastifyInstance,
  url: string,
  origin: string,
): Promise<void> => {
  const parsed = URL.parse(url)
  if (parsed?.protocol !== 'https:' || parsed.hostname === '') {
    throw fastify.customErrors.webhookUrlNotHttps({ origin })
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw fastify.customErrors.webhookUrlCredentials({ origin })
  }
  try {
    await assertPublicAddress(parsed.hostname)
  } catch {
    throw fastify.customErrors.webhookUrlNotPublic({ origin })
  }
}

export default checkWebhookUrl
