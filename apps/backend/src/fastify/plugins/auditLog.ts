import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import AuditLogRepository from '../../db/repository/AuditLog'
import {
  findTargetId,
  isAudited,
  readAnswerId,
  summarizeChange,
} from '../../services/auditLog/summarizeChange'
import { readAudit, setAnswerId } from '../../services/auditLog/auditContext'

// Every route with a permission that writes leaves a row, see `config.audit` for the opt-in and opt-out. The insert
// starts in onResponse: a write in onSend would hold the answer back, and preHandler does not know the outcome yet.
const auditLogPlugin: FastifyPluginAsync = async (fastify) => {
  // The database is decorated after the plugins, so the repository is made on the first row.
  let repository: AuditLogRepository | undefined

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
      userId: request.user.userId,
      username: request.user.username,
      method: request.method,
      routeName: config.name,
      url: request.routeOptions.url ?? request.url,
      ...(detail?.scope !== undefined && { scope: detail.scope }),
      targetId:
        detail?.targetId !== undefined
          ? detail.targetId
          : findTargetId(request.params, detail?.answerId ?? null),
      change: summarizeChange(request.body, detail?.change),
      createdAt: new Date(),
    }
    repository ??= new AuditLogRepository(fastify.db)
    // Not awaited: a slow database must never hold a request's lifecycle, and a failed row never reaches the client.
    void repository.create(entry).catch((error: unknown) => {
      fastify.log.error({ err: error }, 'could not write the audit log')
    })
  })
}

export default fastifyPlugin(auditLogPlugin)
