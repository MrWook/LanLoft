<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="seatingAdmin"
        :allowed="$seatingPlans.isAllowedToAdd.value"
        @add="isDialogOpen = true"
      />
    </VCol>
    <VCol v-if="$seatingPlans.isAllowedToClear.value" cols="12">
      <VBtn
        :prepend-icon="mdiSeatOutline"
        variant="tonal"
        @click="isClearDialogOpen = true"
      >
        {{ $t('pages.seatingAdmin.clearAll') }}
      </VBtn>
    </VCol>
    <VCol cols="12" class="entry-row">
      <!-- no loading bar: the list reloads on every live update, it would flash each time -->
      <DataTableCards
        :headers="headers"
        :items="data"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data)"
      >
        <template #[`item.size`]="{ item }">
          <span class="text-no-wrap">{{ hallSizeOf(item) }}</span>
        </template>
        <template #[`item.isActive`]="{ item }">
          <VChip
            v-if="item.isActive"
            color="success"
            size="small"
            :prepend-icon="mdiCheckCircleOutline"
            data-testid="seating-plan-active"
          >
            {{ $t('pages.seatingAdmin.active') }}
          </VChip>
        </template>
        <template #[`item.actions`]="{ item }">
          <div class="d-flex justify-end ga-1">
            <VBtn
              v-if="$seatingPlans.isAllowedToGet.value"
              :icon="mdiPencil"
              :to="`/admin/seating/${item.id}`"
              :aria-label="$t('edit')"
              density="compact"
              variant="plain"
            />
            <VBtn
              v-if="$seatingPlans.isAllowedToActivate.value && !item.isActive"
              :icon="mdiPlayCircleOutline"
              :aria-label="$t('pages.seatingAdmin.activate')"
              density="compact"
              variant="plain"
              @click.stop="onActivate(item)"
            />
            <ButtonDelete
              v-if="$seatingPlans.isAllowedToDelete.value && !item.isActive"
              :label="item.name"
              @click.stop="onDelete(item)"
            />
          </div>
        </template>
      </DataTableCards>
    </VCol>
    <DialogSeatingPlan
      v-if="$seatingPlans.isAllowedToAdd.value"
      v-model="isDialogOpen"
      @save="refresh"
    />
    <DialogConfirm
      v-model="isActivateDialogOpen"
      :data="activateDialogData"
      :title="$t('pages.seatingAdmin.activateDialog.header')"
      :text="
        $t('pages.seatingAdmin.activateDialog.text', {
          name: activateDialogData?.name ?? '',
        })
      "
      :confirm-text="$t('pages.seatingAdmin.activateDialog.confirm')"
      confirm-color="primary"
      @confirm="onConfirmActivate"
    />
    <DialogConfirm
      v-model="isClearDialogOpen"
      :data="null"
      :title="$t('pages.seatingAdmin.clearDialog.header')"
      :text="$t('pages.seatingAdmin.clearDialog.text')"
      :confirm-text="$t('pages.seatingAdmin.clearDialog.confirm')"
      @confirm="onConfirmClear"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import {
  mdiCheckCircleOutline,
  mdiPencil,
  mdiPlayCircleOutline,
  mdiSeatOutline,
} from '@mdi/js'
import type { DataTableHeader } from '~/types'
import type { SeatingPlanSummaryEntry } from '@repo/shared/src/api/admin/seating/listSeatingPlans.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import DialogSeatingPlan from '~/components/dialogs/pages/DialogSeatingPlan.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useSeatingPlans from '~/composables/pages/admin/useSeatingPlans'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.seatingAdmin'),
})

const $seatingPlans = useSeatingPlans()
const { data: loaded, refresh } = await useAsyncData(
  'seating-plans-admin-list',
  async () => {
    return await $seatingPlans.apiList()
  },
)
// a failed reload keeps the list shown
const data = useLastLoaded(loaded, [])
useLiveUpdates(LiveUpdateTopic.SEATING, refresh)

const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.seatingAdmin.table.name'),
    key: 'name',
  },
  {
    title: $i18n.t('pages.seatingAdmin.table.size'),
    key: 'size',
    width: 180,
    sortable: false,
  },
  {
    title: $i18n.t('pages.seatingAdmin.table.seatCount'),
    key: 'seatCount',
    width: 120,
  },
  {
    title: $i18n.t('pages.seatingAdmin.table.isActive'),
    key: 'isActive',
    width: 140,
  },
  {
    title: $i18n.t('pages.seatingAdmin.table.actions'),
    key: 'actions',
    width: 140,
    sortable: false,
    align: 'end',
  },
]

// in meters with one decimal, e.g. "12,0 × 19,6 m"
const hallSizeOf = (plan: SeatingPlanSummaryEntry) => {
  const meters = new Intl.NumberFormat($i18n.locale.value, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })
  return `${meters.format(plan.widthCm / 100)} × ${meters.format(plan.depthCm / 100)} m`
}

const isDialogOpen = ref(false)

const isActivateDialogOpen = ref(false)
const activateDialogData = ref<SeatingPlanSummaryEntry>()
const onActivate = (plan: SeatingPlanSummaryEntry) => {
  activateDialogData.value = plan
  isActivateDialogOpen.value = true
}
const onConfirmActivate = async (plan: SeatingPlanSummaryEntry) => {
  const success = await $seatingPlans.apiActivate(plan.id)
  if (success) {
    await refresh()
  }
}

const isClearDialogOpen = ref(false)
const onConfirmClear = async () => {
  await $seatingPlans.apiClear()
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<SeatingPlanSummaryEntry>()
const onConfirmRemove = async (plan: SeatingPlanSummaryEntry) => {
  const success = await $seatingPlans.apiDelete(plan.id)
  if (success) {
    await refresh()
  }
}
</script>
