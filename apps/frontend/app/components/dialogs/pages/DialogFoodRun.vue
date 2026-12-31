<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.foodRuns.dialog.header')"
    :edit-title="$t('pages.foodRuns.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol v-if="!isEdit && restaurants.length > 0" cols="12">
          <VSelect
            :model-value="model.restaurantId"
            name="restaurant"
            :items="restaurants"
            item-title="name"
            item-value="id"
            :label="$t('pages.foodRuns.dialog.restaurant')"
            :hint="$t('pages.foodRuns.dialog.restaurantHint')"
            persistent-hint
            clearable
            data-testid="food-run-dialog-restaurant"
            @update:model-value="pickRestaurant"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.foodRuns.dialog.title')"
            :counter="FOOD_RUN_TITLE_MAX_LENGTH"
            :maxlength="FOOD_RUN_TITLE_MAX_LENGTH"
            :rules="[ruleRequireText]"
            data-testid="food-run-dialog-title"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.description"
            name="description"
            :label="$t('pages.foodRuns.dialog.description')"
            :counter="ORDER_DESCRIPTION_MAX_LENGTH"
            :maxlength="ORDER_DESCRIPTION_MAX_LENGTH"
            rows="2"
            auto-grow
            data-testid="food-run-dialog-description"
          />
        </VCol>
        <VCol cols="12">
          <!-- the native picker knows no zone, its value is read as a wall clock of the party's zone -->
          <VTextField
            v-model="model.deadline"
            name="deadline"
            type="datetime-local"
            :label="$t('pages.foodRuns.dialog.deadline')"
            :hint="$t('form.partyTimeZoneHint', { timeZone })"
            persistent-hint
            :rules="[ruleRequire, ruleFutureDeadline]"
            data-testid="food-run-dialog-deadline"
          />
        </VCol>
        <VCol cols="12">
          <div class="text-subtitle-1">
            {{ $t('pages.foodRuns.dialog.menu') }}
          </div>
        </VCol>
        <VCol
          v-for="(item, index) in model.menu"
          :key="item.key"
          cols="12"
          class="food-run-menu-row"
          data-testid="food-run-menu-row"
        >
          <VTextField
            v-model="item.name"
            :name="`menu-${index}-name`"
            :label="$t('pages.foodRuns.dialog.itemName')"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleRequireText]"
            class="food-run-menu-row__name"
          />
          <VTextField
            v-model="item.price"
            :name="`menu-${index}-price`"
            :label="$t('pages.foodRuns.dialog.itemPrice')"
            inputmode="decimal"
            :rules="[rulePrice]"
            class="food-run-menu-row__price"
          />
          <VBtn
            :icon="mdiDelete"
            variant="text"
            :aria-label="$t('pages.foodRuns.dialog.removeItem')"
            data-testid="food-run-menu-remove"
            @click="removeItem(index)"
          />
        </VCol>
        <VCol cols="12">
          <VBtn
            :prepend-icon="mdiPlus"
            variant="text"
            :disabled="isMenuFull"
            data-testid="food-run-menu-add"
            @click="addItem"
          >
            {{ $t('pages.foodRuns.dialog.addItem') }}
          </VBtn>
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { mdiDelete, mdiPlus } from '@mdi/js'
import { addHours, startOfHour } from 'date-fns'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import { formatPriceInput, parseTypedPrice } from '~/utils/orderPrice'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFoodRuns from '~/composables/pages/general/useFoodRuns'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useFoodRunMenuRules from '~/composables/pages/general/useFoodRunMenuRules'
import useTimeZone from '~/composables/useTimeZone'
import { fromDateTimeField, toDateTimeField } from '~/utils/wallClock'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import type { EditFoodRunBody } from '@repo/shared/src/api/general/foodRuns/editFoodRun.schema'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  FOOD_RUN_TITLE_MAX_LENGTH,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import {
  ORDER_DESCRIPTION_MAX_LENGTH,
  ORDER_NAME_MAX_LENGTH,
} from '@repo/shared/src/api/general/orders/orderTypes'

const { ruleRequire } = useFormRules()
const { ruleRequireText, rulePrice } = useFoodRunMenuRules()

interface Props {
  modelValue: boolean
  data?: GetFoodRunResponse
}

interface MenuRow {
  // Keeps the fields of a row apart from those of the next one when a row in between is removed.
  key: number
  // The id of a saved item, which the edit keeps along with the lines ordered on it.
  id?: number
  // The saved item as the dialog opened on it, so the edit sends only the fields the host changed.
  saved?: { name: string; price: number }
  name: string
  // The euros as typed, e.g. "9,50".
  price: string
}

interface FoodRunForm {
  title: string
  description: string
  // The wall clock of the datetime-local field in the party's zone, e.g. "2026-11-24T19:00".
  deadline: string
  menu: MenuRow[]
  // The saved restaurant the run starts from, which the create links the run to.
  restaurantId: number | null
  // The saved items the host removed, the edit's only way to remove one.
  removedMenuItemIds: number[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $foodRuns = useFoodRuns()
const $restaurants = useRestaurants()
const { timeZone, inTimeZone } = useTimeZone()

const isEdit = computed(() => Boolean(props.data))

let nextRowKey = 0
const createRow = (item?: { id: number; name: string; price: number }) => ({
  key: nextRowKey++,
  ...(item
    ? {
        id: item.id,
        saved: { name: item.name, price: item.price },
        name: item.name,
        price: formatPriceInput(item.price),
      }
    : { name: '', price: '' }),
})

// A dish of a restaurant is new to the run, so it has no id.
const createRowOfRestaurant = (item: { name: string; price: number }) => ({
  key: nextRowKey++,
  name: item.name,
  price: formatPriceInput(item.price),
})

const toLocalDateTime = (date: Date) => toDateTimeField(date, timeZone.value)
// The instant of a field's wall clock, an invalid date for an empty or unreadable one.
const instantOf = (value: string) => fromDateTimeField(value, timeZone.value)

const createEmptyForm = (): FoodRunForm => ({
  title: '',
  description: '',
  // The hour starts in the party's zone, which differs from the device's by more than whole hours in some zones.
  deadline: toLocalDateTime(
    startOfHour(addHours(new Date(), 1), { in: inTimeZone.value }),
  ),
  // A run may start without a dish, the participants add theirs.
  menu: [],
  restaurantId: null,
  removedMenuItemIds: [],
})

const createFormOf = (run: GetFoodRunResponse): FoodRunForm => ({
  title: run.title,
  description: run.description,
  deadline: toLocalDateTime(new Date(run.deadline)),
  menu: run.menu.map((item) => createRow(item)),
  restaurantId: null,
  removedMenuItemIds: [],
})

const createForm = () =>
  props.data ? createFormOf(props.data) : createEmptyForm()

// The form does not follow the run while the dialog is open: the page reloads the run on every live update, which
// would wipe what the host is typing.
const model = ref<FoodRunForm>(createForm())

// Only a new run starts from a restaurant. The list is read at every opening, since a host may have saved one since.
const restaurants = ref<Restaurant[]>([])
const loadRestaurants = async () => {
  if (!isEdit.value) {
    restaurants.value = await $restaurants.list()
  }
}

watch(isDialogOpen, async (isOpen) => {
  // Every opening starts from the saved run, so edits the host closed the dialog on are gone. A new run gets the next
  // hour as its deadline, which a dialog left alive since an earlier opening has outlived.
  if (isOpen) {
    model.value = createForm()
    await loadRestaurants()
  }
})
onMounted(async () => {
  if (isDialogOpen.value) {
    await loadRestaurants()
  }
})

// A picked restaurant replaces the dishes, a cleared one only lets go of the link and keeps what the host has now.
const pickRestaurant = (id: number | null) => {
  const restaurant = restaurants.value.find((entry) => entry.id === id)
  model.value.restaurantId = restaurant?.id ?? null
  if (restaurant) {
    model.value.menu = restaurant.menu.map(({ name, price }) =>
      createRowOfRestaurant({ name, price }),
    )
  }
}

// The server refuses a new run whose deadline passed. An edit may keep a deadline that passed, the host extends it or
// the run stops taking orders.
const isDeadlineValid = (value: string) =>
  isEdit.value || instantOf(value) > new Date()
const ruleFutureDeadline = (value: string) =>
  !value ||
  isDeadlineValid(value) ||
  $i18n.t('pages.foodRuns.dialog.deadlineFuture')

// The dishes the menu holds once the host saves: on an edit, the run's menu as the page has it now, since participants
// add and remove dishes while the dialog is open, without the dishes the host removed, plus the host's new rows.
const menuCount = computed(() => {
  const newRows = model.value.menu.filter((row) => row.id === undefined)
  if (!props.data) {
    return newRows.length
  }
  const { removedMenuItemIds } = model.value
  const kept = props.data.menu.filter(
    (item) => !removedMenuItemIds.includes(item.id),
  )
  return kept.length + newRows.length
})
const isMenuFull = computed(() => menuCount.value >= FOOD_RUN_MENU_MAX_ITEMS)

const addItem = () => {
  if (!isMenuFull.value) {
    model.value.menu.push(createRow())
  }
}

const removeItem = (index: number) => {
  const removed = model.value.menu.splice(index, 1).at(0)
  if (removed?.id !== undefined) {
    model.value.removedMenuItemIds.push(removed.id)
  }
}

const toItem = ({ name, price }: MenuRow) => ({
  name: name.trim(),
  // The form validated every price before it emitted.
  price: parseTypedPrice(price) ?? 0,
})

// Only the fields the host changed, so a participant's change to the other field of the dish stays.
const toChange = (row: MenuRow & { id: number }) => {
  const { name, price } = toItem(row)
  return {
    id: row.id,
    ...(name === row.saved?.name ? {} : { name }),
    ...(price === row.saved?.price ? {} : { price }),
  }
}

const toRun = () => ({
  title: model.value.title.trim(),
  description: model.value.description.trim(),
  deadline: instantOf(model.value.deadline).toISOString(),
})

// Participants add and change dishes while the dialog is open, so the edit sends only what the host changed: a dish
// it leaves out stays as it is on the server, instead of going back to what the dialog saw when it opened.
const toEditBody = (): EditFoodRunBody => ({
  ...toRun(),
  addedMenuItems: model.value.menu
    .filter((row) => row.id === undefined)
    .map(toItem),
  changedMenuItems: model.value.menu
    .flatMap((row) =>
      row.id === undefined ? [] : [toChange({ ...row, id: row.id })],
    )
    .filter((change) => Object.keys(change).length > 1),
  removedMenuItemIds: model.value.removedMenuItemIds,
})

const dialogClose = () => {
  isDialogOpen.value = false
}

// Another host or an admin deleted the restaurant meanwhile. The dishes stay, so the host may start the run without it,
// and the toast tells what happened.
const forgetDeletedRestaurant = (code: unknown) => {
  if (code === 'restaurantUnknown') {
    model.value.restaurantId = null
    void loadRestaurants()
  }
  return false
}

const onSave = async () => {
  // The rule may have been checked a while before the click, so the deadline is checked again against the clock.
  if (!isDeadlineValid(model.value.deadline)) {
    return
  }
  const { restaurantId } = model.value
  const id = await $foodRuns.create(
    {
      ...toRun(),
      menu: model.value.menu.map(toItem),
      ...(restaurantId === null ? {} : { restaurantId }),
    },
    forgetDeletedRestaurant,
  )
  if (id !== null) {
    $emit('save', id)
    model.value = createEmptyForm()
    dialogClose()
  }
}

const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const success = await $foodRuns.edit(data.id, toEditBody())
  if (success) {
    $emit('edit')
    dialogClose()
  }
}
</script>

<style lang="scss" scoped>
.food-run-menu-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.food-run-menu-row__name {
  flex: 1 1 auto;
}

.food-run-menu-row__price {
  flex: 0 0 9rem;
}
</style>
