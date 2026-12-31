import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  AUDIT_LOG_PAGE_SIZE,
  listAuditLogPayloadSchema,
  listAuditLogQuerystringSchema,
} from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import AuditLogRepository from '../../../db/repository/AuditLog'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Returns a page of the audit log, newest first',
    tags: ['audit-log'],
    querystring: listAuditLogQuerystringSchema,
    response: {
      200: listAuditLogPayloadSchema,
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'auditLogList' } },
    async (request) => {
      const auditLogRepository = new AuditLogRepository(fastify.db)
      const { entries, hasMore } = await auditLogRepository.find(
        request.query,
        AUDIT_LOG_PAGE_SIZE,
      )
      // The options do not depend on the page, and finding them scans the whole table, so only the first page
      // brings them.
      const options =
        request.query.beforeId === undefined
          ? await auditLogRepository.findFilterOptions()
          : {}

      return {
        entries: entries.map((entry) => ({
          id: entry.id,
          createdAt: entry.createdAt.toISOString(),
          username: entry.username,
          method: entry.method,
          routeName: entry.routeName,
          url: entry.url,
          scope: entry.scope,
          targetId: entry.targetId,
          change: entry.change,
          viewAsGroupId: entry.viewAsGroupId,
          viewAsGroupName: entry.viewAsGroupName,
        })),
        hasMore,
        ...options,
      }
    },
  )
}

export default routes
