// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  BalanceAccount,
  BalanceAccountDetails,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  BalanceTransactionKind,
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import AdminOrderCounter from './AdminOrderCounter.vue'

const {
  apiAccounts,
  apiCardOwner,
  apiAccount,
  apiLinkCard,
  apiUnlinkCard,
  apiBook,
  apiSell,
  apiUndoSale,
  apiSetOpen,
  apiCatalog,
} = vi.hoisted(() => ({
  apiAccounts: vi.fn(),
  apiCardOwner: vi.fn(),
  apiAccount: vi.fn(),
  apiLinkCard: vi.fn(),
  apiUnlinkCard: vi.fn(),
  apiBook: vi.fn(),
  apiSell: vi.fn(),
  apiUndoSale: vi.fn(),
  apiSetOpen: vi.fn(),
  apiCatalog: vi.fn(),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/admin/useOrderCounter', async (importOriginal) => {
  const { default: useOrderCounter } =
    await importOriginal<
      typeof import('~/composables/pages/admin/useOrderCounter')
    >()
  return {
    default: () => ({
      ...useOrderCounter(),
      apiAccounts,
      apiCardOwner,
      apiAccount,
      apiLinkCard,
      apiUnlinkCard,
      apiBook,
      apiSell,
      apiUndoSale,
      apiSetOpen,
    }),
  }
})
vi.mock('~/composables/pages/general/useOrders', async (importOriginal) => {
  const { default: useOrders } =
    await importOriginal<
      typeof import('~/composables/pages/general/useOrders')
    >()
  return { default: () => ({ ...useOrders(), apiCatalog }) }
})

const accounts: BalanceAccount[] = [
  { userId: 5, username: 'anna', cardUid: 'A1B2C3D4', balance: 2000 },
  { userId: 6, username: 'ben', cardUid: null, balance: 0 },
]
const anna: BalanceAccountDetails = {
  ...accounts[0],
  transactions: [
    {
      id: 1,
      kind: BalanceTransactionKind.TOP_UP,
      amount: 2000,
      orderId: null,
      foodRunId: null,
      createdAt: '2019-11-22T12:00:00.000Z',
    },
  ],
  hasMore: false,
}
const ben: BalanceAccountDetails = {
  ...accounts[1],
  transactions: [],
  hasMore: false,
}
const detailsOf: Record<number, BalanceAccountDetails> = { 5: anna, 6: ben }

const offer: OrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: '',
      price: 250,
      listPrice: 250,
      discountId: null,
      stock: null,
      imagePath: null,
      tagIds: [],
    },
    {
      id: 2,
      name: 'Chips',
      description: '',
      price: 300,
      listPrice: 300,
      discountId: null,
      stock: 5,
      imagePath: null,
      tagIds: [],
    },
  ],
  bundles: [],
  paymentMethods: [
    { id: 1, name: 'Bar', kind: PaymentMethodKind.MANUAL },
    { id: 3, name: 'Guthaben', kind: PaymentMethodKind.BALANCE },
  ],
  discounts: [],
  serverNow: '',
}

const counter = 'pages.ordersAdmin.counter'
const canView = ['ordersBalanceView']
const canEdit = ['ordersBalanceView', 'ordersBalanceEdit']
const canSell = ['ordersBalanceView', 'ordersAdminSell']

const renderCounter = () => renderAsyncComponent(AdminOrderCounter)

const getCardInput = () =>
  within(screen.getByTestId('counter-card')).getByLabelText(`${counter}.card`)
const scan = async (uid: string) => {
  await userEvent.type(getCardInput(), `${uid}{Enter}`)
  await flushPromises()
}
const getUserPick = () =>
  screen.getByRole('combobox', { name: `${counter}.user` })
const shownUser = () =>
  getUserPick()
    .closest('.v-field')
    ?.querySelector('.v-autocomplete__selection')
    ?.textContent.trim()
const pick = async (username: string) => {
  await userEvent.click(getUserPick())
  await userEvent.click(await screen.findByRole('option', { name: username }))
  await flushPromises()
}
const account = () => within(screen.getByTestId('counter-account'))
const addToSale = async (name: string) => {
  const card = screen
    .getAllByTestId('order-offer-card')
    .find((candidate) => candidate.textContent.includes(name))
  await userEvent.click(within(card!).getByTestId('order-offer-add'))
}
const sellButton = (id: number) => screen.getByTestId(`counter-sell-${id}`)
const sellWith = async (id: number) => {
  await userEvent.click(sellButton(id))
  await flushPromises()
}

describe('AdminOrderCounter', () => {
  beforeEach(() => {
    apiAccounts.mockReset().mockResolvedValue(accounts)
    apiCardOwner.mockReset().mockResolvedValue({ userId: 5 })
    apiAccount
      .mockReset()
      .mockImplementation(async (userId: number) => detailsOf[userId] ?? null)
    apiLinkCard.mockReset().mockResolvedValue(true)
    apiUnlinkCard.mockReset().mockResolvedValue(true)
    apiBook.mockReset().mockResolvedValue({ balance: 4000 })
    apiSell.mockReset().mockResolvedValue({ id: 30, balance: 1750 })
    apiUndoSale.mockReset().mockResolvedValue({})
    apiSetOpen.mockReset().mockImplementation(async (body: object) => body)
    apiCatalog.mockReset().mockResolvedValue(offer)
  })

  describe('the shop switch', () => {
    beforeEach(() => {
      grantPermissions(...canSell)
    })

    it('should close the shop with a reason', async () => {
      await renderCounter()

      await userEvent.click(screen.getByRole('checkbox'))
      await userEvent.type(
        await screen.findByLabelText(`${counter}.shopClose.reason`),
        'Cash up',
      )
      await userEvent.click(
        screen.getByRole('button', { name: `${counter}.shopClose.save` }),
      )
      await flushPromises()

      expect(apiSetOpen).toHaveBeenCalledExactlyOnceWith({
        isClosed: true,
        reason: 'Cash up',
        reopensAt: null,
      })
      expect(screen.getByRole('checkbox')).toBeChecked()
    })

    it('should open the shop again when the switch is turned off', async () => {
      await renderCounter()
      await userEvent.click(screen.getByRole('checkbox'))
      await userEvent.click(
        await screen.findByRole('button', {
          name: `${counter}.shopClose.save`,
        }),
      )
      await flushPromises()
      apiSetOpen.mockClear()

      await userEvent.click(screen.getByRole('checkbox'))
      await flushPromises()

      expect(apiSetOpen).toHaveBeenCalledExactlyOnceWith({
        isClosed: false,
        reason: '',
        reopensAt: null,
      })
      expect(screen.getByRole('checkbox')).not.toBeChecked()
    })
  })

  describe('the card field', () => {
    beforeEach(() => {
      grantPermissions(...canView)
    })

    it('should have the focus, so the reader types into it', async () => {
      await renderCounter()

      expect(getCardInput()).toHaveFocus()
      expect(getCardInput()).toHaveAttribute('autofocus')
    })

    it('should look up the card on Enter and empty the field for the next one', async () => {
      await renderCounter()

      await scan('A1B2C3D4')

      expect(apiCardOwner).toHaveBeenCalledExactlyOnceWith('A1B2C3D4')
      expect(getCardInput()).toHaveValue('')
    })

    it('should not look up an empty field', async () => {
      await renderCounter()

      await scan('   ')

      expect(apiCardOwner).not.toHaveBeenCalled()
    })

    it('should show the account of a known card', async () => {
      await renderCounter()

      await scan('A1B2C3D4')

      expect(apiAccount).toHaveBeenCalledExactlyOnceWith(5)
      expect(account().getByTestId('widget-header-text')).toHaveTextContent(
        'anna',
      )
      expect(account().getByTestId('order-balance-amount')).toHaveTextContent(
        'currency 20',
      )
      expect(
        account().getAllByTestId('order-balance-transaction'),
      ).toHaveLength(1)
      expect(shownUser()).toBe('anna')
      // the attendee is listed already
      expect(apiAccounts).toHaveBeenCalledOnce()
    })

    it('should load the older bookings of the account shown', async () => {
      const newer = {
        ...anna.transactions[0],
        id: 2,
        createdAt: '2019-11-22T13:00:00.000Z',
      }
      apiAccount
        .mockResolvedValueOnce({
          ...anna,
          transactions: [newer],
          hasMore: true,
        })
        .mockResolvedValueOnce(anna)
      await renderCounter()
      await scan('A1B2C3D4')

      await userEvent.click(account().getByTestId('order-balance-load-more'))
      await flushPromises()

      expect(apiAccount).toHaveBeenLastCalledWith(5, 2)
      expect(
        account().getAllByTestId('order-balance-transaction'),
      ).toHaveLength(2)
      expect(
        account().queryByTestId('order-balance-load-more'),
      ).not.toBeInTheDocument()
    })

    it('should leave the older bookings of an account out of the next account picked meanwhile', async () => {
      const older = Promise.withResolvers<BalanceAccountDetails>()
      apiAccount
        .mockResolvedValueOnce({ ...anna, hasMore: true })
        .mockReturnValueOnce(older.promise)
      await renderCounter()
      await scan('A1B2C3D4')

      await userEvent.click(account().getByTestId('order-balance-load-more'))
      await pick('ben')
      older.resolve({
        ...anna,
        transactions: [{ ...anna.transactions[0], id: 99 }],
      })
      await flushPromises()

      expect(apiAccount).toHaveBeenLastCalledWith(6)
      expect(
        account().queryAllByTestId('order-balance-transaction'),
      ).toHaveLength(0)
    })

    // e.g. an attendee who signed up after the counter was opened
    it('should load the accounts again for the card of an attendee who is not listed, to show their name', async () => {
      const carla: BalanceAccountDetails = {
        userId: 7,
        username: 'carla',
        cardUid: 'C0C0C0C0',
        balance: 0,
        transactions: [],
        hasMore: false,
      }
      apiAccounts
        .mockResolvedValueOnce(accounts)
        .mockResolvedValue([...accounts, carla])
      apiCardOwner.mockResolvedValue({ userId: 7 })
      apiAccount.mockResolvedValue(carla)
      await renderCounter()

      await scan('C0C0C0C0')

      expect(apiAccounts).toHaveBeenCalledTimes(2)
      expect(account().getByTestId('widget-header-text')).toHaveTextContent(
        'carla',
      )
      expect(shownUser()).toBe('carla')
    })

    it('should keep the focus after a scan', async () => {
      await renderCounter()

      await scan('A1B2C3D4')

      expect(getCardInput()).toHaveFocus()
    })

    it('should say a card is unknown, without an account', async () => {
      apiCardOwner.mockResolvedValue({ userId: null })
      await renderCounter()

      await scan('FFFF0000')

      expect(screen.getByTestId('counter-unknown-card')).toHaveTextContent(
        `${counter}.unknownCard`,
      )
      expect(apiAccount).not.toHaveBeenCalled()
      expect(screen.queryByTestId('counter-account')).not.toBeInTheDocument()
    })

    // e.g. a reader that typed something else, or a uid that is too short: nobody can hold it, so there is nothing to
    // look up or link
    it.each(['G1G2G3G4', 'A1B', 'A1B2 C3D4!'])(
      'should say the card id %s is invalid without looking it up or offering a link',
      async (uid) => {
        grantPermissions(...canEdit)
        await renderCounter()

        await scan(uid)

        expect(screen.getByTestId('counter-invalid-card')).toHaveTextContent(
          'fetch.errors.orderCardInvalid',
        )
        expect(apiCardOwner).not.toHaveBeenCalled()
        expect(
          screen.queryByTestId('counter-unknown-card'),
        ).not.toBeInTheDocument()
        expect(screen.queryByTestId('counter-link')).not.toBeInTheDocument()
        expect(getCardInput()).toHaveValue('')
        expect(getCardInput()).toHaveFocus()
      },
    )

    it('should look up a card id in another notation', async () => {
      await renderCounter()

      await scan('a1:b2:c3:d4')

      expect(apiCardOwner).toHaveBeenCalledExactlyOnceWith('a1:b2:c3:d4')
      expect(
        screen.queryByTestId('counter-invalid-card'),
      ).not.toBeInTheDocument()
    })

    it('should drop the account of the last card when the next one is invalid', async () => {
      grantPermissions(...canSell)
      await renderCounter()
      await scan('A1B2C3D4')
      await addToSale('Cola')
      expect(sellButton(3)).toBeEnabled()

      await scan('NOT-A-CARD')

      expect(screen.queryByTestId('counter-account')).not.toBeInTheDocument()
      expect(screen.getByTestId('counter-invalid-card')).toBeInTheDocument()
      // the balance of the last card doesn't pay for whoever comes next
      expect(sellButton(3)).toBeDisabled()
    })

    it('should drop the warning once a valid card is scanned', async () => {
      await renderCounter()
      await scan('NOT-A-CARD')

      await scan('A1B2C3D4')

      expect(
        screen.queryByTestId('counter-invalid-card'),
      ).not.toBeInTheDocument()
      expect(account().getByTestId('widget-header-text')).toHaveTextContent(
        'anna',
      )
    })

    it('should drop the account of the last card when the next one is unknown', async () => {
      await renderCounter()
      await scan('A1B2C3D4')
      apiCardOwner.mockResolvedValue({ userId: null })

      await scan('FFFF0000')

      expect(screen.queryByTestId('counter-account')).not.toBeInTheDocument()
      expect(screen.getByTestId('counter-unknown-card')).toBeInTheDocument()
    })

    // the toast of the request says what went wrong, nobody else's account stays in view
    it('should show nothing when the lookup fails', async () => {
      await renderCounter()
      await scan('A1B2C3D4')
      apiCardOwner.mockResolvedValue(null)

      await scan('FFFF0000')

      expect(screen.queryByTestId('counter-account')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('counter-unknown-card'),
      ).not.toBeInTheDocument()
    })

    it('should show the account of the last scan when an earlier answer arrives late', async () => {
      let answerFirst: (value: { userId: number }) => void = () => undefined
      apiCardOwner
        .mockReturnValueOnce(
          new Promise((resolve) => {
            answerFirst = resolve
          }),
        )
        .mockResolvedValueOnce({ userId: 6 })
      await renderCounter()

      await userEvent.type(getCardInput(), 'A1B2C3D4{Enter}')
      await scan('B0B0B0B0')
      answerFirst({ userId: 5 })
      await flushPromises()

      expect(apiAccount).toHaveBeenCalledExactlyOnceWith(6)
      expect(account().getByTestId('widget-header-text')).toHaveTextContent(
        'ben',
      )
    })
  })

  describe('picking an attendee by name', () => {
    beforeEach(() => {
      grantPermissions(...canView)
    })

    it('should offer every account by name', async () => {
      await renderCounter()

      await userEvent.click(getUserPick())

      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'anna',
        'ben',
      ])
    })

    it('should show the account that was picked and give the card field the focus again', async () => {
      await renderCounter()

      await pick('ben')

      expect(apiAccount).toHaveBeenCalledExactlyOnceWith(6)
      expect(account().getByTestId('widget-header-text')).toHaveTextContent(
        'ben',
      )
      expect(getCardInput()).toHaveFocus()
    })
  })

  describe('an unknown card', () => {
    beforeEach(() => {
      apiCardOwner.mockResolvedValue({ userId: null })
    })

    it('should not offer to link it without the permission to edit balances', async () => {
      grantPermissions(...canView)
      await renderCounter()

      await scan('FFFF0000')

      expect(screen.queryByTestId('counter-link')).not.toBeInTheDocument()
    })

    it('should offer to link it with the permission to edit balances', async () => {
      grantPermissions(...canEdit)
      await renderCounter()

      await scan('FFFF0000')

      expect(screen.getByTestId('counter-link')).toHaveTextContent(
        `${counter}.link`,
      )
    })

    it('should link it to the attendee picked in the dialog and show their account', async () => {
      grantPermissions(...canSell, 'ordersBalanceEdit')
      await renderCounter()
      await scan('FFFF0000')

      await userEvent.click(screen.getByTestId('counter-link'))
      const dialog = within(await screen.findByRole('dialog'))
      expect(dialog.getByLabelText(`${counter}.card`)).toHaveValue('FFFF0000')
      await userEvent.click(
        dialog.getByRole('combobox', { name: `${counter}.user` }),
      )
      await userEvent.click(await screen.findByRole('option', { name: 'ben' }))
      apiCardOwner.mockResolvedValue({ userId: 6 })
      apiAccount.mockResolvedValue({
        ...ben,
        cardUid: 'FFFF0000',
        balance: 1000,
      })
      await userEvent.click(
        dialog.getByRole('button', { name: `${counter}.link` }),
      )
      await flushPromises()

      expect(apiLinkCard).toHaveBeenCalledExactlyOnceWith(6, 'FFFF0000')
      // the card is looked up again and now pays
      expect(apiCardOwner).toHaveBeenLastCalledWith('FFFF0000')
      expect(account().getByTestId('widget-header-text')).toHaveTextContent(
        'ben',
      )
      expect(getCardInput()).toHaveFocus()
      await addToSale('Cola')
      expect(sellButton(3)).toBeEnabled()
    })
  })

  describe('an account', () => {
    it('should offer no change without the permission to edit balances', async () => {
      grantPermissions(...canView)
      await renderCounter()

      await scan('A1B2C3D4')

      expect(account().queryByTestId('counter-top-up')).not.toBeInTheDocument()
      expect(account().queryByTestId('counter-payout')).not.toBeInTheDocument()
      expect(
        account().queryByTestId('counter-replace-card'),
      ).not.toBeInTheDocument()
      expect(
        account().queryByTestId('counter-unlink-card'),
      ).not.toBeInTheDocument()
    })

    describe('with the permission to edit balances', () => {
      beforeEach(() => {
        grantPermissions(...canEdit)
      })

      it('should offer to top up, pay out, replace and unlink the card', async () => {
        await renderCounter()

        await scan('A1B2C3D4')

        expect(account().getByTestId('counter-top-up')).toHaveTextContent(
          `${counter}.topUp`,
        )
        expect(account().getByTestId('counter-payout')).toBeEnabled()
        expect(account().getByTestId('counter-replace-card')).toHaveTextContent(
          `${counter}.replaceCard`,
        )
        expect(account().getByTestId('counter-unlink-card')).toHaveTextContent(
          `${counter}.unlinkCard`,
        )
        expect(account().queryByTestId('counter-link')).not.toBeInTheDocument()
      })

      it('should offer to link a card to an account without one, and no payout of nothing', async () => {
        await renderCounter()

        await pick('ben')

        expect(account().getByTestId('counter-link')).toBeInTheDocument()
        expect(account().getByTestId('counter-payout')).toBeDisabled()
        expect(
          account().queryByTestId('counter-unlink-card'),
        ).not.toBeInTheDocument()
      })

      // a payout of a debt has no amount the dialog could accept
      it('should offer no payout for an account in debt', async () => {
        apiAccount.mockResolvedValue({ ...anna, balance: -500 })
        await renderCounter()

        await scan('A1B2C3D4')

        expect(account().getByTestId('counter-payout')).toBeDisabled()
      })

      it('should top up 20 € and show the account again', async () => {
        await renderCounter()
        await scan('A1B2C3D4')
        apiAccount.mockResolvedValue({ ...anna, balance: 4000 })

        await userEvent.click(account().getByTestId('counter-top-up'))
        const dialog = within(await screen.findByRole('dialog'))
        await userEvent.click(dialog.getByTestId('balance-booking-preset-2000'))
        await userEvent.click(
          dialog.getByRole('button', { name: `${counter}.topUp` }),
        )
        await flushPromises()

        expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'topUp', 2000)
        expect(apiAccount).toHaveBeenCalledTimes(2)
        expect(account().getByTestId('order-balance-amount')).toHaveTextContent(
          'currency 40',
        )
        expect(getCardInput()).toHaveFocus()
      })

      // a payout that starts at the whole balance empties the account with one careless tap
      it('should pay out the whole balance only with its own button', async () => {
        await renderCounter()
        await scan('A1B2C3D4')

        await userEvent.click(account().getByTestId('counter-payout'))
        const dialog = within(await screen.findByRole('dialog'))
        expect(dialog.getByLabelText(`${counter}.amount`)).toHaveValue('')
        await userEvent.click(dialog.getByTestId('balance-booking-payout-all'))
        await userEvent.click(
          dialog.getByRole('button', { name: `${counter}.payout` }),
        )
        await flushPromises()

        expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'payout', 2000)
      })

      it('should replace the card of the account with the one scanned in the dialog', async () => {
        await renderCounter()
        await scan('A1B2C3D4')

        await userEvent.click(account().getByTestId('counter-replace-card'))
        const dialog = within(await screen.findByRole('dialog'))
        await userEvent.type(
          dialog.getByLabelText(`${counter}.card`),
          '04A22B1C{Enter}',
        )
        await flushPromises()

        expect(apiLinkCard).toHaveBeenCalledExactlyOnceWith(5, '04A22B1C')
        expect(apiAccount).toHaveBeenCalledTimes(2)
        expect(apiAccounts).toHaveBeenCalledTimes(2)
      })

      it('should unlink the card only after it was confirmed', async () => {
        await renderCounter()
        await scan('A1B2C3D4')

        await userEvent.click(account().getByTestId('counter-unlink-card'))
        const dialog = within(await screen.findByRole('dialog'))

        expect(apiUnlinkCard).not.toHaveBeenCalled()
        // names the attendee, and a card linked again undoes it
        expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
          `${counter}.unlinkConfirm`,
        )
        expect(useI18n().t).toHaveBeenCalledWith(`${counter}.unlinkConfirm`, {
          username: 'anna',
        })
        expect(
          dialog.queryByTestId('dialog-confirm-irreversible'),
        ).not.toBeInTheDocument()

        await userEvent.click(
          dialog.getByRole('button', { name: `${counter}.unlinkCard` }),
        )
        await flushPromises()

        expect(apiUnlinkCard).toHaveBeenCalledExactlyOnceWith(5)
        expect(apiAccount).toHaveBeenCalledTimes(2)
        expect(getCardInput()).toHaveFocus()
      })

      it('should not unlink the card when the confirmation is dismissed', async () => {
        await renderCounter()
        await scan('A1B2C3D4')

        await userEvent.click(account().getByTestId('counter-unlink-card'))
        const dialog = within(await screen.findByRole('dialog'))
        await userEvent.click(
          dialog.getByRole('button', { name: 'form.cancel' }),
        )

        expect(apiUnlinkCard).not.toHaveBeenCalled()
      })
    })
  })

  describe('a sale', () => {
    it('should not be offered without the permission to sell', async () => {
      grantPermissions(...canEdit)

      await renderCounter()

      expect(screen.queryByTestId('counter-sale')).not.toBeInTheDocument()
      expect(apiCatalog).not.toHaveBeenCalled()
    })

    describe('with the permission to sell', () => {
      beforeEach(() => {
        grantPermissions(...canSell)
      })

      it('should offer what the shop offers', async () => {
        await renderCounter()

        expect(screen.getByTestId('counter-sale')).toHaveTextContent(
          `${counter}.sale`,
        )
        expect(screen.getAllByTestId('order-offer-card')).toHaveLength(2)
      })

      it('should mark a discounted item as the shop does', async () => {
        apiCatalog.mockResolvedValue({
          ...offer,
          items: [{ ...offer.items[0], price: 200, discountId: 4 }],
          discounts: [
            {
              id: 4,
              name: 'Happy hour',
              kind: DiscountKind.PERCENT,
              value: 20,
              startsAt: '2000-01-01T00:00:00.000Z',
              endsAt: '2100-01-01T00:00:00.000Z',
              dailyFrom: null,
              dailyUntil: null,
              isActive: true,
              targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
            },
          ],
        })

        await renderCounter()

        expect(screen.getByTestId('order-offer-price')).toHaveTextContent(
          'currency 2',
        )
        expect(screen.getByTestId('order-offer-list-price')).toHaveTextContent(
          'currency 2.5',
        )
        expect(screen.getByTestId('order-offer-discount')).toHaveTextContent(
          'Happy hour',
        )
      })

      it('should show no tags on the cards of the counter', async () => {
        apiCatalog.mockResolvedValue({
          ...offer,
          items: offer.items.map((item) => ({ ...item, tagIds: [2, 11] })),
        })

        await renderCounter()

        expect(screen.getAllByTestId('order-offer-card')).toHaveLength(2)
        expect(screen.queryByTestId('order-offer-tag')).not.toBeInTheDocument()
      })

      // the shop shows a placeholder, the counter's cards stay compact
      it('should keep no room for the image of an offer without one', async () => {
        await renderCounter()

        expect(screen.getAllByTestId('order-offer-card')).toHaveLength(2)
        expect(
          screen.queryByTestId('order-offer-image'),
        ).not.toBeInTheDocument()
      })

      it('should put what was added into a cart of its own without a checkout', async () => {
        await renderCounter()

        await addToSale('Cola')
        await addToSale('Cola')
        await addToSale('Chips')

        expect(screen.getAllByTestId('order-cart-row')).toHaveLength(2)
        expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
          'currency 8',
        )
        expect(
          screen.queryByTestId('order-cart-checkout'),
        ).not.toBeInTheDocument()
      })

      // the cart keeps its place, so the offer doesn't move under the finger with the first item
      it('should say the cart is empty until the first item and again after a sale', async () => {
        await renderCounter()

        expect(screen.getByTestId('counter-sale-empty')).toHaveTextContent(
          `${counter}.cartEmpty`,
        )
        await addToSale('Cola')
        expect(
          screen.queryByTestId('counter-sale-empty'),
        ).not.toBeInTheDocument()

        await sellWith(1)

        expect(screen.getByTestId('counter-sale-empty')).toBeInTheDocument()
      })

      it('should ask for a card to sell from a balance', async () => {
        await renderCounter()

        expect(
          screen.getByTestId('counter-sale-balance-hint'),
        ).toHaveTextContent(`${counter}.balanceNeedsCard`)
      })

      it('should show the balance of the scanned card', async () => {
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')

        expect(
          screen.getByTestId('counter-sale-balance-hint'),
        ).toHaveTextContent(`${counter}.balanceAvailable`)
        expect(sellButton(3)).toBeEnabled()
      })

      it('should not let a balance pay a cart it does not cover and say why', async () => {
        apiAccount.mockResolvedValue({ ...anna, balance: 200 })
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')

        expect(
          screen.getByTestId('counter-sale-balance-hint'),
        ).toHaveTextContent(`${counter}.balanceShort`)
        expect(sellButton(3)).toBeDisabled()
        expect(sellButton(1)).toBeEnabled()
      })

      it('should show no balance hint without a balance method', async () => {
        apiCatalog.mockResolvedValue({
          ...offer,
          paymentMethods: [offer.paymentMethods[0]],
        })

        await renderCounter()

        expect(
          screen.queryByTestId('counter-sale-balance-hint'),
        ).not.toBeInTheDocument()
      })

      it('should show the failed load in place of an empty offer', async () => {
        apiCatalog.mockResolvedValue(null)
        await renderCounter()

        expect(
          screen.getByTestId('counter-sale-load-failed'),
        ).toBeInTheDocument()
        expect(screen.queryByTestId('order-offer-card')).not.toBeInTheDocument()

        apiCatalog.mockResolvedValue(offer)
        await userEvent.click(screen.getByTestId('load-failed-retry'))
        await flushPromises()

        expect(screen.getAllByTestId('order-offer-card')).toHaveLength(2)
      })

      describe('undoing a sale', () => {
        const sellCola = async () => {
          await renderCounter()
          await scan('A1B2C3D4')
          await addToSale('Cola')
          await sellWith(3)
        }

        it('should confirm the sale with an undo for whoever may delete orders', async () => {
          grantPermissions(...canSell, 'ordersAdminRemove')
          await sellCola()

          expect(
            await screen.findByTestId('counter-sale-sold'),
          ).toHaveTextContent(`${counter}.sold`)
          expect(screen.getByTestId('counter-sale-undo')).toBeInTheDocument()
        })

        it('should offer no undo without the permission to delete orders', async () => {
          await sellCola()

          expect(
            await screen.findByTestId('counter-sale-sold'),
          ).toBeInTheDocument()
          expect(
            screen.queryByTestId('counter-sale-undo'),
          ).not.toBeInTheDocument()
        })

        it('should delete the sale, bring its cart back and show the account again', async () => {
          grantPermissions(...canSell, 'ordersAdminRemove')
          await sellCola()

          await userEvent.click(await screen.findByTestId('counter-sale-undo'))
          await flushPromises()

          expect(apiUndoSale).toHaveBeenCalledExactlyOnceWith(
            30,
            expect.any(Function),
          )
          expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
          // for the scan, after the sale and after the sale was undone
          expect(apiAccount).toHaveBeenCalledTimes(3)
          expect(getCardInput()).toHaveFocus()
        })

        it('should keep a cart begun for the next customer', async () => {
          grantPermissions(...canSell, 'ordersAdminRemove')
          await sellCola()
          await addToSale('Chips')

          await userEvent.click(await screen.findByTestId('counter-sale-undo'))
          await flushPromises()

          expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
          expect(screen.getByTestId('order-cart-row')).toHaveTextContent(
            'Chips',
          )
        })

        it('should drop the undo of a sale that is already gone', async () => {
          grantPermissions(...canSell, 'ordersAdminRemove')
          apiUndoSale.mockImplementation(
            async (_id: number, onGone?: () => void) => {
              onGone?.()
              return null
            },
          )
          await sellCola()

          await userEvent.click(await screen.findByTestId('counter-sale-undo'))
          await flushPromises()

          // jsdom never ends the snackbar's fade, so its emptied text shows that the sale was dropped
          expect(screen.getByTestId('counter-sale-sold')).not.toHaveTextContent(
            `${counter}.sold`,
          )
          expect(screen.getByTestId('counter-sale-empty')).toBeInTheDocument()
        })

        it('should keep the cart empty when the undo fails', async () => {
          grantPermissions(...canSell, 'ordersAdminRemove')
          apiUndoSale.mockResolvedValue(null)
          await sellCola()

          await userEvent.click(await screen.findByTestId('counter-sale-undo'))
          await flushPromises()

          expect(screen.getByTestId('counter-sale-empty')).toBeInTheDocument()
        })
      })

      it('should offer a button per payment method', async () => {
        await renderCounter()
        await addToSale('Cola')

        expect(sellButton(1)).toHaveTextContent(`${counter}.sellWith`)
        expect(sellButton(3)).toHaveTextContent(`${counter}.sellWith`)
      })

      it('should not let the balance pay for an account picked by name', async () => {
        await renderCounter()
        await pick('anna')
        await addToSale('Cola')

        expect(sellButton(3)).toBeDisabled()
        expect(sellButton(1)).toBeEnabled()
      })

      it('should let the balance of a scanned card pay and send the card', async () => {
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')

        expect(sellButton(3)).toBeEnabled()
        await sellWith(3)

        expect(apiSell).toHaveBeenCalledExactlyOnceWith({
          paymentMethodId: 3,
          lines: [{ kind: OrderLineKind.ITEM, id: 1, quantity: 1 }],
          expectedPrices: { 'item:1': 250 },
          cardUid: 'A1B2C3D4',
        })
      })

      it('should not let the balance pay without a card', async () => {
        await renderCounter()
        await addToSale('Cola')

        expect(sellButton(3)).toBeDisabled()
      })

      it('should not let the balance of an unknown card pay', async () => {
        apiCardOwner.mockResolvedValue({ userId: null })
        await renderCounter()
        await scan('FFFF0000')
        await addToSale('Cola')

        expect(sellButton(3)).toBeDisabled()
      })

      it('should sell for cash to nobody when no card was scanned', async () => {
        await renderCounter()
        await addToSale('Cola')

        await sellWith(1)

        expect(apiSell).toHaveBeenCalledExactlyOnceWith({
          paymentMethodId: 1,
          lines: [{ kind: OrderLineKind.ITEM, id: 1, quantity: 1 }],
          expectedPrices: { 'item:1': 250 },
        })
      })

      // useApiCall resolves null for the 409 orderPriceChanged, after its toast
      it('should load the offer again after a refused sale and keep the cart', async () => {
        await renderCounter()
        await addToSale('Cola')
        await addToSale('Chips')
        apiSell.mockResolvedValue(null)
        apiCatalog.mockResolvedValue({
          ...offer,
          items: [
            { ...offer.items[0], price: 200, listPrice: 200 },
            offer.items[1],
          ],
        })

        await sellWith(1)

        expect(apiCatalog).toHaveBeenCalledTimes(2)
        expect(apiSell.mock.invocationCallOrder[0]).toBeLessThan(
          apiCatalog.mock.invocationCallOrder[1],
        )
        expect(screen.getAllByTestId('order-cart-row')).toHaveLength(2)
        expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
          'currency 5',
        )
        expect(
          screen.queryByTestId('counter-sale-empty'),
        ).not.toBeInTheDocument()
      })

      it('should sell for cash to nobody for an account picked by name', async () => {
        await renderCounter()
        await pick('anna')
        await addToSale('Cola')

        await sellWith(1)

        expect(apiSell.mock.calls[0][0]).not.toHaveProperty('cardUid')
      })

      it('should sell for cash to the holder of a scanned card', async () => {
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')

        await sellWith(1)

        expect(apiSell).toHaveBeenCalledExactlyOnceWith({
          paymentMethodId: 1,
          lines: [{ kind: OrderLineKind.ITEM, id: 1, quantity: 1 }],
          expectedPrices: { 'item:1': 250 },
          cardUid: 'A1B2C3D4',
        })
      })

      it('should empty the cart, show the account again and give the card field the focus after a sale', async () => {
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')
        apiAccount.mockResolvedValue({ ...anna, balance: 1750 })

        await sellWith(3)

        expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
        expect(apiAccount).toHaveBeenCalledTimes(2)
        expect(account().getByTestId('order-balance-amount')).toHaveTextContent(
          'currency 17.5',
        )
        // the stock is taken
        expect(apiCatalog).toHaveBeenCalledTimes(2)
        expect(getCardInput()).toHaveFocus()
      })

      // the next sale is the next customer's, who shows their own card
      it('should need the card again for the next sale', async () => {
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')
        await sellWith(3)

        await addToSale('Cola')

        expect(sellButton(3)).toBeDisabled()
        await sellWith(1)
        expect(apiSell.mock.calls[1][0]).not.toHaveProperty('cardUid')
      })

      it('should keep the cart when the sale is refused', async () => {
        apiSell.mockResolvedValue(null)
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')

        await sellWith(3)

        expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
        expect(sellButton(3)).toBeEnabled()
        // an Enter of the reader would sell again on the button
        expect(getCardInput()).toHaveFocus()
      })

      // the reader's Enter on the add button would add another one
      it('should give the card field the focus back after something was added or taken out', async () => {
        await renderCounter()

        await addToSale('Cola')
        expect(getCardInput()).toHaveFocus()

        await userEvent.click(screen.getByTestId('order-cart-more'))
        expect(getCardInput()).toHaveFocus()
        expect(screen.getByTestId('order-cart-quantity')).toHaveTextContent('2')
      })

      it('should not sell twice while the first sale is on its way', async () => {
        let answer: (value: { id: number; balance: null }) => void = () =>
          undefined
        apiSell.mockReturnValue(
          new Promise((resolve) => {
            answer = resolve
          }),
        )
        await renderCounter()
        await addToSale('Cola')

        await userEvent.click(sellButton(1))
        await userEvent.click(sellButton(1))

        expect(apiSell).toHaveBeenCalledOnce()
        answer({ id: 30, balance: null })
        await flushPromises()
      })

      // the sale empties the cart, which would drop a line added meanwhile without selling it
      it('should not let the cart change while the sale is on its way', async () => {
        let answer: (value: { id: number; balance: null }) => void = () =>
          undefined
        apiSell.mockReturnValueOnce(
          new Promise((resolve) => {
            answer = resolve
          }),
        )
        await renderCounter()
        await addToSale('Cola')

        await userEvent.click(sellButton(1))

        screen.getAllByTestId('order-offer-add').forEach((add) => {
          expect(add).toBeDisabled()
        })
        expect(screen.getByTestId('order-cart-more')).toBeDisabled()
        expect(screen.getByTestId('order-cart-less')).toBeDisabled()
        expect(
          within(screen.getByTestId('order-cart')).getByTestId('button-delete'),
        ).toBeDisabled()

        answer({ id: 30, balance: null })
        await flushPromises()

        expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
        screen.getAllByTestId('order-offer-add').forEach((add) => {
          expect(add).toBeEnabled()
        })
      })

      it('should keep a card scanned while the sale is on its way for the next sale', async () => {
        let answer: (value: { id: number; balance: number }) => void = () =>
          undefined
        apiSell.mockReturnValueOnce(
          new Promise((resolve) => {
            answer = resolve
          }),
        )
        await renderCounter()
        await scan('A1B2C3D4')
        await addToSale('Cola')
        await userEvent.click(sellButton(3))

        // the next customer shows their card before the sale has answered
        apiCardOwner.mockResolvedValue({ userId: 6 })
        apiAccount.mockResolvedValue({
          ...ben,
          cardUid: 'B0B0B0B0',
          balance: 1000,
        })
        await scan('B0B0B0B0')
        answer({ id: 30, balance: 1750 })
        await flushPromises()

        expect(account().getByTestId('widget-header-text')).toHaveTextContent(
          'ben',
        )
        // ben's account was loaded by the scan, the sale loads no account
        expect(apiAccount).toHaveBeenCalledTimes(2)
        await addToSale('Cola')
        expect(sellButton(3)).toBeEnabled()
        await sellWith(3)
        expect(apiSell.mock.calls[1][0]).toEqual({
          paymentMethodId: 3,
          lines: [{ kind: OrderLineKind.ITEM, id: 1, quantity: 1 }],
          expectedPrices: { 'item:1': 250 },
          cardUid: 'B0B0B0B0',
        })
      })

      it('should not sell a cart with a line that is gone from the shop', async () => {
        await renderCounter()
        await addToSale('Cola')
        apiCatalog.mockResolvedValue({
          ...offer,
          items: offer.items.filter((item) => item.name !== 'Cola'),
        })

        publishLiveUpdate(LiveUpdateTopic.ORDERS)
        await flushPromises()

        expect(screen.getByTestId('order-cart-problem')).toBeInTheDocument()
        expect(sellButton(1)).toBeDisabled()
      })

      it('should sell without looking at balances, for cash only', async () => {
        grantPermissions('ordersAdminSell')
        await renderCounter()
        await addToSale('Cola')

        expect(screen.queryByTestId('counter-card')).not.toBeInTheDocument()
        expect(apiAccounts).not.toHaveBeenCalled()
        expect(sellButton(3)).toBeDisabled()
        await sellWith(1)
        expect(apiSell).toHaveBeenCalledOnce()
      })
    })
  })

  describe('the attendees', () => {
    // a scanned card still finds its attendee, so the counter keeps working
    it('should say when the attendees could not be loaded and load them again on retry', async () => {
      grantPermissions(...canView)
      apiAccounts.mockResolvedValueOnce(null)
      await renderCounter()

      expect(
        screen.getByTestId('counter-accounts-load-failed'),
      ).toHaveTextContent(`${counter}.accountsLoadFailed`)

      await userEvent.click(screen.getByTestId('counter-accounts-retry'))
      await flushPromises()

      expect(apiAccounts).toHaveBeenCalledTimes(2)
      expect(
        screen.queryByTestId('counter-accounts-load-failed'),
      ).not.toBeInTheDocument()
    })
  })

  describe('another tab', () => {
    it('should give the card field the focus back when its tab shows again', async () => {
      grantPermissions(...canView)
      const view = await renderAsyncComponent(AdminOrderCounter, {
        props: { isActive: true },
      })
      getCardInput().blur()

      await view.rerender({ isActive: false })
      expect(getCardInput()).not.toHaveFocus()
      await view.rerender({ isActive: true })
      await flushPromises()

      expect(getCardInput()).toHaveFocus()
    })

    it('should leave the focus alone while its tab is hidden', async () => {
      grantPermissions(...canView)
      await renderAsyncComponent(AdminOrderCounter, {
        props: { isActive: false },
      })
      await flushPromises()

      expect(getCardInput()).not.toHaveFocus()
    })
  })

  describe('keeping up to date', () => {
    it('should load the accounts, the account shown and the offer again on a live update', async () => {
      grantPermissions(...canSell)
      await renderCounter()
      await scan('A1B2C3D4')
      apiAccount.mockResolvedValue({ ...anna, balance: 500 })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(apiAccounts).toHaveBeenCalledTimes(2)
      expect(apiAccount).toHaveBeenCalledTimes(2)
      expect(apiCatalog).toHaveBeenCalledTimes(2)
      expect(account().getByTestId('order-balance-amount')).toHaveTextContent(
        'currency 5',
      )
    })

    it('should keep the account shown when loading it again fails', async () => {
      grantPermissions(...canView)
      await renderCounter()
      await scan('A1B2C3D4')
      apiAccount.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(account().getByTestId('order-balance-amount')).toHaveTextContent(
        'currency 20',
      )
    })
  })
})
