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
    <!-- no loading bar: the catalog reloads on every live update, it would flash each time -->
    <DataTableCards
      :headers="headers"
      :items="catalog.items"
      item-value="id"
      :items-per-page="itemsPerPage"
      :hide-default-footer="fitsOnFirstPage(catalog.items)"
    >
      <template #[`item.imagePath`]="{ item }">
        <!-- the name is in the next cell, so the image is decoration -->
        <ImageWithFallback
          v-if="item.imagePath"
          alt=""
          width="48"
          height="48"
          cover
          class="my-1 rounded"
          :src="$config.public.publicUrl + item.imagePath"
          data-testid="item-image"
        />
      </template>
      <template #[`item.price`]="{ item }">
        {{ $n(item.price / 100, 'currency') }}
      </template>
      <template #[`item.stock`]="{ item }">
        <span data-testid="item-stock">
          {{
            item.stock === null
              ? $t('pages.ordersAdmin.items.unlimited')
              : item.stock
          }}
        </span>
        <!-- the restock alert went out and the stock has not reached the minimum since -->
        <VChip
          v-if="item.restockAlertedAt !== null"
          color="warning"
          size="small"
          class="ml-2"
          data-testid="item-short"
        >
          {{ $t('pages.ordersAdmin.items.short') }}
        </VChip>
      </template>
      <template #[`item.isActive`]="{ item }">
        <VChip
          :color="statusColor(statusOf(item))"
          :prepend-icon="
            statusOf(item) === 'active' ? mdiCheckCircleOutline : undefined
          "
          size="small"
          data-testid="item-status"
        >
          {{ $t(statusText[statusOf(item)]) }}
        </VChip>
      </template>
      <template #[`item.actions`]="{ item }">
        <ButtonEdit :label="item.name" @click.stop="openEdit(item)" />
        <ButtonDelete :label="item.name" @click.stop="onDelete(item)" />
      </template>
    </DataTableCards>
    <DialogOrderItem
      v-if="$catalog.isAllowedToEdit.value"
      v-model="isDialogEditAddOpen"
      :data="editData ?? null"
      @saved="$emit('changed')"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import { mdiCheckCircleOutline, mdiPlus } from '@mdi/js'
import type { DataTableHeader } from '~/types'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogOrderItem from '~/components/dialogs/pages/DialogOrderItem.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import {
  type CatalogStatus,
  itemStatus,
  catalogStatusColor as statusColor,
} from '~/utils/catalogStatus'
import type {
  AdminOrderCatalogPayload,
  AdminOrderItem,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'

interface Props {
  catalog: AdminOrderCatalogPayload
}

defineProps<Props>()
// the parent loads the catalog again
const $emit = defineEmits<{ changed: [] }>()

const $i18n = useI18n()
const $config = useRuntimeConfig()
const $catalog = useOrderCatalogAdmin()

const statusOf = itemStatus
const statusText: Record<CatalogStatus, string> = {
  active: 'pages.ordersAdmin.items.isActive',
  soldOut: 'pages.ordersAdmin.items.soldOut',
  inactive: 'pages.ordersAdmin.items.isInactive',
}

const headers = computed<DataTableHeader[]>(() => [
  { title: '', key: 'imagePath', sortable: false, width: 72 },
  { title: $i18n.t('pages.ordersAdmin.items.name'), key: 'name' },
  { title: $i18n.t('pages.ordersAdmin.items.price'), key: 'price' },
  { title: $i18n.t('pages.ordersAdmin.items.stock'), key: 'stock' },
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

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<AdminOrderItem>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<AdminOrderItem>()
const onConfirmRemove = async (item: AdminOrderItem) => {
  const success = await $catalog.apiRemoveItem(item.id)
  if (success) {
    $emit('changed')
  }
}
</script>
