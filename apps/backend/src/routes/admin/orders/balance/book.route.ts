import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import {
  type BookBalanceBody,
  balancePayloadSchema,
  balanceUserParamsSchema,
  bookBalanceBodySchema,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import { auditRequest } from '../../../../services/auditLog/auditContext'
import BalanceRepository from '../../../../db/repository/Balance'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'
import requireRequestUser from '../../../gaming/tournaments/helper/requireRequestUser'

// Only a top-up and a payout are booked by hand: a payment and a refund come with an order
const BOOKED_KINDS: Record<
  BookBalanceBody['kind'],
  BalanceTransactionKind.TOP_UP | BalanceTransactionKind.PAYOUT
> = {
  topUp: BalanceTransactionKind.TOP_UP,
  payout: BalanceTransactionKind.PAYOUT,
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Book a top-up or a payout on the balance of the user, answers the new balance',
    tags: ['orders'],
    params: balanceUserParamsSchema,
    body: bookBalanceBodySchema,
    response: {
      200: balancePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:userId/transactions',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersBalanceEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      // the transaction records the staff user who booked it
      const user = requireRequestUser(fastify, request, 'ordersBalanceEdit')

      try {
        const balance = await new BalanceRepository(fastify.db).book(
          request.params.userId,
          BOOKED_KINDS[request.body.kind],
          request.body.amount,
          user.userId,
          new Date(),
        )
        // The body only says the amount, the log also needs what the balance was before.
        const signedAmount =
          request.body.kind === 'payout'
            ? -request.body.amount
            : request.body.amount
        auditRequest(request, {
          change: { balance: { from: balance - signedAmount, to: balance } },
        })
        return { balance }
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersBalanceEdit')
      }
    },
  )
}

export default routes
