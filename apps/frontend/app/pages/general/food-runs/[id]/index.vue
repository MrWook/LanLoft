<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="foodRuns"
        :title="run?.title ?? $t('pages.foodRuns.header')"
      >
        <template #prepend>
          <VBtn
            to="/general/food-runs"
            :icon="mdiArrowLeft"
            :aria-label="$t('pages.foodRuns.detail.back')"
            variant="text"
          />
        </template>
        <template v-if="run" #actions>
          <!-- On a phone the host's actions share one menu, so the header does not take up the screen. -->
          <VMenu v-if="manageActions.length > 0 && xs">
            <template #activator="{ props: activator }">
              <VBtn
                v-bind="activator"
                :icon="mdiDotsVertical"
                :aria-label="$t('pages.foodRuns.detail.more')"
                :loading="isStatusChanging"
                data-testid="food-run-actions"
              />
            </template>
            <VList density="compact">
              <VListItem
                v-for="action in manageActions"
                :key="action.testId"
                :prepend-icon="action.icon"
                :title="action.title"
                :base-color="action.color"
                :disabled="action.isDisabled"
                :data-testid="action.testId"
                @click="action.run"
              />
            </VList>
          </VMenu>
          <template v-else>
            <VBtn
              v-for="action in manageActions"
              :key="action.testId"
              :prepend-icon="action.icon"
              :color="action.color"
              :loading="action.isLoading"
              :disabled="action.isDisabled"
              :data-testid="action.testId"
              @click="action.run"
            >
              {{ action.title }}
            </VBtn>
          </template>
          <VBtn
            :to="`/general/food-runs/${run.id}/print`"
            :prepend-icon="mdiPrinter"
            data-testid="food-run-print"
          >
            {{ $t('pages.foodRuns.detail.print') }}
          </VBtn>
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <template v-if="run">
      <!-- What the cancel left to settle by hand stays until whoever canceled closes it, since nobody else sees it -->
      <VCol v-if="settlement" cols="12">
        <VAlert
          type="warning"
          variant="tonal"
          density="compact"
          closable
          data-testid="food-run-settlement"
          @click:close="settlement = null"
        >
          <template v-if="settlement.cashToHandBack.length > 0">
            <p data-testid="food-run-settlement-hand-back">
              {{ handBackText }}
            </p>
            <ul class="food-run-settlement-list">
              <li
                v-for="share in settlement.cashToHandBack"
                :key="share.userId"
                data-testid="food-run-settlement-share"
              >
                {{ share.displayName }}: {{ formatCents(share.amount) }}
              </li>
            </ul>
          </template>
          <p
            v-if="settlement.hostTopUp > 0"
            data-testid="food-run-settlement-top-up"
          >
            {{ topUpText }}
          </p>
        </VAlert>
      </VCol>

      <VCol cols="12" md="5">
        <LayoutWidget :enable-header="false" class="food-run-stacked">
          <template #widget-content>
            <dl class="food-run-facts">
              <dt>{{ $t('pages.foodRuns.detail.status') }}</dt>
              <dd>
                <VChip
                  :color="foodRunStatusColors[run.status]"
                  size="small"
                  data-testid="food-run-status"
                >
                  {{ $t(`pages.foodRuns.statuses.${run.status}`) }}
                </VChip>
              </dd>
              <dt>{{ $t('pages.foodRuns.deadline') }}</dt>
              <dd data-testid="food-run-deadline">
                {{ $d(new Date(run.deadline), 'dateDayTime') }}
                <span
                  v-if="isAccepting && timeLeft !== null"
                  class="text-medium-emphasis"
                  data-testid="food-run-countdown"
                >
                  ({{ $t('pages.foodRuns.closesIn', { time: timeLeft }) }})
                </span>
              </dd>
              <dt>{{ $t('pages.foodRuns.host') }}</dt>
              <dd data-testid="food-run-host">
                {{ run.host?.displayName ?? $t('pages.foodRuns.deletedHost') }}
              </dd>
              <template v-if="run.restaurant">
                <dt>{{ $t('pages.restaurants.restaurant') }}</dt>
                <dd data-testid="food-run-restaurant">
                  {{ run.restaurant.name }}
                  <a
                    v-if="run.restaurant.phone"
                    :href="`tel:${run.restaurant.phone}`"
                    class="ml-2"
                    data-testid="food-run-restaurant-phone"
                  >
                    {{ run.restaurant.phone }}
                  </a>
                </dd>
              </template>
              <template v-if="run.description">
                <dt>{{ $t('pages.foodRuns.detail.description') }}</dt>
                <dd
                  class="food-run-description"
                  data-testid="food-run-description"
                >
                  {{ run.description }}
                </dd>
              </template>
            </dl>
          </template>
        </LayoutWidget>

        <LayoutWidget
          v-if="isJoinShown"
          :title="$t('pages.foodRuns.join.title')"
          class="food-run-stacked mt-4"
          data-testid="food-run-join"
        >
          <template #widget-content>
            <VAlert
              v-if="!isAccepting"
              type="info"
              variant="tonal"
              density="compact"
              class="mb-4"
              data-testid="food-run-join-closed"
            >
              {{ $t('pages.foodRuns.join.closed') }}
            </VAlert>
            <VAlert
              v-else-if="isSharePaid"
              type="info"
              variant="tonal"
              density="compact"
              class="mb-4"
              data-testid="food-run-join-share-paid"
            >
              {{ $t('pages.foodRuns.join.sharePaid') }}
            </VAlert>

            <p
              v-if="run.menu.length === 0"
              class="text-medium-emphasis"
              data-testid="food-run-menu-empty"
            >
              {{ $t('pages.foodRuns.join.emptyMenu') }}
            </p>
            <div
              v-for="item in run.menu"
              :key="item.id"
              class="food-run-join-row"
              data-testid="food-run-join-row"
            >
              <div class="food-run-join-row__head">
                <div class="food-run-join-row__name">
                  <div>{{ item.name }}</div>
                  <div class="text-medium-emphasis text-body-2">
                    {{ $n(item.price / 100, 'currency') }}
                  </div>
                </div>
                <div class="food-run-join-row__quantity">
                  <template v-if="canChangeItem(item)">
                    <VBtn
                      :icon="mdiPencil"
                      size="small"
                      variant="text"
                      :aria-label="
                        $t('pages.foodRuns.join.editDish', {
                          name: item.name,
                        })
                      "
                      data-testid="food-run-menu-item-edit"
                      @click="openMenuItemDialog(item)"
                    />
                    <VBtn
                      v-if="!isOrdered(item)"
                      :icon="mdiDelete"
                      size="small"
                      variant="text"
                      :aria-label="
                        $t('pages.foodRuns.join.removeDishNamed', {
                          name: item.name,
                        })
                      "
                      data-testid="food-run-menu-item-remove"
                      @click="askToRemove(item)"
                    />
                  </template>
                  <VBtn
                    v-if="isAccepting"
                    :icon="mdiMinus"
                    size="small"
                    variant="text"
                    :aria-label="
                      $t('pages.foodRuns.join.less', { name: item.name })
                    "
                    :disabled="isSharePaid || quantityOf(item.id) === 0"
                    data-testid="food-run-quantity-less"
                    @click="changeQuantity(item.id, -1)"
                  />
                  <span data-testid="food-run-quantity">
                    {{ quantityOf(item.id) }}
                  </span>
                  <VBtn
                    v-if="isAccepting"
                    :icon="mdiPlus"
                    size="small"
                    variant="text"
                    :aria-label="
                      $t('pages.foodRuns.join.more', { name: item.name })
                    "
                    :disabled="isSharePaid || !canAddOne(item.id)"
                    data-testid="food-run-quantity-more"
                    @click="changeQuantity(item.id, 1)"
                  />
                </div>
              </div>
              <VTextField
                v-if="quantityOf(item.id) > 0"
                v-model="form.notes[item.id]"
                :label="$t('pages.foodRuns.join.note')"
                :maxlength="ORDER_NOTE_MAX_LENGTH"
                :readonly="!isAccepting"
                density="compact"
                hide-details
                class="mt-2"
              />
            </div>

            <VBtn
              v-if="isAccepting && run.menu.length < FOOD_RUN_MENU_MAX_ITEMS"
              :prepend-icon="mdiPlus"
              variant="text"
              class="mt-2"
              data-testid="food-run-menu-add-own"
              @click="openMenuItemDialog(null)"
            >
              {{ $t('pages.foodRuns.join.addDish') }}
            </VBtn>

            <VRadioGroup
              v-if="!isHost"
              v-model="form.payment"
              :label="$t('pages.foodRuns.join.paymentLabel')"
              :disabled="!isAccepting || isSharePaid"
              hide-details
              class="mt-4"
            >
              <VRadio
                :value="FoodRunPayment.BALANCE"
                :label="$t('pages.foodRuns.join.payment.balance')"
              />
              <VRadio
                :value="FoodRunPayment.CASH"
                :label="$t('pages.foodRuns.join.payment.cash')"
              />
            </VRadioGroup>
            <p v-if="balance !== null" class="text-body-2 mt-2">
              {{ $t('pages.foodRuns.join.ownBalance') }}:
              <span data-testid="food-run-own-balance">
                {{ $n(balance / 100, 'currency') }}
              </span>
            </p>
            <VAlert
              v-if="isBalanceLow"
              type="warning"
              variant="tonal"
              density="compact"
              class="mt-2"
              data-testid="food-run-balance-low"
            >
              {{ $t('pages.foodRuns.join.balanceLow') }}
            </VAlert>

            <div class="food-run-join-total mt-4">
              <span>{{ $t('pages.foodRuns.join.total') }}</span>
              <span class="font-weight-bold" data-testid="food-run-join-total">
                {{ $n(formTotal / 100, 'currency') }}
              </span>
            </div>
            <VBtn
              v-if="isAccepting"
              color="primary"
              block
              class="mt-4"
              :disabled="!isDirty || isSaving"
              :loading="isSaving"
              data-testid="food-run-join-save"
              @click="saveLines"
            >
              {{ $t('pages.foodRuns.join.save') }}
            </VBtn>
          </template>
        </LayoutWidget>
      </VCol>

      <VCol cols="12" md="7">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <FoodRunSummary
              :run="run"
              :can-mark-paid="run.canManage"
              @paid="markPaid"
            />
          </template>
        </LayoutWidget>
      </VCol>

      <template v-if="isJoinShown">
        <DialogFoodRunMenuItem
          v-model="isMenuItemOpen"
          :data="editedItem"
          :on-save="addMenuItem"
          :on-edit="editMenuItem"
        />
        <DialogConfirm
          v-model="isRemoveOpen"
          :data="removedItem?.id"
          :title="$t('pages.foodRuns.join.removeDish')"
          :text="
            $t('pages.foodRuns.join.removeDishWarning', {
              name: shortName(removedItem?.name ?? ''),
            })
          "
          @confirm="removeMenuItem"
        />
      </template>
      <DialogFoodRun
        v-if="run.canManage"
        v-model="isEditOpen"
        :data="run"
        @edit="refresh"
      />
      <template v-if="run.canManage && $restaurants.isAllowedToSave.value">
        <DialogRestaurantSave
          v-model="isSaveOpen"
          :run-id="run.id"
          @save="refresh"
        />
        <DialogRestaurantSaveBack
          v-if="run.restaurant"
          v-model="isSaveBackOpen"
          :run-id="run.id"
          :restaurant-id="run.restaurant.id"
          :run-menu="run.menu"
          @save="refresh"
        />
      </template>
      <DialogConfirm
        v-if="run.canManage"
        v-model="isCancelOpen"
        :data="run.id"
        :title="$t('pages.foodRuns.detail.cancel')"
        :text="$t('pages.foodRuns.detail.cancelWarning')"
        :confirm-text="$t('pages.foodRuns.detail.cancel')"
        @confirm="changeStatus(FoodRunStatus.CANCELED)"
      />
      <DialogConfirm
        v-if="run.canManage"
        v-model="isSendOpen"
        :data="run.id"
        :title="$t('pages.foodRuns.detail.send')"
        :text="$t('pages.foodRuns.detail.sendWarning')"
        :confirm-text="$t('pages.foodRuns.detail.send')"
        confirm-color="primary"
        @confirm="changeStatus(FoodRunStatus.ORDERED)"
      />
    </template>

    <VCol v-else-if="loadState === 'notFound'" cols="12">
      <p class="text-medium-emphasis" data-testid="food-run-not-found">
        {{ $t('pages.foodRuns.detail.notFound') }}
      </p>
    </VCol>

    <VCol v-else-if="loadState === 'failed'" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import {
  mdiArrowLeft,
  mdiCheck,
  mdiClose,
  mdiContentSave,
  mdiDelete,
  mdiDotsVertical,
  mdiMinus,
  mdiPencil,
  mdiPlus,
  mdiPrinter,
  mdiSend,
} from '@mdi/js'
import { useDisplay } from 'vuetify'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogFoodRunMenuItem from '~/components/dialogs/pages/DialogFoodRunMenuItem.vue'
import DialogFoodRun from '~/components/dialogs/pages/DialogFoodRun.vue'
import DialogRestaurantSave from '~/components/dialogs/pages/DialogRestaurantSave.vue'
import DialogRestaurantSaveBack from '~/components/dialogs/pages/DialogRestaurantSaveBack.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import FoodRunSummary from '~/components/pages/general/FoodRunSummary.vue'
import useUser from '~/composables/useUser'
import useFoodRuns from '~/composables/pages/general/useFoodRuns'
import useOrders from '~/composables/pages/general/useOrders'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import foodRunStatusColors from '~/utils/foodRunStatusColors'
import formatTimeLeft from '~/utils/formatTimeLeft'
import pollInterval from '~/utils/pollInterval'
import shortName from '~/utils/shortName'
import type {
  FoodRunPerson,
  GetFoodRunResponse,
} from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { MenuItemFoodRunBody } from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import type { LinesFoodRunBody } from '@repo/shared/src/api/general/foodRuns/linesFoodRun.schema'
import type { StatusFoodRunPayload } from '@repo/shared/src/api/general/foodRuns/statusFoodRun.schema'
import {
  FOOD_RUN_MAX_LINES,
  FOOD_RUN_MENU_MAX_ITEMS,
  FoodRunPayment,
  FoodRunStatus,
  isFoodRunAcceptingLines,
  isFoodRunStatusChangeAllowed,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import {
  ORDER_LINE_MAX_QUANTITY,
  ORDER_NOTE_MAX_LENGTH,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface JoinForm {
  payment: FoodRunPayment
  // By menu item id.
  quantities: Record<number, number>
  notes: Record<number, string>
}

const $i18n = useI18n()
const $foodRuns = useFoodRuns()
const $orders = useOrders()
const $restaurants = useRestaurants()
const { user } = useUser()
const { xs } = useDisplay()

const run = ref<GetFoodRunResponse | null>(null)
// Tells a run that does not exist from one that is still loading and from a load that failed, which only a retry helps.
const loadState = ref<'loading' | 'notFound' | 'failed' | 'loaded'>('loading')
const balance = ref<number | null>(null)

const routeId = String(useRoute().params.id)
// An id that is no number names no run, so the page says so without asking the server for /food-runs/NaN.
const runId = /^[1-9]\d*$/.test(routeId) ? Number(routeId) : null

// Tells a balance the viewer may no longer see from a load that failed: the first hides the shown balance, the second
// keeps it until the next reload.
const loadBalance = async (): Promise<
  | { status: 'notAllowed' }
  | { status: 'failed' }
  | { status: 'loaded'; balance: number }
> => {
  if (!$orders.isAllowedToListOwn.value) {
    return { status: 'notAllowed' }
  }
  const ownBalance = await $orders.apiBalance()
  return ownBalance
    ? { status: 'loaded', balance: ownBalance.balance }
    : { status: 'failed' }
}

// A change of the page and the live updates reload at once, so only the answers of the newest reload are shown.
const newestRequest = useNewestRequest()
const refresh = async () => {
  if (runId === null) {
    loadState.value = 'notFound'
    return
  }
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object.
  // The page says that the run does not exist, so the toast stays away.
  const refusal = { isNotFound: false }
  const answers = await newestRequest(
    async () =>
      await Promise.all([
        $foodRuns.get(runId, (code) => {
          refusal.isNotFound = code === 'notFound'
          return refusal.isNotFound
        }),
        loadBalance(),
      ]),
  )
  if (answers === undefined) {
    return
  }
  const [loaded, ownBalance] = answers
  switch (ownBalance.status) {
    case 'loaded':
      balance.value = ownBalance.balance
      break
    case 'notAllowed':
      // The permission went away while the page was open, or another user logged in without a remount.
      balance.value = null
      break
    case 'failed':
      break
    default: {
      const unknownStatus: never = ownBalance
      throw new Error(`Unhandled own balance ${JSON.stringify(unknownStatus)}`)
    }
  }
  if (loaded) {
    run.value = loaded
    loadState.value = 'loaded'
  } else if (refusal.isNotFound) {
    run.value = null
    loadState.value = 'notFound'
  } else if (!run.value) {
    // A failed reload keeps the run shown, only a failed first load says so.
    loadState.value = 'failed'
  }
}

// The run and the balance depend on the login, so the browser loads them.
onMounted(refresh)
// Sending the order books the balances, which the orders topic announces.
useLiveUpdates([LiveUpdateTopic.FOOD_RUNS, LiveUpdateTopic.ORDERS], refresh)

useHead({
  title: computed(() => run.value?.title ?? $i18n.t('menu.party.foodRuns')),
})

// The deadline passes without a push, so the form follows a clock.
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const isAccepting = computed(
  () => run.value !== null && isFoodRunAcceptingLines(run.value, now.value),
)
const timeLeft = computed(() =>
  run.value ? formatTimeLeft(run.value.deadline, now.value, $i18n.t) : null,
)

// Once the run is ordered, the own lines show in the summary only.
const isJoinShown = computed(
  () => $foodRuns.canJoin.value && run.value?.status === FoodRunStatus.OPEN,
)

const ownPerson = computed(
  () =>
    run.value?.people.find((person) => person.userId === user.value.userId) ??
    null,
)

// The server keeps a share marked paid as it is, since the mark is the only record of the cash the host took, so
// only its notes stay open until whoever manages the run clears the mark.
const isSharePaid = computed(() => !!ownPerson.value?.paidAt)

// The form shows one row per menu item, so lines of the same item merge, within the limits the server takes.
const createJoinForm = (): JoinForm => {
  const form: JoinForm = {
    payment: ownPerson.value?.payment ?? FoodRunPayment.BALANCE,
    quantities: {},
    notes: {},
  }
  ownPerson.value?.lines.forEach((line) => {
    form.quantities[line.menuItemId] = Math.min(
      ORDER_LINE_MAX_QUANTITY,
      (form.quantities[line.menuItemId] ?? 0) + line.quantity,
    )
    if (line.note) {
      const note = form.notes[line.menuItemId]
      form.notes[line.menuItemId] = (
        note ? `${note}; ${line.note}` : line.note
      ).slice(0, ORDER_NOTE_MAX_LENGTH)
    }
  })
  return form
}

const form = ref<JoinForm>(createJoinForm())

// The form starts over when the own lines change, after saving or from another tab, but not when someone else
// orders, which would wipe what the viewer is choosing.
watch(
  () => JSON.stringify([ownPerson.value?.payment, ownPerson.value?.lines]),
  () => {
    form.value = createJoinForm()
  },
)

const quantityOf = (menuItemId: number) =>
  form.value.quantities[menuItemId] ?? 0

// One line per menu item, in the order of the menu, so the saved form and the typed one compare as they are.
const toBody = (joinForm: JoinForm): LinesFoodRunBody => ({
  payment: joinForm.payment,
  lines: (run.value?.menu ?? [])
    .filter((item) => (joinForm.quantities[item.id] ?? 0) > 0)
    .map((item) => ({
      menuItemId: item.id,
      quantity: joinForm.quantities[item.id],
      note: (joinForm.notes[item.id] ?? '').trim(),
    })),
})

const lineCount = computed(() => toBody(form.value).lines.length)
const canAddOne = (menuItemId: number) => {
  const quantity = quantityOf(menuItemId)
  return (
    quantity < ORDER_LINE_MAX_QUANTITY &&
    (quantity > 0 || lineCount.value < FOOD_RUN_MAX_LINES)
  )
}

const changeQuantity = (menuItemId: number, by: number) => {
  if (by > 0 && !canAddOne(menuItemId)) {
    return
  }
  form.value.quantities[menuItemId] = Math.max(0, quantityOf(menuItemId) + by)
}

const formTotal = computed(() =>
  (run.value?.menu ?? []).reduce(
    (total, item) => total + item.price * quantityOf(item.id),
    0,
  ),
)

// The server falls back to cash when the balance does not cover the share at send time, so this only warns.
// The host's own lines are never booked, so the host neither chooses a payment nor runs short of balance.
const isHost = computed(
  () => !!run.value?.host && run.value.host.id === user.value.userId,
)

const isBalanceLow = computed(
  () =>
    !isHost.value &&
    form.value.payment === FoodRunPayment.BALANCE &&
    balance.value !== null &&
    balance.value < formTotal.value,
)

const isDirty = computed(
  () =>
    JSON.stringify(toBody(form.value)) !==
    JSON.stringify(toBody(createJoinForm())),
)

const isSaving = ref(false)
const saveLines = async () => {
  if (!run.value) {
    return
  }
  isSaving.value = true
  const success = await $foodRuns.setLines(run.value.id, toBody(form.value))
  isSaving.value = false
  if (success) {
    await refresh()
  }
}

const canChangeTo = (status: FoodRunStatus) =>
  run.value !== null && isFoodRunStatusChangeAllowed(run.value.status, status)

// A second click while the change is on its way would be refused as a change the run already made, with an error
// toast, so the buttons wait for the answer.
const isStatusChanging = ref(false)
const changeStatus = async (status: FoodRunStatus) => {
  if (!run.value || isStatusChanging.value) {
    return
  }
  isStatusChanging.value = true
  // The host's name of the moment of the cancel, as the message names it even if the host is deleted afterwards
  const { host } = run.value
  try {
    const changed = await $foodRuns.setStatus(run.value.id, status)
    if (
      changed &&
      (changed.cashToHandBack.length > 0 || changed.hostTopUp > 0)
    ) {
      settlement.value = { ...changed, host }
    }
    if (changed) {
      await refresh()
    }
  } finally {
    isStatusChanging.value = false
  }
}

// The cancel books nothing for the cash shares marked paid and may leave the host's balance below 0, so it answers what
// is left to settle by hand, and the page tells whoever canceled: the host what to do, the staff what the host has to.
const settlement = ref<
  | (StatusFoodRunPayload & {
      host: GetFoodRunResponse['host']
    })
  | null
>(null)
const formatCents = (cents: number) => $i18n.n(cents / 100, 'currency')
const isSettlementOwn = computed(
  () => settlement.value?.host?.id === user.value.userId,
)
const handBackText = computed(() => {
  const host = settlement.value?.host
  if (!host) {
    return $i18n.t('pages.foodRuns.settlement.handBackNoHost')
  }
  return isSettlementOwn.value
    ? $i18n.t('pages.foodRuns.settlement.handBackOwn')
    : $i18n.t('pages.foodRuns.settlement.handBackHost', {
        host: host.displayName,
      })
})
const topUpText = computed(() => {
  const amount = formatCents(settlement.value?.hostTopUp ?? 0)
  return isSettlementOwn.value
    ? $i18n.t('pages.foodRuns.settlement.topUpOwn', { amount })
    : $i18n.t('pages.foodRuns.settlement.topUpHost', {
        amount,
        host: settlement.value?.host?.displayName ?? '',
      })
})

// The mark names the payment and the share this page shows. A refused one means they changed meanwhile, so the page
// reloads either way.
const markPaid = async (person: FoodRunPerson, paid: boolean) => {
  if (!run.value) {
    return
  }
  await $foodRuns.setPaid(run.value.id, person.userId, {
    paid,
    payment: person.payment,
    share: person.share,
  })
  await refresh()
}

type MenuItem = GetFoodRunResponse['menu'][number]

// The server refuses to remove a dish someone ordered, so the page does not offer it.
const isOrdered = (item: MenuItem) =>
  run.value?.people.some((person) =>
    person.lines.some((line) => line.menuItemId === item.id),
  ) ?? false

// A manager changes every dish while the run is open, an adder only their own while it takes lines.
const canChangeItem = (item: MenuItem) => {
  if (!run.value) {
    return false
  }
  return run.value.canManage
    ? run.value.status === FoodRunStatus.OPEN
    : isAccepting.value && item.addedByUserId === user.value.userId
}

// The dish the dialog changes, null adds one.
const editedItem = ref<MenuItem | null>(null)
const isMenuItemOpen = ref(false)
const openMenuItemDialog = (item: MenuItem | null) => {
  editedItem.value = item
  isMenuItemOpen.value = true
}

// The dialog stays open when the server refuses, so the person sees the toast and may correct the dish. A refusal
// (menu full, dish gone, run closed) means the page shows an outdated run, so it reloads either way and the buttons
// follow the run as it is.
const addMenuItem = async (body: MenuItemFoodRunBody) => {
  if (!run.value) {
    return false
  }
  const id = await $foodRuns.addMenuItem(run.value.id, body)
  await refresh()
  return id !== null
}

const editMenuItem = async (body: MenuItemFoodRunBody) => {
  if (!run.value || !editedItem.value) {
    return false
  }
  const isChanged = await $foodRuns.editMenuItem(
    run.value.id,
    editedItem.value.id,
    body,
  )
  await refresh()
  return isChanged
}

const removedItem = ref<MenuItem | null>(null)
const isRemoveOpen = ref(false)
const askToRemove = (item: MenuItem) => {
  removedItem.value = item
  isRemoveOpen.value = true
}

const removeMenuItem = async (itemId: number) => {
  if (!run.value) {
    return
  }
  await $foodRuns.removeMenuItem(run.value.id, itemId)
  await refresh()
}

const isEditOpen = ref(false)
const isCancelOpen = ref(false)
// Sending charges every balance payer, so it asks first.
const isSendOpen = ref(false)
const isSaveOpen = ref(false)
const isSaveBackOpen = ref(false)

interface ManageAction {
  testId: string
  icon: string
  title: string
  color?: string
  isLoading?: boolean
  isDisabled?: boolean
  run: () => void
}

// The header shows these as buttons and, on a phone, in one menu, so both list the same actions.
const manageActions = computed((): ManageAction[] => {
  if (!run.value?.canManage) {
    return []
  }
  const actions: ManageAction[] = []
  if (run.value.status === FoodRunStatus.OPEN) {
    actions.push({
      testId: 'food-run-edit',
      icon: mdiPencil,
      title: $i18n.t('pages.foodRuns.detail.edit'),
      run: () => {
        isEditOpen.value = true
      },
    })
  }
  if ($restaurants.isAllowedToSave.value) {
    const isMenuEmpty = run.value.menu.length === 0
    actions.push(
      run.value.restaurant
        ? {
            testId: 'food-run-restaurant-save-back',
            icon: mdiContentSave,
            title: $i18n.t('pages.restaurants.saveBack'),
            isDisabled: isMenuEmpty,
            run: () => {
              isSaveBackOpen.value = true
            },
          }
        : {
            testId: 'food-run-restaurant-save',
            icon: mdiContentSave,
            title: $i18n.t('pages.restaurants.save'),
            isDisabled: isMenuEmpty,
            run: () => {
              isSaveOpen.value = true
            },
          },
    )
  }
  if (canChangeTo(FoodRunStatus.ORDERED)) {
    actions.push({
      testId: 'food-run-send',
      icon: mdiSend,
      title: $i18n.t('pages.foodRuns.detail.send'),
      isLoading: isStatusChanging.value,
      isDisabled: isStatusChanging.value,
      run: () => {
        isSendOpen.value = true
      },
    })
  }
  if (canChangeTo(FoodRunStatus.DELIVERED)) {
    actions.push({
      testId: 'food-run-deliver',
      icon: mdiCheck,
      title: $i18n.t('pages.foodRuns.detail.deliver'),
      isLoading: isStatusChanging.value,
      isDisabled: isStatusChanging.value,
      run: () => {
        void changeStatus(FoodRunStatus.DELIVERED)
      },
    })
  }
  if (canChangeTo(FoodRunStatus.CANCELED)) {
    actions.push({
      testId: 'food-run-cancel',
      icon: mdiClose,
      title: $i18n.t('pages.foodRuns.detail.cancel'),
      color: 'error',
      isDisabled: isStatusChanging.value,
      run: () => {
        isCancelOpen.value = true
      },
    })
  }
  return actions
})

// Choosing dishes and saving are two steps, so leaving in between would drop the choice without a word.
const hasUnsavedLines = computed(
  () => isJoinShown.value && isAccepting.value && isDirty.value,
)
onBeforeRouteLeave(
  () =>
    !hasUnsavedLines.value ||
    window.confirm($i18n.t('pages.foodRuns.join.leaveConfirm')),
)
useEventListener('beforeunload', (event: BeforeUnloadEvent) => {
  if (hasUnsavedLines.value) {
    event.preventDefault()
  }
})
</script>

<style lang="scss" scoped>
// The facts and the join form share a column, so each is as tall as its content: the height of 100% that
// LayoutWidget gives every widget made both as tall as the column and pushed the join form past the page's end
.food-run-stacked {
  height: auto;
}

.food-run-settlement-list {
  padding-left: 1.25rem;
}

.food-run-facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 16px;
  margin: 0;

  dt {
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
}

.food-run-description {
  white-space: pre-line;
}

.food-run-join-row {
  padding: 8px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.food-run-join-row__head,
.food-run-join-total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.food-run-join-row__name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.food-run-join-row__quantity {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;

  span {
    min-width: 2ch;
    text-align: center;
  }
}
</style>
