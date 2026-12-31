<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="
      $t(
        hasCard
          ? 'pages.ordersAdmin.counter.replaceCard'
          : 'pages.ordersAdmin.counter.link',
      )
    "
    :btn-primary-text="
      $t(
        hasCard
          ? 'pages.ordersAdmin.counter.replace'
          : 'pages.ordersAdmin.counter.link',
      )
    "
    :is-loading="isLinking"
    :max-width="480"
    @save="onSave"
    @opened="focusField"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <!-- the reader types the uid and Enter, which sends the form -->
          <VTextField
            ref="uidField"
            v-model="model.uid"
            name="uid"
            :label="$t('pages.ordersAdmin.counter.card')"
            :prepend-inner-icon="mdiNfcVariant"
            :rules="[ruleRequired]"
            autocomplete="off"
          />
        </VCol>
        <VCol cols="12">
          <VAutocomplete
            ref="userField"
            v-model="model.userId"
            name="userId"
            :items="userOptions"
            :label="$t('pages.ordersAdmin.counter.user')"
            :rules="[ruleUser]"
            auto-select-first
          />
        </VCol>
        <VCol v-if="hasCard" cols="12">
          <VAlert
            type="warning"
            variant="tonal"
            density="compact"
            data-testid="balance-card-replace-hint"
          >
            {{ $t('pages.ordersAdmin.counter.replaceHint') }}
          </VAlert>
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiNfcVariant } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { BalanceAccount } from '@repo/shared/src/api/admin/orders/adminBalance.schema'

// Gives an attendee a card: the one just scanned, or a new one in place of theirs
interface Props {
  modelValue: boolean
  // the card that was scanned, null to scan it in the dialog
  uid: string | null
  // the attendee, null to pick them in the dialog
  userId: number | null
  accounts: BalanceAccount[]
}

interface CardForm {
  uid: string
  userId: number | null
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'linked': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $counter = useOrderCounter()

const createForm = (): CardForm => ({
  uid: props.uid ?? '',
  userId: props.userId,
})
const model = ref<CardForm>(createForm())

// The form shows the scan and the attendee whenever the dialog opens, not what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
  }
})

// The reader's scan goes into the card field, unless the card was scanned already: then the attendee is picked. The
// field takes the focus once the dialog has opened: before, the dialog would take it for itself.
const uidField = ref<{ focus: () => void } | null>(null)
const userField = ref<{ focus: () => void } | null>(null)
const focusField = () => {
  const field = props.uid === null ? uidField.value : userField.value
  field?.focus()
}

// the accounts come sorted by username
const userOptions = computed(() =>
  props.accounts.map((account) => ({
    title: account.username,
    value: account.userId,
  })),
)

// A card in place of the one the picked attendee holds
const hasCard = computed(() =>
  props.accounts.some(
    (account) =>
      account.userId === model.value.userId && account.cardUid !== null,
  ),
)

// the backend works out whether the uid is a valid one
const ruleRequired = (value: string) =>
  value.trim() === '' ? $i18n.t('form.validation.required') : true
const ruleUser = (value: number | null) =>
  value === null ? $i18n.t('form.validation.required') : true

// The button is disabled while the request is on its way, so a second click can't send the card twice
const isLinking = ref(false)
const onSave = async () => {
  const uid = model.value.uid.trim()
  const { userId } = model.value
  // the rules refuse it before, this keeps a bypassed validation from sending it
  if (uid === '' || userId === null) {
    return
  }
  isLinking.value = true
  try {
    const response = await $counter.apiLinkCard(userId, uid)
    if (response) {
      $emit('linked')
      isDialogOpen.value = false
    }
  } finally {
    isLinking.value = false
  }
}
</script>
