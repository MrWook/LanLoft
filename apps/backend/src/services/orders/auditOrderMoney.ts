import type { FastifyBaseLogger, FastifyRequest } from 'fastify'
import type { OrderMoney } from '../../db/repository/Orders'
import { auditRequest } from '../auditLog/auditContext'

// Records in the audit log what a cancel, a rejection or a delete did with the order's money, which the request alone
// does not tell: the order's user, total and payment method, and the refund of its charge on the balance with the
// balance before and after. A change the route records as well goes along. A refund skipped because the order's user
// was deleted leaves money on no balance, which the log warns about, as nobody would learn it otherwise.
export const auditOrderMoney = (
  request: FastifyRequest,
  log: FastifyBaseLogger,
  money: OrderMoney,
  change: Readonly<Record<string, unknown>> = {},
): void => {
  auditRequest(request, {
    targetId: money.orderId,
    change: {
      ...change,
      userId: money.userId,
      total: money.total,
      paymentMethod: money.paymentMethod,
      refund: money.refund,
      ...(money.cashToHandBack > 0
        ? { cashToHandBack: money.cashToHandBack }
        : {}),
    },
  })
  if (money.refund.status === 'skipped') {
    log.warn(
      { orderId: money.orderId, amount: money.refund.amount },
      'The order was charged on the balance of a deleted user, so its refund was skipped',
    )
  }
}
