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
      :items="catalog.paymentMethods"
      item-value="id"
      :items-per-page="itemsPerPage"
      :hide-default-footer="fitsOnFirstPage(catalog.paymentMethods)"
    >
      <template #[`item.kind`]="{ item }">
        <span data-testid="payment-method-kind">
          {{ $t(`pages.ordersAdmin.paymentMethods.kinds.${item.kind}`) }}
        </span>
      </template>
      <template #[`item.isActive`]="{ item }">
        <VChip
          :color="item.isActive ? 'success' : undefined"
          :prepend-icon="item.isActive ? mdiCheckCircleOutline : undefined"
          size="small"
          data-testid="payment-method-status"
        >
          {{
            $t(
              item.isActive
                ? 'pages.ordersAdmin.paymentMethods.isActive'
                : 'pages.ordersAdmin.paymentMethods.isInactive',
            )
          }}
        </VChip>
      </template>
      <template #[`item.actions`]="{ item }">
        <ButtonEdit :label="item.name" @click.stop="openEdit(item)" />
        <ButtonDelete :label="item.name" @click.stop="onDelete(item)" />
      </template>
    </DataTableCards>
    <DialogPaymentMethod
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
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogPaymentMethod from '~/components/dialogs/pages/DialogPaymentMethod.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import type {
  AdminOrderCatalogPayload,
  AdminPaymentMethod,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'

interface Props {
  catalog: AdminOrderCatalogPayload
}

defineProps<Props>()
// the parent loads the catalog again
const $emit = defineEmits<{ changed: [] }>()

const $i18n = useI18n()
const $catalog = useOrderCatalogAdmin()

const headers = computed<DataTableHeader[]>(() => [
  { title: $i18n.t('pages.ordersAdmin.paymentMethods.name'), key: 'name' },
  { title: $i18n.t('pages.ordersAdmin.paymentMethods.kind'), key: 'kind' },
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
  useEditAddDialog<AdminPaymentMethod>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<AdminPaymentMethod>()
const onConfirmRemove = async (paymentMethod: AdminPaymentMethod) => {
  const success = await $catalog.apiRemovePaymentMethod(paymentMethod.id)
  if (success) {
    $emit('changed')
  }
}
</script>
