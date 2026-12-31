<template>
  <div>
    <DataTableCards
      v-if="items.length"
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="items"
      item-value="id"
      :items-per-page="itemsPerPage"
      :hide-default-footer="fitsOnFirstPage(items)"
    >
      <template #[`item.sendAt`]="{ item }">
        <!-- $d formats in the time zone of the party -->
        <span class="text-no-wrap">
          {{ $d(new Date(item.sendAt), 'dateDayTime') }}
        </span>
        <div
          v-if="item.repeatEveryHours !== null"
          class="d-flex align-center ga-1 text-caption text-medium-emphasis"
          data-testid="scheduled-repeat"
        >
          <VIcon :icon="mdiRepeat" size="x-small" />
          {{
            item.repeatEveryHours === REPEAT_MAX_HOURS
              ? $t('pages.announcementsAdmin.repeatDaily')
              : $t('pages.announcementsAdmin.repeatHours', {
                  n: item.repeatEveryHours,
                })
          }}
        </div>
        <!-- The scheduler kept it rather than send it this late: an edit sets a new time, send now sends it, delete
          dismisses it -->
        <div
          v-if="item.missedAt !== null"
          class="d-flex align-center ga-1 text-caption text-error"
          data-testid="scheduled-missed"
        >
          <VIcon :icon="mdiAlertCircleOutline" size="x-small" />
          {{ $t('pages.announcementsAdmin.missed') }}
        </div>
      </template>
      <template #[`item.message`]="{ item }">
        <!-- typed into a textarea, so it keeps its line breaks -->
        <span class="announcement-message">{{ item.message }}</span>
      </template>
      <template #[`item.targets`]="{ item }">
        <span
          v-if="!item.targets.length"
          class="text-medium-emphasis"
          :data-testid="
            item.isTargeted ? 'scheduled-nobody' : 'scheduled-everyone'
          "
        >
          {{
            item.isTargeted
              ? $t('pages.announcementsAdmin.noRecipientsLeft')
              : $t('pages.announcementsAdmin.everyone')
          }}
        </span>
        <span v-else class="d-inline-flex flex-wrap ga-1">
          <VChip
            v-for="target in item.targets"
            :key="`${target.kind}-${target.id}`"
            size="small"
            data-testid="scheduled-target"
          >
            {{ target.name }}
          </VChip>
        </span>
      </template>
      <template #[`item.createdBy`]="{ item }">
        <span :class="{ 'text-medium-emphasis': !item.createdBy }">
          {{ item.createdBy ?? $t('pages.announcementsAdmin.deletedAuthor') }}
        </span>
      </template>
      <template #[`item.actions`]="{ item }">
        <template v-if="$announcements.isAllowedToEditScheduled.value">
          <VBtn
            :icon="mdiSend"
            :aria-label="$t('pages.announcementsAdmin.sendNow')"
            data-testid="scheduled-send-now"
            density="compact"
            variant="plain"
            :loading="isSendPending(item.id)"
            :disabled="isSendPending(item.id)"
            @click.stop="openSendNow(item)"
          />
          <ButtonEdit :label="item.message" @click.stop="$emit('edit', item)" />
        </template>
        <ButtonDelete
          v-if="$announcements.isAllowedToDeleteScheduled.value"
          :label="item.message"
          @click.stop="onDelete(item)"
        />
      </template>
    </DataTableCards>
    <p v-else class="text-body-2 text-medium-emphasis">
      {{ $t('pages.announcementsAdmin.noPending') }}
    </p>
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.message"
      @confirm="onConfirmRemove"
    />
    <DialogConfirm
      v-model="isSendNowOpen"
      :data="sendNowData"
      :title="$t('pages.announcementsAdmin.sendNowHeader')"
      :text="
        $t('pages.announcementsAdmin.sendNowText', {
          message: sendNowData?.message,
        })
      "
      :confirm-text="$t('pages.announcementsAdmin.sendNow')"
      confirm-color="primary"
      @confirm="onConfirmSendNow"
    />
  </div>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import { mdiAlertCircleOutline, mdiRepeat, mdiSend } from '@mdi/js'
import { REPEAT_MAX_HOURS } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import type { DataTableHeader } from '~/types'
import type { ScheduledAnnouncementEntry } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import usePendingIds from '~/composables/utils/usePendingIds'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

interface Props {
  items: ScheduledAnnouncementEntry[]
}

defineProps<Props>()
const $emit = defineEmits<{
  deleted: []
  sent: []
  // A send or delete the server refused: the entry was sent, moved on or deleted meanwhile, so the page reloads the
  // list at once rather than wait for the live update, which a dropped connection may never bring.
  refused: []
  edit: [announcement: ScheduledAnnouncementEntry]
}>()

const $i18n = useI18n()
const $announcements = useAnnouncements()

// the columns next to the message get a fixed width, so the message takes the rest of the row
const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.announcementsAdmin.pendingTable.sendAt'),
    key: 'sendAt',
    width: 180,
  },
  {
    title: $i18n.t('pages.announcementsAdmin.pendingTable.message'),
    key: 'message',
  },
  {
    title: $i18n.t('pages.announcementsAdmin.pendingTable.targets'),
    key: 'targets',
    width: 240,
    sortable: false,
  },
  {
    title: $i18n.t('pages.announcementsAdmin.pendingTable.createdBy'),
    key: 'createdBy',
    width: 140,
  },
  {
    title: $i18n.t('pages.announcementsAdmin.pendingTable.actions'),
    key: 'actions',
    width: 130,
    sortable: false,
  },
]
// the next one to go out first
const sortBy = ref<{ key: string; order: 'asc' | 'desc' }[]>([
  { key: 'sendAt', order: 'asc' },
])

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ScheduledAnnouncementEntry>()
const onConfirmRemove = async (announcement: ScheduledAnnouncementEntry) => {
  const success = await $announcements.apiScheduledDelete(announcement.id)
  if (success) {
    $emit('deleted')
  } else {
    $emit('refused')
  }
}

const isSendNowOpen = ref(false)
const sendNowData = ref<ScheduledAnnouncementEntry | null>(null)
const openSendNow = (announcement: ScheduledAnnouncementEntry) => {
  sendNowData.value = announcement
  isSendNowOpen.value = true
}
// The button waits for its request, so the entry is not sent again before the list shows its next time. The request
// names the time the row showed, and the server refuses it once a repeating entry moved on (another admin's click).
const { isPending: isSendPending, run: runSend } = usePendingIds<number>()
const onConfirmSendNow = async (announcement: ScheduledAnnouncementEntry) => {
  const response = await runSend(announcement.id, () =>
    $announcements.apiScheduledSend(announcement.id, announcement.sendAt),
  )
  // A second confirm while the send runs sent nothing (the dialog closes and the row's button waits, so it is only a
  // guard), the running one tells the page
  if (response === false) {
    return
  }
  if (response) {
    $emit('sent')
  } else {
    $emit('refused')
  }
}
</script>

<style lang="scss" scoped>
.announcement-message {
  // a long word does not widen the table
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
