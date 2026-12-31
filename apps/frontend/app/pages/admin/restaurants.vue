<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="restaurants"
        :title="$t('menu.admin.restaurants')"
      />
    </VCol>
    <VCol cols="12">
      <!-- no loading bar: the list reloads after every change, it would flash each time -->
      <DataTableCards
        :headers="headers"
        :items="data"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data)"
      >
        <template #[`item.phone`]="{ item }">
          {{ item.phone ?? '' }}
        </template>
        <template #[`item.dishCount`]="{ item }">
          {{ item.menu.length }}
        </template>
        <template #[`item.updatedAt`]="{ item }">
          <span class="text-no-wrap">
            {{ $d(new Date(item.updatedAt), 'dateDayTime') }}
          </span>
        </template>
        <template #[`item.actions`]="{ item }">
          <ButtonEdit :label="item.name" @click.stop="openEdit(item)" />
          <ButtonDelete :label="item.name" @click.stop="onDelete(item)" />
        </template>
      </DataTableCards>
    </VCol>
    <DialogRestaurant
      v-model="isEditDialogOpen"
      :data="editData"
      @edit="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :text="
        $t('pages.restaurants.admin.removeText', {
          name: confirmDialogData?.name,
        })
      "
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogRestaurant from '~/components/dialogs/pages/DialogRestaurant.vue'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import type { DataTableHeader } from '~/types'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.restaurants'),
})

const $restaurants = useRestaurants()
const { data, refresh } = await useAsyncData(
  'restaurants-admin-list',
  async () => await $restaurants.list(),
  {
    default() {
      return []
    },
  },
)

useLiveUpdates([LiveUpdateTopic.FOOD_RUNS], refresh)

const headers: DataTableHeader[] = [
  { title: $i18n.t('pages.restaurants.name'), key: 'name' },
  { title: $i18n.t('pages.restaurants.phone'), key: 'phone' },
  {
    title: $i18n.t('pages.restaurants.admin.dishCount'),
    key: 'dishCount',
    // the count is no field of the restaurant, so the table sorts by the menu's length
    value: 'menu.length',
  },
  { title: $i18n.t('pages.restaurants.admin.updatedAt'), key: 'updatedAt' },
  {
    title: $i18n.t('pages.restaurants.admin.actions'),
    key: 'actions',
    width: 110,
    sortable: false,
  },
]

const isEditDialogOpen = ref(false)
const editData = ref<Restaurant | null>(null)
const openEdit = (restaurant: Restaurant) => {
  editData.value = restaurant
  isEditDialogOpen.value = true
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Restaurant>()
const onConfirmRemove = async (restaurant: Restaurant) => {
  const isRemoved = await $restaurants.remove(restaurant.id)
  if (isRemoved) {
    await refresh()
  }
}
</script>
