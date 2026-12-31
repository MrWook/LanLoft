<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="restaurants"
        :title="$t('menu.admin.restaurants')"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12">
      <!-- the page only edits restaurants, so an empty one says where they come from -->
      <VAlert
        v-if="!restaurants.length"
        type="info"
        variant="tonal"
        class="mb-4"
        data-testid="restaurants-empty-hint"
      >
        {{ $t('pages.restaurants.admin.emptyHint') }}
      </VAlert>
      <!-- no loading bar: the list reloads after every change, it would flash each time -->
      <DataTableCards
        :headers="headers"
        :items="restaurants"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(restaurants)"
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
      @changed="onChanged"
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
import LoadFailed from '~/components/common/LoadFailed.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogRestaurant from '~/components/dialogs/pages/DialogRestaurant.vue'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import type { DataTableHeader } from '~/types'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.admin.restaurants')),
})

const $restaurants = useRestaurants()
const { data, refresh } = await useAsyncData(
  'restaurants-admin-list',
  async () => await $restaurants.listOrNull(),
)
// A failed reload, e.g. on a live update during a hiccup, keeps the table as it was instead of emptying it
const restaurants = useLastLoaded<Restaurant[]>(data, [])
const isLoadFailed = useLoadFailed(data)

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
// An edit refused since the restaurant changed meanwhile: the open dialog gets it as reloaded, so the next save sends
// its current update time. Only then, so a live update never lets a save overwrite a change unseen. The dialog keeps
// its form: it fills it only when it opens.
const onChanged = async () => {
  await refresh()
  const editing = editData.value
  if (editing) {
    editData.value =
      restaurants.value.find((restaurant) => restaurant.id === editing.id) ??
      editing
  }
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
