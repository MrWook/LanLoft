<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.restaurants.admin.editHeader')"
    :edit-title="$t('pages.restaurants.admin.editHeader')"
    is-edit
    :on-edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol v-if="isChangedMeanwhile" cols="12">
          <VAlert
            type="warning"
            variant="tonal"
            data-testid="restaurant-changed"
          >
            {{ $t('pages.restaurants.admin.changedMeanwhile') }}
          </VAlert>
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.restaurants.name')"
            :counter="RESTAURANT_NAME_MAX_LENGTH"
            :maxlength="RESTAURANT_NAME_MAX_LENGTH"
            :rules="[ruleRequireText]"
            data-testid="restaurant-name"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.phone"
            name="phone"
            type="tel"
            :label="$t('pages.restaurants.phone')"
            :counter="RESTAURANT_PHONE_MAX_LENGTH"
            :maxlength="RESTAURANT_PHONE_MAX_LENGTH"
            data-testid="restaurant-phone"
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
          class="restaurant-menu-row"
          data-testid="restaurant-menu-row"
        >
          <VTextField
            v-model="item.name"
            :name="`menu-${index}-name`"
            :label="$t('pages.foodRuns.dialog.itemName')"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleRequireText]"
            class="restaurant-menu-row__name"
          />
          <VTextField
            v-model="item.price"
            :name="`menu-${index}-price`"
            :label="$t('pages.foodRuns.dialog.itemPrice')"
            inputmode="decimal"
            :rules="[rulePrice]"
            class="restaurant-menu-row__price"
          />
          <VBtn
            :icon="mdiDelete"
            variant="text"
            :aria-label="$t('pages.foodRuns.dialog.removeItem')"
            data-testid="restaurant-menu-remove"
            @click="removeItem(index)"
          />
        </VCol>
        <VCol cols="12">
          <!-- a restaurant without a dish is refused, the menu has no field to say so -->
          <p
            v-if="!model.menu.length"
            class="text-error text-body-2 mb-2"
            role="alert"
            data-testid="restaurant-menu-empty"
          >
            {{ $t('pages.restaurants.admin.menuRequired') }}
          </p>
          <VBtn
            :prepend-icon="mdiPlus"
            variant="text"
            :disabled="isMenuFull"
            data-testid="restaurant-menu-add"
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
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFoodRunMenuRules from '~/composables/pages/general/useFoodRunMenuRules'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { formatPriceInput, parseTypedPrice } from '~/utils/orderPrice'
import { FOOD_RUN_MENU_MAX_ITEMS } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { ORDER_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/orders/orderTypes'
import {
  RESTAURANT_NAME_MAX_LENGTH,
  RESTAURANT_PHONE_MAX_LENGTH,
  type Restaurant,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'

const { ruleRequireText, rulePrice } = useFoodRunMenuRules()

interface Props {
  modelValue: boolean
  data: Restaurant | null
}

interface MenuRow {
  // Dish names may repeat, so a row is told apart by this key.
  key: number
  name: string
  // The euros as typed, e.g. "9,50".
  price: string
}

interface RestaurantForm {
  name: string
  phone: string
  menu: MenuRow[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'edit', 'changed'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $restaurants = useRestaurants()

let nextRowKey = 0
const createRow = (item?: { name: string; price: number }): MenuRow => ({
  key: nextRowKey++,
  name: item?.name ?? '',
  price: item ? formatPriceInput(item.price) : '',
})

const createForm = (): RestaurantForm => ({
  name: props.data?.name ?? '',
  phone: props.data?.phone ?? '',
  menu: (props.data?.menu ?? []).map((item) => createRow(item)),
})

const model = ref<RestaurantForm>(createForm())

// Someone saved the restaurant while this form was open: the form keeps what was typed, and the next save, which
// sends the update time of the restaurant the page reloaded, replaces their change
const isChangedMeanwhile = ref(false)

// Every opening starts from the saved restaurant, so edits the dialog was closed on are gone.
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
    isChangedMeanwhile.value = false
  }
})

const isMenuFull = computed(
  () => model.value.menu.length >= FOOD_RUN_MENU_MAX_ITEMS,
)

const addItem = () => {
  if (!isMenuFull.value) {
    model.value.menu.push(createRow())
  }
}

const removeItem = (index: number) => {
  model.value.menu.splice(index, 1)
}

const onEdit = async () => {
  // the alert under the menu says why, the backend would refuse it as well
  if (!props.data || !model.value.menu.length) {
    return
  }
  const phone = model.value.phone.trim()
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
  const refusal = { isChanged: false }
  const isEdited = await $restaurants.edit(
    props.data.id,
    {
      name: model.value.name.trim(),
      phone: phone === '' ? null : phone,
      // The edit replaces the whole menu. The form validated every price before it emitted.
      menu: model.value.menu.map(({ name, price }) => ({
        name: name.trim(),
        price: parseTypedPrice(price) ?? 0,
      })),
      loadedUpdatedAt: props.data.updatedAt,
    },
    (code) => {
      refusal.isChanged = code === 'restaurantChanged'
      // The alert above the form says why the edit was refused, so a toast would only repeat it (as on the launcher).
      return refusal.isChanged
    },
  )
  if (isEdited) {
    $emit('edit')
    isDialogOpen.value = false
    return
  }
  // A restaurant that changed meanwhile keeps the form open with what was typed: the page reloads the list and hands
  // the dialog the restaurant as it is now, whose update time the next save sends.
  if (refusal.isChanged) {
    isChangedMeanwhile.value = true
    $emit('changed')
  }
}
</script>

<style lang="scss" scoped>
.restaurant-menu-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.restaurant-menu-row__name {
  flex: 1 1 auto;
}

.restaurant-menu-row__price {
  flex: 0 0 9rem;
}
</style>
