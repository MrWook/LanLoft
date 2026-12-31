import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import AuditLogRepository from '../../db/repository/AuditLog'
import isMissingReference from '../../db/isMissingReference'
import {
  findTargetId,
  isAudited,
  readAnswerId,
  summarizeChange,
} from '../../services/auditLog/summarizeChange'
import { readAudit, setAnswerId } from '../../services/auditLog/auditContext'

const USER_FOREIGN_KEY = 'auditLog_userId_users_id_fkey'

// Every route with a permission that writes leaves a row, see `config.audit` for the opt-in and opt-out. The insert
// starts in onResponse: a write in onSend would hold the answer back, and preHandler does not know the outcome yet.
const auditLogPlugin: FastifyPluginAsync = async (fastify) => {
  // The database is decorated after the plugins, so the repository is made on the first row.
  let repository: AuditLogRepository | undefined
  // The inserts that are still on their way, so the server can wait for them before the pool ends.
  const pending = new Set<Promise<void>>()

  // The hook of this plugin is registered before the one of the database, so it runs first when the server closes.
  fastify.addHook('onClose', async () => {
    await Promise.allSettled([...pending])
  })

  fastify.addHook('onSend', async (request, _reply, payload) => {
    const { config } = request.routeOptions
    if (isAudited(request.method, config)) {
      setAnswerId(request, readAnswerId(payload))
    }
    return payload
  })

  fastify.addHook('onResponse', async (request, reply) => {
    const { config } = request.routeOptions
    const detail = readAudit(request)
    if (!isAudited(request.method, config) && !detail?.isForced) return
    if (reply.statusCode >= 400 || !request.user) return

    const entry = {
      userId: request.user.userId as number | null,
      username: request.user.username,
      method: request.method,
      routeName: config.name,
      // An audited route always has a pattern, a concrete url would store the query string.
      url: request.routeOptions.url ?? request.url.split('?')[0],
      ...(detail?.scope !== undefined && { scope: detail.scope }),
      targetId:
        detail?.targetId !== undefined
          ? detail.targetId
          : findTargetId(request.params, detail?.answerId ?? null),
      change: summarizeChange(request.body, detail?.change),
      createdAt: new Date(),
    }
    repository ??= new AuditLogRepository(fastify.db)
    const log = repository
    const write = async () => {
      try {
        await log.create(entry)
      } catch (error) {
        if (!isMissingReference(error, USER_FOREIGN_KEY)) throw error
        // The user is gone already, e.g. an admin who deleted their own account: the row is kept without the user and
        // the name moves into the change.
        await log.create({
          ...entry,
          userId: null,
          change: summarizeChange(request.body, {
            ...detail?.change,
            deletedUser: entry.username,
          }),
        })
      }
    }
    // Not awaited: a slow database must never hold a request's lifecycle, and a failed row never reaches the client.
    const insert = write()
      .catch((error: unknown) => {
        fastify.log.error({ err: error }, 'could not write the audit log')
      })
      .finally(() => {
        pending.delete(insert)
      })
    pending.add(insert)
  })
}

export default fastifyPlugin(auditLogPlugin)
