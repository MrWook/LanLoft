<template>
  <VRow>
    <!-- the shop opens and closes at the counter: a closed shop refuses every order, whoever sells here -->
    <VCol v-if="$counter.isAllowedToSell.value" cols="12" class="counter__shop">
      <VSwitch
        :model-value="config.shopClosed"
        :label="$t('pages.ordersAdmin.counter.shopClose.switch')"
        color="warning"
        density="compact"
        hide-details
        data-testid="counter-shop-closed"
        @update:model-value="onShopSwitch"
      />
      <DialogShopClosed v-model="isShopClosedOpen" @saved="onShopSaved" />
    </VCol>
    <VCol
      v-if="$counter.isAllowedToView.value"
      cols="12"
      lg="5"
      class="counter__lookup"
    >
      <div class="counter__find">
        <!-- the USB reader types the uid of the card and Enter, like a keyboard -->
        <VTextField
          ref="cardField"
          v-model="cardInput"
          name="card"
          :label="$t('pages.ordersAdmin.counter.card')"
          :prepend-inner-icon="mdiNfcVariant"
          autocomplete="off"
          autofocus
          hide-details
          data-testid="counter-card"
          @keydown.enter.prevent="onScan"
        />
        <!-- for a card that was lost or forgotten -->
        <VAutocomplete
          :model-value="account?.userId ?? null"
          :items="accountOptions"
          :label="$t('pages.ordersAdmin.counter.user')"
          :prepend-inner-icon="mdiAccountSearch"
          clearable
          auto-select-first
          hide-details
          data-testid="counter-user"
          @update:model-value="onPick"
        />
      </div>

      <!-- a card still finds its attendee, only the pick by name and the link need the list -->
      <VAlert
        v-if="isAccountsLoadFailed"
        type="warning"
        variant="tonal"
        class="mb-4"
        data-testid="counter-accounts-load-failed"
      >
        {{ $t('pages.ordersAdmin.counter.accountsLoadFailed') }}
        <template #append>
          <VBtn
            variant="text"
            data-testid="counter-accounts-retry"
            @click="refreshAccounts()"
          >
            {{ $t('fetch.retry') }}
          </VBtn>
        </template>
      </VAlert>

      <!-- an id nobody can hold: there is nothing to look up or link -->
      <VAlert
        v-if="isInvalidCard"
        type="warning"
        variant="tonal"
        data-testid="counter-invalid-card"
      >
        {{ $t('fetch.errors.orderCardInvalid') }}
      </VAlert>

      <VAlert
        v-else-if="isUnknownCard"
        type="warning"
        variant="tonal"
        data-testid="counter-unknown-card"
      >
        {{ $t('pages.ordersAdmin.counter.unknownCard') }}
        <div v-if="$counter.isAllowedToEdit.value" class="mt-3">
          <VBtn
            color="primary"
            variant="flat"
            :prepend-icon="mdiLinkVariant"
            data-testid="counter-link"
            @click="openCard(scannedUid, null)"
          >
            {{ $t('pages.ordersAdmin.counter.link') }}
          </VBtn>
        </div>
      </VAlert>

      <OrderBalance
        v-else-if="account && accountBalance"
        :key="account.userId"
        :balance="accountBalance"
        :load-older="loadOlderOfAccount"
        :title="account.username"
        class="counter__account"
        data-testid="counter-account"
      >
        <template v-if="$counter.isAllowedToEdit.value" #actions>
          <VBtn
            color="primary"
            variant="flat"
            :prepend-icon="mdiCashPlus"
            data-testid="counter-top-up"
            @click="openBooking('topUp')"
          >
            {{ $t('pages.ordersAdmin.counter.topUp') }}
          </VBtn>
          <VBtn
            variant="tonal"
            :prepend-icon="mdiCashMinus"
            :disabled="account.balance <= 0"
            data-testid="counter-payout"
            @click="openBooking('payout')"
          >
            {{ $t('pages.ordersAdmin.counter.payout') }}
          </VBtn>
          <VSpacer />
          <template v-if="account.cardUid !== null">
            <VBtn
              variant="text"
              :prepend-icon="mdiCreditCardSync"
              data-testid="counter-replace-card"
              @click="openCard(null, account.userId)"
            >
              {{ $t('pages.ordersAdmin.counter.replaceCard') }}
            </VBtn>
            <VBtn
              color="error"
              variant="text"
              :prepend-icon="mdiCreditCardRemove"
              data-testid="counter-unlink-card"
              @click="onDelete(account)"
            >
              {{ $t('pages.ordersAdmin.counter.unlinkCard') }}
            </VBtn>
          </template>
          <VBtn
            v-else
            variant="text"
            :prepend-icon="mdiLinkVariant"
            data-testid="counter-link"
            @click="openCard(null, account.userId)"
          >
            {{ $t('pages.ordersAdmin.counter.link') }}
          </VBtn>
        </template>
      </OrderBalance>
    </VCol>

    <VCol
      v-if="$counter.isAllowedToSell.value"
      cols="12"
      :lg="$counter.isAllowedToView.value ? 7 : 12"
    >
      <AdminOrderCounterSale
        :card-uid="saleCardUid"
        :balance="saleCardUid === null ? null : (account?.balance ?? null)"
        @acted="focusCard"
        @selling="onSelling"
        @sold="onSold"
        @undone="refresh"
      />
    </VCol>

    <template v-if="$counter.isAllowedToEdit.value">
      <DialogBalanceBooking
        v-if="account"
        v-model="isBookingOpen"
        :kind="bookingKind"
        :user-id="account.userId"
        :balance="account.balance"
        @booked="onBooked"
      />
      <DialogBalanceCard
        v-model="isCardOpen"
        :uid="cardDialog.uid"
        :user-id="cardDialog.userId"
        :accounts="accounts"
        @linked="onLinked"
      />
      <DialogConfirm
        v-model="isConfirmDialogOpen"
        :data="confirmDialogData"
        :title="$t('pages.ordersAdmin.counter.unlinkCard')"
        :confirm-text="$t('pages.ordersAdmin.counter.unlinkCard')"
        :text="unlinkText"
        @confirm="onConfirmUnlink"
      />
    </template>
  </VRow>
</template>

<script lang="ts" setup>
import { nextTick } from 'vue'
import {
  mdiAccountSearch,
  mdiCashMinus,
  mdiCashPlus,
  mdiCreditCardRemove,
  mdiCreditCardSync,
  mdiLinkVariant,
  mdiNfcVariant,
} from '@mdi/js'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogBalanceBooking from '~/components/dialogs/pages/DialogBalanceBooking.vue'
import DialogBalanceCard from '~/components/dialogs/pages/DialogBalanceCard.vue'
import AdminOrderCounterSale from '~/components/pages/admin/orders/AdminOrderCounterSale.vue'
import DialogShopClosed from '~/components/pages/admin/orders/DialogShopClosed.vue'
import OrderBalance from '~/components/pages/general/orders/OrderBalance.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useSettings from '~/composables/useSettings'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import type { CounterOpenPayload } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import type {
  BalanceAccount,
  BalanceAccountDetails,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import { normalizeCardUid } from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface Props {
  // false while another tab of the page is shown: the counter stays mounted so its cart and card survive a look at it
  isActive?: boolean
}

const props = withDefaults(defineProps<Props>(), { isActive: true })

const $counter = useOrderCounter()
const $i18n = useI18n()

// Every account, to pick the attendee by name. Only whoever may look at balances asks for them.
const { data: accountsData, refresh: refreshAccounts } = await useAsyncData(
  'admin-orders-counter-accounts',
  async () => {
    if (!$counter.isAllowedToView.value) {
      return [] as BalanceAccount[]
    }
    return await $counter.apiAccounts()
  },
)
// a failed reload keeps the accounts to pick from
const accounts = useLastLoaded<BalanceAccount[]>(accountsData, [])
// a first load that failed leaves the pick by name empty, which would read as nobody having signed up
const isAccountsLoadFailed = useLoadFailed(accountsData)
const accountOptions = computed(() =>
  accounts.value.map((entry) => ({
    title: entry.username,
    value: entry.userId,
  })),
)

// The staff scans the next card after every action, so the card field gets the focus back each time
const cardField = ref<{ focus: () => void } | null>(null)
const focusCard = () => {
  // A sale undone or a lookup answered while another tab shows leaves the focus where the staff is now
  if (!props.isActive) {
    return
  }
  void nextTick(() => {
    cardField.value?.focus()
  })
}
onMounted(focusCard)
// back on the tab, the reader types into the card field again
watch(
  () => props.isActive,
  (isActive) => {
    if (isActive) {
      focusCard()
    }
  },
)

const cardInput = ref('')
// The card scanned for this sale, as the reader typed it, and whether nobody holds it or nobody can
const scannedUid = ref<string | null>(null)
const isUnknownCard = ref(false)
const isInvalidCard = ref(false)
const account = ref<BalanceAccountDetails | null>(null)

// The balance pays only while the account shown is the one of the card scanned for this sale: not for an account
// picked by name, nor after its card was replaced or unlinked
const saleCardUid = computed(() =>
  scannedUid.value !== null &&
  account.value?.cardUid != null &&
  normalizeCardUid(scannedUid.value) === account.value.cardUid
    ? scannedUid.value
    : null,
)

// Every scan and pick is a new lookup that drops what was shown, so a balance never pays for the previous customer.
// The answer of an older lookup that arrives late is dropped as well.
let lookup = 0
const startLookup = () => {
  lookup++
  scannedUid.value = null
  isUnknownCard.value = false
  isInvalidCard.value = false
  account.value = null
  return lookup
}

// The account as the balance card shows it, which joins the older pages it loads to each reload of the newest one
const accountBalance = computed(() => {
  if (!account.value) {
    return null
  }
  const { balance, cardUid, transactions, hasMore } = account.value
  return { balance, hasCard: cardUid !== null, transactions, hasMore }
})
const loadOlderOfAccount = async (before: number) => {
  if (!account.value) {
    return null
  }
  return await $counter.apiAccount(account.value.userId, before)
}

// a failed load keeps what is shown, e.g. when an account is loaded again
const loadAccount = async (userId: number, current = lookup) => {
  const details = await $counter.apiAccount(userId)
  if (details && current === lookup) {
    account.value = details
  }
}
const reloadAccount = async () => {
  if (account.value) {
    await loadAccount(account.value.userId)
  }
}

const lookUpCard = async (uid: string) => {
  const current = startLookup()
  // The route would answer that nobody holds it, and only the link would then fail
  if (normalizeCardUid(uid) === null) {
    isInvalidCard.value = true
    return
  }
  const owner = await $counter.apiCardOwner(uid)
  // the toast of the request says why it failed
  if (!owner || current !== lookup) {
    return
  }
  scannedUid.value = uid
  if (owner.userId === null) {
    isUnknownCard.value = true
    return
  }
  // e.g. an attendee who signed up after the accounts were loaded, whom the name field would show by their id
  if (!accounts.value.some((entry) => entry.userId === owner.userId)) {
    void refreshAccounts()
  }
  await loadAccount(owner.userId, current)
}

const onScan = async () => {
  const uid = cardInput.value.trim()
  // the field is free for the next card at once
  cardInput.value = ''
  if (uid) {
    await lookUpCard(uid)
  }
  focusCard()
}

const onPick = async (userId: number | null) => {
  const current = startLookup()
  if (userId !== null) {
    await loadAccount(userId, current)
  }
  focusCard()
}

// The lookup a sale started with. A card scanned or an attendee picked while it was on its way is the next customer's.
let saleLookup: number | null = null
const onSelling = () => {
  saleLookup = lookup
}
// The next sale is the next customer's, who shows their card again. The account shows what the sale took.
const onSold = async () => {
  if (saleLookup !== lookup) {
    return
  }
  scannedUid.value = null
  await reloadAccount()
}

const refresh = async () => {
  const accountsRefresh = refreshAccounts()
  await reloadAccount()
  await accountsRefresh
}
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// The switch follows the setting: turning it on asks for the reason first and only closes once the dialog saved,
// turning it off opens the shop at once.
const { settings } = useSettings()
const config = computed(() => settings.value.config)
const isShopClosedOpen = ref(false)
const onShopSwitch = async (isOn: boolean | null) => {
  if (isOn) {
    isShopClosedOpen.value = true
    return
  }
  const response = await $counter.apiSetOpen({
    isClosed: false,
    reason: '',
    reopensAt: null,
  })
  if (response) {
    onShopSaved(response)
  }
}
// The settings follow the SETTINGS live update as well, this only makes the counter that changed it show it at once.
const onShopSaved = (payload: CounterOpenPayload) => {
  settings.value.config.shopClosed = payload.isClosed
  settings.value.config.shopClosedReason = payload.reason
  settings.value.config.shopReopensAt = payload.reopensAt ?? ''
}

const isBookingOpen = ref(false)
const bookingKind = ref<'topUp' | 'payout'>('topUp')
const openBooking = (kind: 'topUp' | 'payout') => {
  bookingKind.value = kind
  isBookingOpen.value = true
}
// the new balance shows at once, the transaction once the account is loaded again
const onBooked = async (balance: number) => {
  if (account.value) {
    account.value = { ...account.value, balance }
  }
  await refresh()
}

// A scanned card that nobody holds goes to an attendee picked in the dialog, an attendee gets a card scanned in it
const isCardOpen = ref(false)
const cardDialog = ref<{ uid: string | null; userId: number | null }>({
  uid: null,
  userId: null,
})
const openCard = (uid: string | null, userId: number | null) => {
  cardDialog.value = { uid, userId }
  isCardOpen.value = true
}
// The card that was scanned is looked up again: it now pays for the attendee it went to
const onLinked = async () => {
  if (isUnknownCard.value && scannedUid.value !== null) {
    const accountsRefresh = refreshAccounts()
    await lookUpCard(scannedUid.value)
    await accountsRefresh
  } else {
    await refresh()
  }
  focusCard()
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<BalanceAccountDetails>()
// Names whose card it is. A card linked again undoes it, so it doesn't warn of a delete that can't be undone.
const unlinkText = computed(() =>
  $i18n.t('pages.ordersAdmin.counter.unlinkConfirm', {
    username: confirmDialogData.value?.username ?? '',
  }),
)
const onConfirmUnlink = async (unlinked: BalanceAccountDetails) => {
  const response = await $counter.apiUnlinkCard(unlinked.userId)
  if (response) {
    await refresh()
  }
}

// A dialog that closes hands the focus back to the card field
watch([isBookingOpen, isCardOpen, isConfirmDialogOpen], (open) => {
  if (!open.some(Boolean)) {
    focusCard()
  }
})
</script>

<style lang="scss" scoped>
// The row stretches its columns to the sale's height, and a widget fills its column (LayoutWidget.vue): the account
// card keeps the height of its content
.counter__lookup {
  align-self: flex-start;
}

.counter__find {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}

.counter__account {
  // the actions of an account don't fit into one row of a narrow card
  :deep(.v-card-actions) {
    flex-wrap: wrap;
  }
}
</style>
