<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="announcementsAdmin"
        :allowed="$announcements.isAllowedToAdd.value"
        @add="openDialog(null)"
      />
    </VCol>
    <!-- the pending ones are listed by the route of sending, so a viewer who may not send sees only the sent ones -->
    <VCol v-if="$announcements.isAllowedToAdd.value" cols="12">
      <h2 class="text-h6 mb-2">{{ $t('pages.announcementsAdmin.pending') }}</h2>
      <ScheduledAnnouncements
        :items="pending"
        @deleted="refreshAll"
        @sent="refreshAll"
        @refused="refreshAll"
        @edit="openEditDialog"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
      <h2 v-if="$announcements.isAllowedToAdd.value" class="text-h6 mb-2">
        {{ $t('pages.announcementsAdmin.sent') }}
      </h2>
      <!-- no loading bar: the list reloads on every live update, it would flash each time -->
      <DataTableCards
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="data"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data)"
      >
        <template #[`item.createdAt`]="{ item }">
          <span class="text-no-wrap">
            {{ $d(new Date(item.createdAt), 'dateDayTime') }}
          </span>
        </template>
        <template #[`item.message`]="{ item }">
          <!-- typed into a textarea, so it keeps its line breaks -->
          <span class="announcement-message">{{ item.message }}</span>
          <div
            v-if="isTakeoverRunning(item)"
            class="text-caption text-medium-emphasis"
            data-testid="announcement-takeover-running"
          >
            {{
              $t('pages.announcementsAdmin.takeoverRunning', {
                time: $d(new Date(item.takeoverUntil), 'time'),
              })
            }}
          </div>
        </template>
        <template #[`item.recipients`]="{ item }">
          <span
            :class="{ 'text-medium-emphasis': !item.recipients.length }"
            :title="getAllRecipients(item)"
            data-testid="announcement-recipients"
          >
            {{ getRecipients(item) }}
          </span>
        </template>
        <template #[`item.actions`]="{ item }">
          <VBtn
            v-if="
              $announcements.isAllowedToAdd.value && isTakeoverRunning(item)
            "
            :icon="mdiMonitorOff"
            :aria-label="$t('pages.announcementsAdmin.endTakeover')"
            :title="$t('pages.announcementsAdmin.endTakeover')"
            data-testid="announcement-end-takeover"
            density="compact"
            variant="plain"
            @click.stop="onEndTakeover(item)"
          />
          <VBtn
            v-if="$announcements.isAllowedToAdd.value"
            :icon="mdiContentCopy"
            :aria-label="$t('pages.announcementsAdmin.useAsTemplate')"
            data-testid="announcement-use-template"
            density="compact"
            variant="plain"
            @click.stop="openDialog(item.message)"
          />
          <ButtonDelete
            v-if="$announcements.isAllowedToDelete.value"
            :label="item.message"
            @click.stop="onDelete(item)"
          />
        </template>
      </DataTableCards>
      <!-- the server sends only the newest, every notification is an announcement -->
      <p
        v-if="data.length >= ADMIN_ANNOUNCEMENTS_LIMIT"
        class="text-body-2 text-medium-emphasis mt-2"
        data-testid="announcements-limited"
      >
        {{
          $t('pages.announcementsAdmin.limited', {
            count: ADMIN_ANNOUNCEMENTS_LIMIT,
          })
        }}
      </p>
    </VCol>
    <DialogAnnouncement
      v-if="$announcements.isAllowedToAdd.value"
      v-model="isDialogOpen"
      :template="template"
      :data="editData"
      @save="refreshAll"
      @edit="refreshAll"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.message"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiContentCopy, mdiMonitorOff } from '@mdi/js'
import DataTableCards from '~/components/common/DataTableCards.vue'
import type { DataTableHeader } from '~/types'
import {
  ADMIN_ANNOUNCEMENTS_LIMIT,
  type AdminAnnouncementEntry,
} from '@repo/shared/src/api/admin/announcements/listAdminAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import type { ScheduledAnnouncementEntry } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncements from '~/components/pages/admin/announcements/ScheduledAnnouncements.vue'
import DialogAnnouncement from '~/components/dialogs/pages/DialogAnnouncement.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.admin.announcementsAdmin')),
})

const $announcements = useAnnouncements()
const { data: loaded, refresh } = await useAsyncData(
  'announcements-admin-list',
  async () => {
    return await $announcements.apiAdminList()
  },
)
// a failed reload keeps the list shown
const data = useLastLoaded(loaded, [])
const isLoadFailed = useLoadFailed(loaded)

const { data: loadedPending, refresh: refreshPending } = await useAsyncData(
  'announcements-admin-scheduled',
  async () => {
    if (!$announcements.isAllowedToAdd.value) {
      return []
    }
    return await $announcements.apiScheduledList()
  },
)
const pending = useLastLoaded(loadedPending, [])
// a new one is pending or sent, a deleted one is gone from either list, and the scheduler moves one from the first to the second
const refreshAll = async () => {
  // both requests run at once
  const reloadSent = refresh()
  const reloadPending = refreshPending()
  await reloadSent
  await reloadPending
}
useLiveUpdates(LiveUpdateTopic.ANNOUNCEMENTS, refreshAll)

// the columns next to the message get a fixed width, so the message takes the rest of the row
const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.announcementsAdmin.table.createdAt'),
    key: 'createdAt',
    width: 180,
  },
  {
    title: $i18n.t('pages.announcementsAdmin.table.message'),
    key: 'message',
  },
  {
    title: $i18n.t('pages.announcementsAdmin.table.recipients'),
    key: 'recipients',
    width: 240,
    sortable: false,
  },
  {
    title: $i18n.t('pages.announcementsAdmin.table.actions'),
    key: 'actions',
    width: 150,
    sortable: false,
  },
]
// newest first
const sortBy = ref<{ key: string; order: 'asc' | 'desc' }[]>([
  { key: 'createdAt', order: 'desc' },
])

// An announcement to a tournament or a group reaches dozens, and a cell of 80 names pushes the next row off the screen.
const SHOWN_RECIPIENTS = 5
// a targeted one whose recipients were all deleted reaches nobody, it doesn't turn into one for everyone
const getRecipients = (announcement: AdminAnnouncementEntry) => {
  if (!announcement.isTargeted) {
    return $i18n.t('pages.announcementsAdmin.everyone')
  }
  if (!announcement.recipients.length) {
    return $i18n.t('pages.announcementsAdmin.noRecipientsLeft')
  }
  const usernames = announcement.recipients.map(({ username }) => username)
  if (usernames.length <= SHOWN_RECIPIENTS) {
    return usernames.join(', ')
  }
  return `${usernames.slice(0, SHOWN_RECIPIENTS).join(', ')} ${$i18n.t(
    'pages.announcementsAdmin.moreRecipients',
    { count: usernames.length - SHOWN_RECIPIENTS },
  )}`
}
// the whole list as the cell's tooltip, only when the cell cuts it
const getAllRecipients = (announcement: AdminAnnouncementEntry) => {
  if (announcement.recipients.length <= SHOWN_RECIPIENTS) {
    return undefined
  }
  return announcement.recipients.map(({ username }) => username).join(', ')
}

const isDialogOpen = ref(false)
const template = ref<string | null>(null)
const editData = ref<ScheduledAnnouncementEntry | null>(null)
const openDialog = (message: string | null) => {
  editData.value = null
  template.value = message
  isDialogOpen.value = true
}
const openEditDialog = (announcement: ScheduledAnnouncementEntry) => {
  editData.value = announcement
  template.value = null
  isDialogOpen.value = true
}

// The list has no server time, and a few seconds of a wrong clock only keep the button a moment longer (or hide it a
// moment early); the server decides when it ends.
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, 1000),
})
// a type guard, so the template reads the time without a fallback
const isTakeoverRunning = (
  announcement: AdminAnnouncementEntry,
): announcement is AdminAnnouncementEntry & { takeoverUntil: string } =>
  announcement.takeoverUntil !== null &&
  new Date(announcement.takeoverUntil) > now.value
const onEndTakeover = async (announcement: AdminAnnouncementEntry) => {
  const success = await $announcements.apiEndTakeover(announcement.id)
  if (success) {
    await refresh()
  }
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<AdminAnnouncementEntry>()
const onConfirmRemove = async (announcement: AdminAnnouncementEntry) => {
  const success = await $announcements.apiDelete(announcement.id)
  if (success) {
    await refresh()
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
