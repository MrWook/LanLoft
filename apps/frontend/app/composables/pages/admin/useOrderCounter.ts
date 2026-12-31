import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  CounterOpenBody,
  CounterOpenPayload,
  RemoveOrderPayload,
  RemoveOrderQuery,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import type { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import type {
  BalanceAccount,
  BalanceAccountDetails,
  BookBalanceBody,
  CardOwnerPayload,
  SellBody,
  SellPayload,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'

type EmptyPayload = typeof emptyResponseTypebox

// The counter: the balances and cards of the attendees, and the sales on the spot
export default function useOrderCounter() {
  const apiBasePath = '/admin/orders/balance'
  // An error keeps the message of its code, e.g. that the card belongs to someone else
  const messagePath = 'pages.ordersAdmin.messages'

  const apiAccounts = async () => {
    return await useApiCall<BalanceAccount[]>(apiBasePath, {})
  }

  // The reader types the uid in whatever notation the card has, e.g. with colons, so it is one segment of the path
  const apiCardOwner = async (uid: string) => {
    return await useApiCall<CardOwnerPayload>(
      `${apiBasePath}/cards/${encodeURIComponent(uid)}`,
      {},
    )
  }

  // The account with the newest page of the bookings, or the page older than `before`
  const apiAccount = async (userId: number, before?: number) => {
    return await useApiCall<BalanceAccountDetails>(`${apiBasePath}/${userId}`, {
      ...(before !== undefined && { query: { before } }),
    })
  }

  // The card replaces the one the user had
  const apiLinkCard = async (userId: number, uid: string) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${userId}/card`,
      { method: 'put', body: { uid } },
      `${messagePath}.save`,
    )
  }

  const apiUnlinkCard = async (userId: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${userId}/card`,
      { method: 'delete' },
      `${messagePath}.delete`,
    )
  }

  // The counter takes cash in or hands it back, in cents. The answer is the balance after it.
  const apiBook = async (
    userId: number,
    kind: BookBalanceBody['kind'],
    amount: number,
  ) => {
    const body: BookBalanceBody = { kind, amount }
    return await useApiCall<{ balance: number }>(
      `${apiBasePath}/${userId}/transactions`,
      { method: 'post', body },
      `${messagePath}.save`,
    )
  }

  // An order that is done and paid at once, charged to the balance of the card when the method is a balance one
  // The counter confirms a sale in a snackbar of its own, which offers the undo, so this path has no success text and
  // the error keeps the message of its code
  const apiSell = async (body: SellBody) => {
    return await useApiCall<SellPayload>(
      '/admin/orders/sales',
      { method: 'post', body },
      `${messagePath}.sell`,
    )
  }

  // A sale undone at once is deleted with the remove of an order, its items back on the shelf
  // onGone hears of a sale that no longer exists (another till or the orders page removed it), so the counter drops an
  // undo that can never succeed; the toast still says why.
  const apiUndoSale = async (id: number, onGone?: () => void) => {
    const query: RemoveOrderQuery = { restock: true }
    // The cash of a manual payment goes back at once, the staff is still facing whoever paid it, so the answer's
    // cashToHandBack needs no message of its own
    return await useApiCall<RemoveOrderPayload>(
      `/admin/orders/${id}`,
      { method: 'delete', query },
      `${messagePath}.undoSale`,
      (code) => {
        if (code === 'notFound') {
          onGone?.()
        }
        return false
      },
    )
  }

  // The counter closes the shop with a reason and the time it expects to reopen, or opens it again. No success toast:
  // the switch shows the new state, and an error keeps the message of its code (e.g. a reopening in the past).
  const apiSetOpen = async (body: CounterOpenBody) => {
    return await useApiCall<CounterOpenPayload>(
      '/admin/orders/counter/open',
      { method: 'put', body },
      `${messagePath}.shop`,
    )
  }

  // Every button follows the permission of its own route: looking up cards and accounts, changing them, selling
  const $permissions = usePermissions()
  const isAllowedToView = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersBalanceView')
  })
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersBalanceEdit')
  })
  const isAllowedToSell = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersAdminSell')
  })
  // undoing a sale deletes its order
  const isAllowedToUndoSale = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersAdminRemove')
  })

  return {
    apiAccounts,
    apiCardOwner,
    apiAccount,
    apiLinkCard,
    apiUnlinkCard,
    apiBook,
    apiSell,
    apiUndoSale,
    apiSetOpen,
    isAllowedToView,
    isAllowedToEdit,
    isAllowedToSell,
    isAllowedToUndoSale,
  }
}
