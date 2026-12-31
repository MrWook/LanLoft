<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.orders.checkout.title')"
    :btn-primary-text="$t('pages.orders.checkout.place')"
    :is-loading="isPlacing"
    :is-primary-disabled="
      !paymentMethods.length || isBalanceShort || hasProblem
    "
    @save="onSave"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <ul
            class="order-checkout__lines"
            :aria-label="$t('pages.orders.checkout.lines')"
          >
            <li
              v-for="row in rows"
              :key="`${row.kind}-${row.id}`"
              class="order-checkout__line"
              data-testid="order-checkout-line"
            >
              <span>
                <span data-testid="order-checkout-line-name">
                  {{ row.quantity }}× {{ row.name }}
                </span>
                <span
                  v-if="row.problem"
                  class="d-block text-error text-body-2"
                  data-testid="order-checkout-line-problem"
                >
                  {{ $t(`pages.orders.cart.${row.problem}`) }}
                </span>
              </span>
              <span data-testid="order-checkout-line-price">
                {{ $n((row.price * row.quantity) / 100, 'currency') }}
              </span>
            </li>
          </ul>
          <!-- The offer follows the live updates, so a line that sells out while the dialog is open shows here. -->
          <VAlert
            v-if="hasProblem"
            type="error"
            variant="tonal"
            density="compact"
            class="mt-2"
            data-testid="order-checkout-problem"
          >
            {{ $t('pages.orders.checkout.problem') }}
          </VAlert>
        </VCol>
        <VCol cols="12">
          <VRadioGroup
            v-if="paymentMethods.length"
            v-model="paymentMethodId"
            :label="$t('pages.orders.checkout.paymentMethod')"
            hide-details="auto"
          >
            <VRadio
              v-for="method in paymentMethods"
              :key="method.id"
              :label="method.name"
              :value="method.id"
            />
          </VRadioGroup>
          <VAlert
            v-else
            type="warning"
            variant="tonal"
            data-testid="order-checkout-none"
          >
            {{ $t('pages.orders.checkout.noPaymentMethod') }}
          </VAlert>
        </VCol>
        <!-- without a balance the backend decides whether it is enough -->
        <VCol v-if="isPaidFromBalance && balance !== null" cols="12">
          <p data-testid="order-checkout-balance">
            {{ $t('pages.orders.balance.title') }}:
            {{ $n(balance / 100, 'currency') }}
          </p>
          <VAlert
            v-if="isBalanceShort"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-2"
            data-testid="order-checkout-not-enough"
          >
            {{
              $t('pages.orders.balance.notEnough', {
                missing: $n(missingAmount / 100, 'currency'),
              })
            }}
          </VAlert>
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="note"
            name="note"
            :label="$t('pages.orders.checkout.note')"
            :hint="$t('pages.orders.checkout.noteHint')"
            :counter="ORDER_NOTE_MAX_LENGTH"
            :maxlength="ORDER_NOTE_MAX_LENGTH"
            persistent-hint
          />
        </VCol>
      </VRow>
      <p class="text-h6">
        {{ $t('pages.orders.cart.total') }}:
        <strong data-testid="order-checkout-total">
          {{ $n(cartTotal(rows) / 100, 'currency') }}
        </strong>
      </p>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useOrders from '~/composables/pages/general/useOrders'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import {
  type CartRow,
  cartTotal,
  toExpectedPrices,
  toRequestLines,
} from '~/utils/orderCart'
import type { OfferPaymentMethod } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  ORDER_NOTE_MAX_LENGTH,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  modelValue: boolean
  // the cart, with the prices of the offer as it is now
  rows: readonly CartRow[]
  paymentMethods: readonly OfferPaymentMethod[]
  // the attendee's balance in cents, null while it is not known
  balance: number | null
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'placed': []
  // the order was refused, the dialog stays open and the page looks at the offer again; the code says why, e.g.
  // shopClosed, and is null when the response named none
  'failed': [code: string | null]
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $orders = useOrders()

const paymentMethodId = ref<number | null>(null)
const note = ref('')

// The first payment method is chosen until the attendee picks another one. One that is switched off meanwhile is
// replaced by the first again.
watch(
  () => props.paymentMethods,
  (paymentMethods) => {
    if (!paymentMethods.some(({ id }) => id === paymentMethodId.value)) {
      paymentMethodId.value = paymentMethods[0]?.id ?? null
    }
  },
  { immediate: true },
)

// A balance method charges the order when it is placed, which the balance has to cover
const isPaidFromBalance = computed(
  () =>
    props.paymentMethods.find(({ id }) => id === paymentMethodId.value)
      ?.kind === PaymentMethodKind.BALANCE,
)
const isBalanceShort = computed(
  () =>
    isPaidFromBalance.value &&
    props.balance !== null &&
    props.balance < cartTotal(props.rows),
)

// What the balance lacks for the order, shown so the attendee knows how much to top up
const missingAmount = computed(() =>
  props.balance === null
    ? 0
    : Math.max(cartTotal(props.rows) - props.balance, 0),
)

// The balance being short is known when the dialog opens, so a manual method is picked from the start instead of a
// balance method that can't place the order. A method the attendee picks afterwards stays.
watch(
  () => props.modelValue,
  (isOpen) => {
    if (!isOpen || !isBalanceShort.value) {
      return
    }
    const manual = props.paymentMethods.find(
      ({ kind }) => kind === PaymentMethodKind.MANUAL,
    )
    if (manual) {
      paymentMethodId.value = manual.id
    }
  },
  { immediate: true },
)

// A line that sold out or was switched off while the dialog is open would be refused, so it can't be placed
const hasProblem = computed(() => props.rows.some(({ problem }) => problem))

// The button is disabled while the request is on its way, so a second click can't send the order twice
const isPlacing = ref(false)
const onSave = async () => {
  // the button is disabled without a payment method or enough balance, this keeps a bypassed one from sending the order
  if (
    paymentMethodId.value === null ||
    !props.rows.length ||
    isBalanceShort.value ||
    hasProblem.value
  ) {
    return
  }
  isPlacing.value = true
  const refusal: { code: string | null } = { code: null }
  try {
    const response = await $orders.apiPlace(
      {
        paymentMethodId: paymentMethodId.value,
        // the backend counts the length of the untrimmed note, the field is limited to it
        note: note.value.trim(),
        lines: toRequestLines(props.rows),
        expectedPrices: toExpectedPrices(props.rows),
      },
      (code) => {
        refusal.code = typeof code === 'string' ? code : null
        return false
      },
    )
    if (response) {
      $emit('placed')
      note.value = ''
      isDialogOpen.value = false
    } else {
      $emit('failed', refusal.code)
    }
  } finally {
    isPlacing.value = false
  }
}
</script>

<style lang="scss" scoped>
.order-checkout__lines {
  list-style: none;
  padding: 0;
}

.order-checkout__line {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 4px 0;
}
</style>
