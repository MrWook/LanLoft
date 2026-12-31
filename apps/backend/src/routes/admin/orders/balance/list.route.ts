import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { balanceAccountsPayloadSchema } from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import BalanceRepository from '../../../../db/repository/Balance'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List every user with the card and the balance',
    tags: ['orders'],
    response: {
      200: balanceAccountsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersBalanceView' },
    },
    async () => await new BalanceRepository(fastify.db).findAccounts(),
  )
}

export default routes
