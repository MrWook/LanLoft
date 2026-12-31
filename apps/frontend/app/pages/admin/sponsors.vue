<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="sponsorsAdmin"
        :allowed="$sponsors.isAllowedToAdd.value"
        @add="onAdd"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
      <!-- no loading bar: the list reloads on every live update, it would flash each time -->
      <DataTableCards
        :headers="headers"
        :items="data"
        item-value="id"
        :items-per-page="-1"
        hide-default-footer
      >
        <template #[`item.logoUrl`]="{ item }">
          <img
            v-if="item.logoUrl"
            :src="sponsorLogoUrl(item.logoUrl)"
            :alt="item.name"
            class="sponsor-logo"
            data-testid="sponsor-logo"
          />
          <!-- the start page and the big screen show the name in its place, the row says so instead of an empty cell -->
          <div
            v-else
            class="sponsor-logo-missing text-caption text-medium-emphasis"
            data-testid="sponsor-logo-missing"
          >
            <VIcon :icon="mdiImageOffOutline" size="small" />
            {{ $t('pages.sponsorsAdmin.noLogo') }}
          </div>
        </template>
        <template #[`item.link`]="{ item }">
          <!-- the schema lets only http and https links through, so the link can be opened as it is -->
          <a
            v-if="item.link"
            :href="item.link"
            target="_blank"
            rel="noopener noreferrer"
            class="sponsor-link"
            data-testid="sponsor-link"
          >
            {{ item.link }}
          </a>
        </template>
        <template #[`item.clicks`]="{ item }">
          <span data-testid="sponsor-clicks">{{ item.clicks }}</span>
        </template>
        <template #[`item.actions`]="{ item }">
          <div class="d-flex justify-end ga-1">
            <template v-if="$sponsors.isAllowedToEdit.value">
              <VBtn
                :icon="mdiArrowUp"
                :aria-label="$t('pages.sponsorsAdmin.moveUp')"
                :disabled="isMoving || data[0]?.id === item.id"
                data-testid="sponsor-move-up"
                density="compact"
                variant="plain"
                @click.stop="onMove(item, -1)"
              />
              <VBtn
                :icon="mdiArrowDown"
                :aria-label="$t('pages.sponsorsAdmin.moveDown')"
                :disabled="isMoving || data[data.length - 1]?.id === item.id"
                data-testid="sponsor-move-down"
                density="compact"
                variant="plain"
                @click.stop="onMove(item, 1)"
              />
              <ButtonEdit :label="item.name" @click.stop="onEdit(item)" />
            </template>
            <ButtonDelete
              v-if="$sponsors.isAllowedToDelete.value"
              :label="item.name"
              @click.stop="onDelete(item)"
            />
          </div>
        </template>
      </DataTableCards>
    </VCol>
    <DialogSponsor
      v-if="$sponsors.isAllowedToAdd.value || $sponsors.isAllowedToEdit.value"
      v-model="isDialogOpen"
      :data="dialogData"
      @saved="refresh"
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
import { mdiArrowDown, mdiArrowUp, mdiImageOffOutline } from '@mdi/js'
import DataTableCards from '~/components/common/DataTableCards.vue'
import type { DataTableHeader } from '~/types'
import type { AdminSponsorEntry } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogSponsor from '~/components/pages/admin/sponsors/DialogSponsor.vue'
import useSponsorsAdmin from '~/composables/pages/admin/useSponsorsAdmin'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import sponsorLogoUrl from '~/utils/sponsorLogoUrl'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.admin.sponsorsAdmin')),
})

const $sponsors = useSponsorsAdmin()
const { data: loaded, refresh } = await useAsyncData(
  'sponsors-admin-list',
  async () => {
    return await $sponsors.apiList()
  },
)
// a failed reload keeps the list shown
const data = useLastLoaded(loaded, [])
const isLoadFailed = useLoadFailed(loaded)
useLiveUpdates(LiveUpdateTopic.SPONSORS, refresh)

// the list is in the order of the start page and the big screen, so no column sorts it
const headers: DataTableHeader[] = [
  {
    title: '',
    key: 'logoUrl',
    width: 120,
    sortable: false,
  },
  {
    title: $i18n.t('pages.sponsorsAdmin.table.name'),
    key: 'name',
    sortable: false,
  },
  {
    title: $i18n.t('pages.sponsorsAdmin.table.link'),
    key: 'link',
    sortable: false,
  },
  {
    title: $i18n.t('pages.sponsorsAdmin.table.clicks'),
    key: 'clicks',
    sortable: false,
    align: 'end',
  },
  {
    title: $i18n.t('pages.sponsorsAdmin.table.actions'),
    key: 'actions',
    width: 200,
    sortable: false,
    align: 'end',
  },
]

const isDialogOpen = ref(false)
// null adds a sponsor
const dialogData = ref<AdminSponsorEntry | null>(null)
const onAdd = () => {
  dialogData.value = null
  isDialogOpen.value = true
}
const onEdit = (sponsor: AdminSponsorEntry) => {
  dialogData.value = sponsor
  isDialogOpen.value = true
}

// Moving sends every id in the new order. The buttons wait for the answer, so a second click can't send a list that
// was made from the old order.
const isMoving = ref(false)
const onMove = async (sponsor: AdminSponsorEntry, step: -1 | 1) => {
  const ids = data.value.map(({ id }) => id)
  const from = ids.indexOf(sponsor.id)
  const to = from + step
  if (from === -1 || to < 0 || to >= ids.length) {
    return
  }
  ;[ids[from], ids[to]] = [ids[to], ids[from]]
  isMoving.value = true
  try {
    const success = await $sponsors.apiOrder(ids)
    if (success) {
      await refresh()
    }
  } finally {
    isMoving.value = false
  }
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<AdminSponsorEntry>()
const onConfirmRemove = async (sponsor: AdminSponsorEntry) => {
  const success = await $sponsors.apiDelete(sponsor.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.sponsor-logo {
  display: block;
  max-width: 96px;
  max-height: 48px;
  object-fit: contain;
}

.sponsor-logo-missing {
  display: flex;
  align-items: center;
  gap: 4px;
}

.sponsor-link {
  // a long address does not widen the table
  overflow-wrap: anywhere;
}
</style>
