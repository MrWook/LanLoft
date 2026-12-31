<template>
  <div>
    <div v-if="$catalog.isAllowedToEdit.value" class="d-flex justify-end mb-4">
      <VBtn
        color="primary"
        :prepend-icon="mdiPlus"
        data-testid="dialog-open-add"
        @click="openAdd"
      >
        {{ $t('add') }}
      </VBtn>
    </div>
    <!-- An empty table would read as no discounts, so a failed first load says so instead. -->
    <LoadFailed v-if="isLoadFailed" :on-retry="refresh" />
    <DataTableCards
      v-else
      :headers="headers"
      :items="discounts"
      item-value="id"
      :items-per-page="itemsPerPage"
      :hide-default-footer="fitsOnFirstPage(discounts)"
    >
      <template #[`item.value`]="{ item }">
        <span data-testid="discount-value">{{ valueText(item) }}</span>
      </template>
      <template #[`item.targets`]="{ item }">
        <span data-testid="discount-targets">{{ targetNames(item) }}</span>
      </template>
      <template #[`item.window`]="{ item }">
        <div data-testid="discount-window">
          <div>
            {{ $d(new Date(item.startsAt), 'dateDayTime') }} –
            {{ $d(new Date(item.endsAt), 'dateDayTime') }}
          </div>
          <div v-if="item.dailyFrom !== null && item.dailyUntil !== null">
            {{
              $i18n.t('pages.ordersAdmin.discounts.daily', {
                from: item.dailyFrom,
                until: item.dailyUntil,
              })
            }}
          </div>
        </div>
      </template>
      <template #[`item.isActive`]="{ item }">
        <VChip
          :color="item.isActive ? 'success' : undefined"
          :prepend-icon="item.isActive ? mdiCheckCircleOutline : undefined"
          size="small"
          data-testid="discount-status"
        >
          {{
            $t(
              item.isActive
                ? 'pages.ordersAdmin.discounts.active'
                : 'pages.ordersAdmin.discounts.inactive',
            )
          }}
        </VChip>
      </template>
      <template #[`item.actions`]="{ item }">
        <VBtn
          v-if="$announcements.isAllowedToAdd.value"
          :icon="mdiBullhornOutline"
          :aria-label="$t('pages.ordersAdmin.discounts.announce')"
          :title="$t('pages.ordersAdmin.discounts.announce')"
          variant="text"
          size="small"
          data-testid="discount-announce"
          @click.stop="openAnnouncement(item)"
        />
        <ButtonEdit :label="item.name" @click.stop="openEdit(item)" />
        <ButtonDelete :label="item.name" @click.stop="onDelete(item)" />
      </template>
    </DataTableCards>
    <DialogDiscount
      v-if="$catalog.isAllowedToEdit.value"
      v-model="isDialogEditAddOpen"
      :data="editData ?? null"
      :catalog="catalog"
      @saved="refresh()"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
    <DialogAnnouncement
      v-if="$announcements.isAllowedToAdd.value"
      v-model="isAnnouncementOpen"
      :template="announcementText"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiBullhornOutline, mdiCheckCircleOutline, mdiPlus } from '@mdi/js'
import DataTableCards from '~/components/common/DataTableCards.vue'
import LoadFailed from '~/components/common/LoadFailed.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogAnnouncement from '~/components/dialogs/pages/DialogAnnouncement.vue'
import DialogDiscount from '~/components/pages/admin/orders/DialogDiscount.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import type { DataTableHeader } from '~/types'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  type Discount,
  type DiscountTarget,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import { ITEM_TAGS } from '@repo/shared/src/api/general/orders/itemTags'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface Props {
  // the names of the targets come from the catalog the page loaded
  catalog: AdminOrderCatalogPayload
}

const props = defineProps<Props>()

const $i18n = useI18n()
const $catalog = useOrderCatalogAdmin()
const $announcements = useAnnouncements()

// A reload follows every change of the orders and each save here, so two can overlap: only the newest answer counts
const newestRequest = useNewestRequest()
const { data, refresh } = await useAsyncData(
  'admin-orders-discounts',
  async () => await newestRequest(async () => await $catalog.apiDiscounts()),
)
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

const isLoadFailed = useLoadFailed(data)
// a failed reload keeps the list shown
const discounts = useLastLoaded<Discount[]>(data, [])

const headers = computed<DataTableHeader[]>(() => [
  { title: $i18n.t('pages.ordersAdmin.discounts.name'), key: 'name' },
  {
    title: $i18n.t('pages.ordersAdmin.discounts.value'),
    key: 'value',
    sortable: false,
  },
  {
    title: $i18n.t('pages.ordersAdmin.discounts.targets'),
    key: 'targets',
    sortable: false,
  },
  {
    title: $i18n.t('pages.ordersAdmin.discounts.window'),
    key: 'window',
    sortable: false,
  },
  { title: $i18n.t('pages.ordersAdmin.status'), key: 'isActive' },
  ...($catalog.isAllowedToEdit.value
    ? [
        {
          title: $i18n.t('pages.ordersAdmin.actions'),
          key: 'actions',
          sortable: false,
        },
      ]
    : []),
])

const valueText = (discount: Discount): string => {
  switch (discount.kind) {
    case DiscountKind.PERCENT:
      return $i18n.t('pages.ordersAdmin.discounts.percentValue', {
        value: discount.value,
      })
    case DiscountKind.FIXED_PRICE:
      return $i18n.n(discount.value / 100, 'currency')
    default: {
      const unknownKind: never = discount.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}

// A target the catalog no longer holds (removed meanwhile) is left out rather than shown without a name
const targetName = (target: DiscountTarget): string | null => {
  switch (target.kind) {
    case DiscountTargetKind.ITEM:
      return (
        props.catalog.items.find((item) => item.id === target.targetId)?.name ??
        null
      )
    case DiscountTargetKind.ITEM_GROUP:
      return (
        props.catalog.bundles.find((bundle) => bundle.id === target.targetId)
          ?.name ?? null
      )
    case DiscountTargetKind.ITEM_TAG: {
      const tag = ITEM_TAGS.find(
        (candidate) => candidate.id === target.targetId,
      )
      return tag ? $i18n.t(`pages.orders.tags.${tag.key}`) : null
    }
    default: {
      const unknownKind: never = target.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}
const targetNames = (discount: Discount): string =>
  discount.targets
    .map(targetName)
    .filter((name) => name !== null)
    .join(', ')

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<Discount>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Discount>()
const onConfirmRemove = async (discount: Discount) => {
  const success = await $catalog.apiRemoveDiscount(discount.id)
  if (success) {
    await refresh()
  }
}

// The announcement says until when the discount runs: a daily window ends at its clock time every day, any other at
// the end of its range, in the party's zone as every date of the app
const announcementTime = (discount: Discount): string =>
  discount.dailyUntil ?? $i18n.d(new Date(discount.endsAt), 'dateDayTime')

const announcementOf = (discount: Discount): string => {
  const { name } = discount
  const items = targetNames(discount)
  const time = announcementTime(discount)
  switch (discount.kind) {
    case DiscountKind.PERCENT:
      return $i18n.t('pages.ordersAdmin.discounts.announcePercent', {
        name,
        items,
        value: discount.value,
        time,
      })
    case DiscountKind.FIXED_PRICE:
      return $i18n.t('pages.ordersAdmin.discounts.announceFixedPrice', {
        name,
        items,
        price: $i18n.n(discount.value / 100, 'currency'),
        time,
      })
    default: {
      const unknownKind: never = discount.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}

const isAnnouncementOpen = ref(false)
const announcementText = ref<string | null>(null)
const openAnnouncement = (discount: Discount) => {
  announcementText.value = announcementOf(discount)
  isAnnouncementOpen.value = true
}
</script>
