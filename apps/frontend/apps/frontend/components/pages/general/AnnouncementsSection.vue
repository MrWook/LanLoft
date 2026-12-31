<template>
  <!-- nothing for attendees as long as nobody announced anything, so the home page starts with the schedule -->
  <VRow
    v-if="shownEntries.length || $announcements.isAllowedToAdd.value"
    data-testid="announcements-section"
  >
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="announcements"
        is-section
        :allowed="$announcements.isAllowedToAdd.value"
        @add="isDialogOpen = true"
      />
    </VCol>
    <VCol cols="12">
      <LayoutWidgetList
        v-if="shownEntries.length"
        :items="shownEntries"
        item-key="id"
      >
        <template #default="{ item: entry, index }">
          <div
            :class="{ 'announcement-entry--newest': index === 0 }"
            class="announcement-entry"
            data-testid="announcement-entry"
          >
            <!-- the time first, so that it is clear how current an announcement is -->
            <span
              :class="
                index === 0 ? 'text-announcement' : 'text-medium-emphasis'
              "
              class="announcement-entry__time text-body-2"
              data-testid="announcement-time"
            >
              <span v-if="!isToday(entry.date)">
                {{ $d(entry.date, 'weekDayShort') }}
              </span>
              {{ format(entry.date, 'HH:mm') }}
            </span>
            <span class="announcement-entry__message">{{ entry.message }}</span>
            <ButtonDelete
              v-if="$announcements.isAllowedToDelete.value"
              @click.stop="onDelete(entry)"
            />
          </div>
        </template>
      </LayoutWidgetList>
      <LayoutWidget v-else-if="isLoaded" :enable-header="false">
        <template #widget-content>
          <p class="text-medium-emphasis" data-testid="announcements-empty">
            {{ $t('pages.announcements.empty') }}
          </p>
        </template>
      </LayoutWidget>
    </VCol>
    <DialogAnnouncement
      v-if="$announcements.isAllowedToAdd.value"
      v-model="isDialogOpen"
      @save="refresh"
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
import { defineAsyncComponent } from 'vue'
import { format, isSameDay } from 'date-fns'
import { type AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'

// Only rendered for organizers, async so that its form fields stay out of the bundle of everyone else
const DialogAnnouncement = defineAsyncComponent(
  () => import('~/components/dialogs/pages/DialogAnnouncement.vue'),
)

interface Props {
  // how many of the newest announcements are shown
  maxEntries?: number
}

const props = withDefaults(defineProps<Props>(), {
  maxEntries: 5,
})

const $announcements = useAnnouncements()
const { data, refresh } = await useAsyncData('announcements', () => {
  return $announcements.apiList()
})
useLiveUpdates(LiveUpdateTopic.ANNOUNCEMENTS, refresh)
// the ones targeted at the user come with the list, they change with the login
const { user } = useUser()
watch(
  () => user.value.userId,
  () => {
    void refresh()
  },
)
// Whether an announcement is from today follows the clock, so the weekday appears after midnight without a reload
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})

// apiList resolves null when a request fails, e.g. while the backend restarts. Keep the announcements shown then,
// so that one failed refresh neither hides the section nor claims that there are none. Watching the data covers
// the ones the server delivered as well, which the browser does not load itself while hydrating.
const announcements = ref<AnnouncementEntry[]>([])
// whether a list arrived yet, so a failed first load doesn't claim that there are none
const isLoaded = ref(false)
watch(
  data,
  (newData) => {
    if (!newData) {
      return
    }
    announcements.value = newData.announcements
    isLoaded.value = true
  },
  { immediate: true },
)

// the api sends the newest first
const shownEntries = computed(() => {
  return announcements.value
    .slice(0, props.maxEntries)
    .map((entry) => ({ ...entry, date: new Date(entry.createdAt) }))
})

const isToday = (date: Date) => {
  return isSameDay(date, now.value)
}

const isDialogOpen = ref(false)

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<AnnouncementEntry>()
const onConfirmRemove = async (entry: AnnouncementEntry) => {
  const success = await $announcements.apiDelete(entry.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.announcement-entry {
  display: flex;
  align-items: center;
  gap: 12px;
}

.announcement-entry__time {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}

.announcement-entry__message {
  flex: 1 1 auto;
  min-width: 0;
  // a long word does not widen the card, a line break of the author stays
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.announcement-entry--newest .announcement-entry__message {
  font-weight: 700;
}
</style>
