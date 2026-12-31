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
      :items="catalog.bundles"
      item-value="id"
      :items-per-page="itemsPerPage"
      :hide-default-footer="fitsOnFirstPage(catalog.bundles)"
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
          data-testid="bundle-image"
        />
      </template>
      <template #[`item.price`]="{ item }">
        {{ $n(item.price / 100, 'currency') }}
      </template>
      <template #[`item.contents`]="{ item }">
        <span data-testid="bundle-contents">{{ getContents(item) }}</span>
      </template>
      <template #[`item.isActive`]="{ item }">
        <VChip
          :color="statusColor(statusOf(item))"
          :prepend-icon="
            statusOf(item) === 'active' ? mdiCheckCircleOutline : undefined
          "
          size="small"
          data-testid="bundle-status"
        >
          {{ $t(statusText[statusOf(item)]) }}
        </VChip>
      </template>
      <template #[`item.actions`]="{ item }">
        <ButtonEdit :label="item.name" @click.stop="openEdit(item)" />
        <ButtonDelete :label="item.name" @click.stop="onDelete(item)" />
      </template>
    </DataTableCards>
    <DialogOrderBundle
      v-if="$catalog.isAllowedToEdit.value"
      v-model="isDialogEditAddOpen"
      :data="editData ?? null"
      :items="catalog.items"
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
import DialogOrderBundle from '~/components/dialogs/pages/DialogOrderBundle.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import {
  type CatalogStatus,
  bundleStatus,
  catalogStatusColor as statusColor,
} from '~/utils/catalogStatus'
import type {
  AdminOrderBundle,
  AdminOrderCatalogPayload,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'

interface Props {
  catalog: AdminOrderCatalogPayload
}

const props = defineProps<Props>()
// the parent loads the catalog again
const $emit = defineEmits<{ changed: [] }>()

const $i18n = useI18n()
const $config = useRuntimeConfig()
const $catalog = useOrderCatalogAdmin()

const statusOf = (bundle: AdminOrderBundle) =>
  bundleStatus(bundle, props.catalog.items)
const statusText: Record<CatalogStatus, string> = {
  active: 'pages.ordersAdmin.bundles.isActive',
  soldOut: 'pages.ordersAdmin.bundles.soldOut',
  inactive: 'pages.ordersAdmin.bundles.isInactive',
}

const headers = computed<DataTableHeader[]>(() => [
  { title: '', key: 'imagePath', sortable: false, width: 72 },
  { title: $i18n.t('pages.ordersAdmin.bundles.name'), key: 'name' },
  { title: $i18n.t('pages.ordersAdmin.bundles.price'), key: 'price' },
  {
    title: $i18n.t('pages.ordersAdmin.bundles.contents'),
    key: 'contents',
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

// e.g. "2× Cola, 1× Pizza"
const getContents = (bundle: AdminOrderBundle) =>
  bundle.contents
    .map((content) => `${content.quantity}× ${content.name}`)
    .join(', ')

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<AdminOrderBundle>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<AdminOrderBundle>()
const onConfirmRemove = async (bundle: AdminOrderBundle) => {
  const success = await $catalog.apiRemoveBundle(bundle.id)
  if (success) {
    $emit('changed')
  }
}
</script>
