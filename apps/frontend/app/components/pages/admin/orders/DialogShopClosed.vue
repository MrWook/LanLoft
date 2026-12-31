<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.ordersAdmin.counter.shopClose.title')"
    :btn-primary-text="$t('pages.ordersAdmin.counter.shopClose.save')"
    :is-loading="isSaving"
    :max-width="480"
    @save="onSave"
  >
    <template #default>
      <p class="mb-4">
        {{ $t('pages.ordersAdmin.counter.shopClose.hint') }}
      </p>
      <VTextField
        v-model="reason"
        name="reason"
        :label="$t('pages.ordersAdmin.counter.shopClose.reason')"
        :counter="SHOP_CLOSED_REASON_MAX_LENGTH"
        :maxlength="SHOP_CLOSED_REASON_MAX_LENGTH"
        data-testid="shop-closed-reason-input"
      />
      <VTextField
        v-model="reopensAt"
        name="reopensAt"
        type="datetime-local"
        :label="$t('pages.ordersAdmin.counter.shopClose.reopensAt')"
        :hint="$t('pages.ordersAdmin.counter.shopClose.reopensAtHint')"
        :rules="[ruleReopensAt]"
        persistent-hint
        clearable
        data-testid="shop-closed-reopens-input"
      />
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useTimeZone from '~/composables/useTimeZone'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { fromWallClock } from '~/utils/wallClock'
import {
  type CounterOpenPayload,
  SHOP_CLOSED_REASON_MAX_LENGTH,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'

// The counter closes the shop: a reason the attendees read and the time the shop is expected to open again
interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  // what the shop holds after the change
  'saved': [payload: CounterOpenPayload]
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $counter = useOrderCounter()
const { timeZone } = useTimeZone()

const reason = ref('')
// a wall clock of the party's zone as the field types it ('yyyy-MM-ddTHH:mm'), empty without a time
const reopensAt = ref<string | null>('')

// The form starts empty whenever the dialog opens, not from what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    reason.value = ''
    reopensAt.value = ''
  }
})

const toInstant = (value: string | null) =>
  value ? fromWallClock(value.replace('T', ' '), timeZone.value) : null

// The backend refuses a time that has passed as well; here the field says so before the save.
const ruleReopensAt = (value: string | null) => {
  const instant = toInstant(value)
  return instant === null || instant.getTime() > Date.now()
    ? true
    : $i18n.t('fetch.errors.shopReopensInPast')
}

// The button is disabled while the request is on its way, so a second click can't send it twice
const isSaving = ref(false)
const onSave = async () => {
  const instant = toInstant(reopensAt.value)
  if (instant !== null && instant.getTime() <= Date.now()) {
    return
  }
  isSaving.value = true
  try {
    const response = await $counter.apiSetOpen({
      isClosed: true,
      reason: reason.value.trim(),
      reopensAt: instant?.toISOString() ?? null,
    })
    if (response) {
      $emit('saved', response)
      isDialogOpen.value = false
    }
  } finally {
    isSaving.value = false
  }
}
</script>
