<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.ordersAdmin.discounts.header')"
    :edit-title="$t('pages.ordersAdmin.discounts.editHeader')"
    :is-edit="isEdit"
    :is-loading="isSaving"
    @save="onSubmit"
    @edit="onSubmit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.ordersAdmin.discounts.name')"
            :hint="$t('pages.ordersAdmin.discounts.nameHint')"
            :counter="ORDER_NAME_MAX_LENGTH"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleName]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VSelect
            v-model="model.kind"
            name="kind"
            :label="$t('pages.ordersAdmin.discounts.kind')"
            :items="kindItems"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <!-- a text field, so a German keyboard's comma counts as the decimal separator of a price -->
          <VTextField
            ref="valueField"
            v-model="model.value"
            name="value"
            inputmode="decimal"
            :suffix="model.kind === DiscountKind.PERCENT ? '%' : '€'"
            :label="$t('pages.ordersAdmin.discounts.value')"
            :rules="[ruleValue]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.startsAt"
            name="startsAt"
            type="datetime-local"
            :label="$t('pages.ordersAdmin.discounts.startsAt')"
            :rules="[ruleDateTime]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            ref="endsAtField"
            v-model="model.endsAt"
            name="endsAt"
            type="datetime-local"
            :label="$t('pages.ordersAdmin.discounts.endsAt')"
            :rules="[ruleDateTime, ruleEndAfterStart]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.dailyFrom"
            name="dailyFrom"
            type="time"
            :label="$t('pages.ordersAdmin.discounts.dailyFrom')"
            :hint="$t('pages.ordersAdmin.discounts.dailyHint')"
            :rules="[ruleDailyPaired]"
            persistent-hint
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            ref="dailyUntilField"
            v-model="model.dailyUntil"
            name="dailyUntil"
            type="time"
            :label="$t('pages.ordersAdmin.discounts.dailyUntil')"
            :rules="[ruleDailyPaired]"
          />
        </VCol>
        <VCol cols="12">
          <VAutocomplete
            v-model="model.itemIds"
            name="itemIds"
            :label="$t('pages.ordersAdmin.discounts.items')"
            :items="itemOptions"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12">
          <VAutocomplete
            v-model="model.bundleIds"
            name="bundleIds"
            :label="$t('pages.ordersAdmin.discounts.bundles')"
            :items="bundleOptions"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12">
          <!-- the one message for all three pickers sits below the last of them -->
          <VAutocomplete
            ref="tagsField"
            v-model="model.tagIds"
            name="tagIds"
            :label="$t('pages.ordersAdmin.discounts.tags')"
            :hint="$t('pages.ordersAdmin.discounts.tagsHint')"
            :items="tagItems"
            :rules="[ruleTargets]"
            persistent-hint
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12">
          <VSwitch
            v-model="model.isActive"
            name="isActive"
            color="primary"
            :label="$t('pages.ordersAdmin.discounts.isActive')"
            hide-details="auto"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useTimeZone from '~/composables/useTimeZone'
import { formatPriceInput, parseTypedPrice } from '~/utils/orderPrice'
import { ITEM_TAG_KIND_ORDER, tagSelectItems } from '~/utils/itemTags'
import { ITEM_TAGS } from '@repo/shared/src/api/general/orders/itemTags'
import { fromWallClock, toWallClock } from '~/utils/wallClock'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  DISCOUNT_PERCENT_MAX,
  DISCOUNT_PERCENT_MIN,
  type Discount,
  type DiscountBody,
  DiscountKind,
  type DiscountTarget,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import {
  ORDER_NAME_MAX_LENGTH,
  ORDER_PRICE_MAX,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  modelValue: boolean
  // null adds a discount
  data: Discount | null
  // the items and bundles to pick from
  catalog: AdminOrderCatalogPayload
}

// The fields hold the texts of their inputs: the value as typed, the window as the wall clock of the party's zone
// ("2019-11-22T10:00"), the daily window as "HH:MM" or empty
interface DiscountForm {
  name: string
  kind: DiscountKind
  value: string
  startsAt: string
  endsAt: string
  dailyFrom: string
  dailyUntil: string
  isActive: boolean
  itemIds: number[]
  bundleIds: number[]
  tagIds: number[]
  // the targets the form doesn't show, as the catalog doesn't know them yet, which the save keeps
  hiddenTargets: readonly DiscountTarget[]
}

interface ValidatedField {
  validate: () => Promise<string[]>
  resetValidation: () => void
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'saved': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $catalog = useOrderCatalogAdmin()
const { timeZone } = useTimeZone()

const isEdit = computed(() => Boolean(props.data))

const toField = (iso: string) =>
  toWallClock(new Date(iso), timeZone.value).replace(' ', 'T')
// The delete of an item or bundle takes its discount targets along, so an id the catalog doesn't know is newer than the
// catalog shown (another admin added it since, or a load of the catalog failed). The form shows no chip of a bare id
// for it, and the save keeps it.
const knownIds = (kind: DiscountTargetKind): readonly number[] => {
  switch (kind) {
    case DiscountTargetKind.ITEM:
      return props.catalog.items.map(({ id }) => id)
    case DiscountTargetKind.ITEM_GROUP:
      return props.catalog.bundles.map(({ id }) => id)
    case DiscountTargetKind.ITEM_TAG:
      return ITEM_TAGS.map(({ id }) => id)
    default: {
      const unknownKind: never = kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}
const isKnown = (target: DiscountTarget) =>
  knownIds(target.kind).includes(target.targetId)
const targetIds = (
  targets: readonly DiscountTarget[],
  kind: DiscountTargetKind,
) =>
  targets
    .filter((target) => target.kind === kind && isKnown(target))
    .map((target) => target.targetId)
// The tags are fixed, so an unknown tag is gone and the save drops it
const isNewerThanCatalog = (target: DiscountTarget) =>
  target.kind !== DiscountTargetKind.ITEM_TAG && !isKnown(target)
const formatValue = (discount: Discount) =>
  discount.kind === DiscountKind.FIXED_PRICE
    ? formatPriceInput(discount.value)
    : String(discount.value)

const createForm = (): DiscountForm =>
  props.data
    ? {
        name: props.data.name,
        kind: props.data.kind,
        value: formatValue(props.data),
        startsAt: toField(props.data.startsAt),
        endsAt: toField(props.data.endsAt),
        dailyFrom: props.data.dailyFrom ?? '',
        dailyUntil: props.data.dailyUntil ?? '',
        isActive: props.data.isActive,
        itemIds: targetIds(props.data.targets, DiscountTargetKind.ITEM),
        bundleIds: targetIds(props.data.targets, DiscountTargetKind.ITEM_GROUP),
        tagIds: targetIds(props.data.targets, DiscountTargetKind.ITEM_TAG),
        hiddenTargets: props.data.targets.filter(isNewerThanCatalog),
      }
    : {
        name: '',
        kind: DiscountKind.PERCENT,
        value: '',
        startsAt: '',
        endsAt: '',
        dailyFrom: '',
        dailyUntil: '',
        isActive: true,
        itemIds: [],
        bundleIds: [],
        tagIds: [],
        hiddenTargets: [],
      }
const model = ref<DiscountForm>(createForm())

// The form shows the discount whenever the dialog opens, not what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
  }
})

const kindItems = computed(() =>
  Object.values(DiscountKind).map((kind) => ({
    title: $i18n.t(`pages.ordersAdmin.discounts.kinds.${kind}`),
    value: kind,
  })),
)
const itemOptions = computed(() =>
  props.catalog.items.map((item) => ({ title: item.name, value: item.id })),
)
const bundleOptions = computed(() =>
  props.catalog.bundles.map((bundle) => ({
    title: bundle.name,
    value: bundle.id,
  })),
)
// Each kind of tag sits under its own subheader
const tagItems = computed(() =>
  tagSelectItems(ITEM_TAG_KIND_ORDER, (key) => $i18n.t(key)),
)

const DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

// null for a value the kind doesn't take: a whole percentage in its range, or a price the catalog allows
const parseValue = (form: DiscountForm): number | null => {
  switch (form.kind) {
    case DiscountKind.PERCENT: {
      const text = form.value.trim()
      const percent = Number(text)
      return /^\d+$/.test(text) &&
        percent >= DISCOUNT_PERCENT_MIN &&
        percent <= DISCOUNT_PERCENT_MAX
        ? percent
        : null
    }
    case DiscountKind.FIXED_PRICE:
      return parseTypedPrice(form.value)
    default: {
      const unknownKind: never = form.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}
// the instant of the wall clock of a field, null for an empty or unreadable one
const parseDateTime = (value: string): Date | null =>
  DATE_TIME_PATTERN.test(value)
    ? fromWallClock(value.replace('T', ' '), timeZone.value)
    : null
const targetsOf = (form: DiscountForm): DiscountTarget[] => [
  ...form.itemIds.map((targetId) => ({
    kind: DiscountTargetKind.ITEM,
    targetId,
  })),
  ...form.bundleIds.map((targetId) => ({
    kind: DiscountTargetKind.ITEM_GROUP,
    targetId,
  })),
  ...form.tagIds.map((targetId) => ({
    kind: DiscountTargetKind.ITEM_TAG,
    targetId,
  })),
  ...form.hiddenTargets,
]

// Validation: the checks of the backend's route, so a discount it refuses (`discountInvalid`) is refused here
const priceLimits = { min: 0, max: ORDER_PRICE_MAX / 100 }
const percentLimits = { min: DISCOUNT_PERCENT_MIN, max: DISCOUNT_PERCENT_MAX }

// the backend refuses a name of only spaces as well
const ruleName = (value: string) =>
  value.trim() === '' ? $i18n.t('form.validation.required') : true
const ruleValue = (value: string) => {
  if (value.trim() === '') {
    return $i18n.t('form.validation.required')
  }
  if (parseValue(model.value) !== null) {
    return true
  }
  return model.value.kind === DiscountKind.PERCENT
    ? $i18n.t(
        'pages.ordersAdmin.discounts.validation.percentInvalid',
        percentLimits,
      )
    : $i18n.t('pages.ordersAdmin.validation.priceInvalid', priceLimits)
}
const ruleDateTime = (value: string) =>
  parseDateTime(value) === null ? $i18n.t('form.validation.required') : true
const ruleEndAfterStart = (value: string) => {
  const startsAt = parseDateTime(model.value.startsAt)
  const endsAt = parseDateTime(value)
  return startsAt === null || endsAt === null || endsAt > startsAt
    ? true
    : $i18n.t('pages.ordersAdmin.discounts.validation.endBeforeStart')
}
// both ends of the daily window or neither
const ruleDailyPaired = () =>
  (model.value.dailyFrom === '') === (model.value.dailyUntil === '')
    ? true
    : $i18n.t('pages.ordersAdmin.discounts.validation.dailyPaired')
const ruleTargets = () =>
  targetsOf(model.value).length > 0
    ? true
    : $i18n.t('pages.ordersAdmin.discounts.validation.targetsRequired')

// A rule that reads another field is checked again when that field changes, so its message doesn't outlast the cause
const valueField = ref<ValidatedField | null>(null)
const endsAtField = ref<ValidatedField | null>(null)
const dailyUntilField = ref<ValidatedField | null>(null)
const tagsField = ref<ValidatedField | null>(null)
watch(
  () => model.value.kind,
  () => {
    if (model.value.value !== '') {
      void valueField.value?.validate()
    }
  },
)
watch(
  () => model.value.startsAt,
  () => {
    if (model.value.endsAt !== '') {
      void endsAtField.value?.validate()
    }
  },
)
watch(
  () => model.value.dailyFrom,
  () => {
    if (model.value.dailyUntil !== '') {
      void dailyUntilField.value?.validate()
    }
  },
)
watch(
  () => targetsOf(model.value).length,
  (count) => {
    if (count > 0) {
      tagsField.value?.resetValidation()
    }
  },
)

// null for a form the rules refuse
const toBody = (): DiscountBody | null => {
  const form = model.value
  const value = parseValue(form)
  const startsAt = parseDateTime(form.startsAt)
  const endsAt = parseDateTime(form.endsAt)
  const targets = targetsOf(form)
  const isDaily = form.dailyFrom !== '' && form.dailyUntil !== ''
  if (
    value === null ||
    startsAt === null ||
    endsAt === null ||
    endsAt <= startsAt ||
    targets.length === 0 ||
    (isDaily &&
      (!TIME_PATTERN.test(form.dailyFrom) ||
        !TIME_PATTERN.test(form.dailyUntil))) ||
    (!isDaily && (form.dailyFrom !== '' || form.dailyUntil !== ''))
  ) {
    return null
  }
  return {
    name: form.name.trim(),
    kind: form.kind,
    value,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    dailyFrom: isDaily ? form.dailyFrom : null,
    dailyUntil: isDaily ? form.dailyUntil : null,
    isActive: form.isActive,
    targets,
  }
}

const isSaving = ref(false)
const onSubmit = async () => {
  const body = toBody()
  // the rules refuse it before, this keeps a bypassed validation from sending it
  if (!body) {
    return
  }
  isSaving.value = true
  try {
    const response = await $catalog.apiSaveDiscount(body, props.data?.id)
    if (!response) {
      return
    }
    $emit('saved')
    isDialogOpen.value = false
  } finally {
    isSaving.value = false
  }
}
</script>
