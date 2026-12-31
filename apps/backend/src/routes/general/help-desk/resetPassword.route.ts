import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { resetPasswordPayloadSchema } from '@repo/shared/src/api/general/helpDesk/resetPassword.schema'
import {
  HelpDeskCategory,
  helpDeskTicketParamsSchema,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import { EnvironmentKey } from '../../../fastify/plugins/env'
import effectivePermissions from '../../../fastify/plugins/authenticate/effectivePermissions'
import { passwordChangedNow } from '../../../fastify/plugins/authenticate/passwordChangedAt'
import { auditRequest } from '../../../services/auditLog/auditContext'
import generatePassword from '../../../services/users/generatePassword'
import { HELP_DESK_HANDLE_PERMISSION } from './helper/canHandleTickets'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const ORIGIN = 'helpDeskResetPassword'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set a new password for the user of a claimed forgotten-password ticket and close it',
    tags: ['help-desk'],
    params: helpDeskTicketParamsSchema,
    response: {
      200: resetPasswordPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/:id/reset-password',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: HELP_DESK_HANDLE_PERMISSION,
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
      },
    },
    async (request) => {
      const caller = requireRequestUser(fastify, request, ORIGIN)
      const { userId } = caller
      const tickets = new HelpDeskTicketsRepository(fastify.db)
      const ticket = await tickets.findById(request.params.id)
      if (!ticket) {
        throw fastify.customErrors.notFound({ origin: ORIGIN })
      }
      if (
        ticket.closedAt !== null ||
        ticket.category !== HelpDeskCategory.PASSWORD ||
        ticket.userId === null ||
        ticket.claimedByUserId !== userId
      ) {
        throw fastify.customErrors.passwordResetInvalid({ origin: ORIGIN })
      }

      const users = new UsersRepository(fastify.db)
      const target = await users.findById(ticket.userId)
      if (!target) {
        throw fastify.customErrors.passwordResetInvalid({ origin: ORIGIN })
      }

      // A password reset is a takeover of the account, so the caller must hold everything the account holds, else a
      // helper could climb to a group above their own.
      const callerPermissions = await effectivePermissions(fastify.db, caller)
      if (callerPermissions !== 'all') {
        // A super account holds everything, so no list of names can cover it.
        let targetPermissions: readonly string[] | null = null
        if (!target.isSuper) {
          targetPermissions = await new PermissionsRepository(
            fastify.db,
          ).findHeldRouteNames(target.permissionGroupId)
        }
        const isSubset =
          targetPermissions?.every((name) => callerPermissions.has(name)) ===
          true
        if (!isSubset) {
          throw fastify.customErrors.passwordResetForbidden({ origin: ORIGIN })
        }
      }

      // The close locks the ticket, so of two resets at once only one gets past it and the other gets no password. It
      // checks the claimer again under the lock, as the ticket may have been released or taken over since it was read,
      // and only then is a password generated.
      const now = new Date()
      const closed = await tickets.close(ticket.id, now, null, {
        claimedBy: userId,
      })
      if (closed === null) {
        throw fastify.customErrors.passwordResetInvalid({ origin: ORIGIN })
      }

      // A password that was never stored must not be shown, and the ticket goes back to its claimer, so the request
      // isn't gone from the queue. An account deleted meanwhile takes its ticket with it.
      const password = generatePassword()
      let updated: Awaited<ReturnType<UsersRepository['update']>>
      try {
        const hash = await bcrypt.hash(
          password,
          fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
        )
        updated = await users.update(target.id, {
          password: hash,
          mustChangePassword: true,
          // Ends the sessions of the user, who is logged in on a device they may have lost.
          passwordChangedAt: passwordChangedNow(target.passwordChangedAt),
        })
      } catch (error) {
        await tickets.reopen(ticket.id, userId)
        throw error
      }
      if (updated === null) {
        await tickets.reopen(ticket.id, userId)
        throw fastify.customErrors.passwordResetInvalid({ origin: ORIGIN })
      }
      fastify.liveUpdates.closeUser(target.id)

      // The password stays out of the audit, which staff read later.
      auditRequest(request, {
        targetId: target.id,
        scope: 'staff',
        change: { ticketId: ticket.id, action: 'passwordReset' },
      })

      return { password }
    },
  )
}

export default routes
