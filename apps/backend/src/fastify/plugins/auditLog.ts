import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import AuditLogRepository from '../../db/repository/AuditLog'
import isMissingReference from '../../db/isMissingReference'
import { DELETED_USERNAME } from '../../db/repository/Users'
import {
  findTargetId,
  isAudited,
  readAnswerId,
  summarizeChange,
} from '../../services/auditLog/summarizeChange'
import {
  readAudit,
  readViewAsGroupId,
  setAnswerId,
} from '../../services/auditLog/auditContext'

const USER_FOREIGN_KEY = 'auditLog_userId_users_id_fkey'
const VIEW_AS_FOREIGN_KEY = 'auditLog_viewAsGroupId_permissionGroups_id_fkey'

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
      userId: detail?.isWithoutUserId
        ? null
        : (request.user.userId as number | null),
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
      change: summarizeChange(
        request.body,
        detail?.change,
        config.auditSecretKeys,
      ),
      viewAsGroupId:
        detail?.viewAsGroupId !== undefined
          ? detail.viewAsGroupId
          : readViewAsGroupId(request),
      createdAt: new Date(),
    }
    repository ??= new AuditLogRepository(fastify.db)
    const log = repository
    const write = async (row: typeof entry): Promise<void> => {
      try {
        await log.create(row)
      } catch (error) {
        if (isMissingReference(error, VIEW_AS_FOREIGN_KEY)) {
          // The group was deleted between the request and the insert: the row is kept without the view, as the
          // foreign key would have set it to null a moment later.
          await write({ ...row, viewAsGroupId: null })
          return
        }
        if (!isMissingReference(error, USER_FOREIGN_KEY)) throw error
        // The user is gone already, e.g. an admin who deleted their own account: the row is kept without the user. A
        // staff row keeps the name, moved into the change, while an attendee row is anonymised like the rows
        // `Users.remove` cleared a moment before, so it doesn't bring back what the removal wiped.
        const scope = detail?.scope ?? (await log.findScope(entry.routeName))
        await log.create(
          scope === 'attendee'
            ? {
                ...row,
                scope,
                userId: null,
                username: DELETED_USERNAME,
                change: null,
              }
            : {
                ...row,
                scope,
                userId: null,
                change: summarizeChange(
                  request.body,
                  {
                    ...detail?.change,
                    deletedUser: entry.username,
                  },
                  config.auditSecretKeys,
                ),
              },
        )
      }
    }
    // Not awaited: a slow database must never hold a request's lifecycle, and a failed row never reaches the client.
    const insert = write(entry)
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
