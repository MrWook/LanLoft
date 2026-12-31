<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="poll"
        :allowed="$polls.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>

    <VCol v-if="openPolls.length" cols="12" data-testid="poll-section-open">
      <h2 class="poll-section-title">{{ $t('pages.poll.open') }}</h2>
      <LayoutWidgetGrid>
        <PollCard
          v-for="poll in openPolls"
          :key="poll.id"
          :poll="poll"
          :is-open="true"
          :now="serverNow"
          @voted="refresh()"
          @edit="openEdit"
          @close="onClose"
          @delete="onDelete"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-if="closedPolls.length" cols="12" data-testid="poll-section-closed">
      <h2 class="poll-section-title">{{ $t('pages.poll.closed') }}</h2>
      <LayoutWidgetGrid>
        <PollCard
          v-for="poll in closedPolls"
          :key="poll.id"
          :poll="poll"
          :is-open="false"
          @edit="openEdit"
          @delete="onDelete"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>

    <VCol v-else-if="polls.length === 0" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="poll-empty">
            <VIcon
              :icon="mdiPoll"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.poll.noPolls') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <DialogPoll
      v-if="$polls.isAllowedToAdd.value || $polls.isAllowedToUpdate.value"
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="refresh()"
      @edit="refresh()"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
    <DialogConfirm
      v-model="isCloseDialogOpen"
      :data="closeDialogData"
      :title="$t('pages.poll.closeDialog.header')"
      :text="
        $t('pages.poll.closeDialog.text', { title: closeDialogData?.title })
      "
      :confirm-text="$t('pages.poll.closeDialog.confirm')"
      confirm-color="primary"
      @confirm="onConfirmClose"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiPoll } from '@mdi/js'
import { useMounted } from '@vueuse/core'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogPoll from '~/components/dialogs/pages/DialogPoll.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import PollCard from '~/components/pages/general/poll/PollCard.vue'
import usePolls from '~/composables/pages/general/usePolls'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.poll')),
})

const $polls = usePolls()

const { data, refresh } = await useAsyncData('poll-list', async () => {
  return await $polls.apiList()
})
useLiveUpdates(LiveUpdateTopic.POLLS, refresh)
const isLoadFailed = useLoadFailed(data)
// the own votes and the results the user may see come with the list, they change with the login
const { user } = useUser()
watch(
  () => user.value.userId,
  () => {
    void refresh()
  },
)

const polls = ref<PollEntry[]>([])
// how far the server's clock is ahead of this one, whether a poll is closed is the server's call
const clockOffset = ref(0)
const listServerTime = ref(0)
watch(
  data,
  (response) => {
    // keep the shown polls when a reload fails
    if (!response) {
      return
    }
    polls.value = response.polls
    listServerTime.value = Date.parse(response.serverTime)
    clockOffset.value = listServerTime.value - Date.now()
  },
  { immediate: true },
)

// A poll closes without a reload when its time is up
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
// The render before the mount takes the time the list was sent, which the server and the hydration share, so a poll
// that closes in between doesn't render open on one and closed on the other; the clock takes over once mounted
const isMounted = useMounted()
// Never before the time the list was sent: the clock ticks only every pollInterval, so a poll closed early,
// which ends at that time, would show as open until the next tick
const serverNow = computed(() =>
  isMounted.value
    ? Math.max(now.value.getTime() + clockOffset.value, listServerTime.value)
    : listServerTime.value,
)
const isOpen = (poll: PollEntry) => Date.parse(poll.expires) > serverNow.value

const openPolls = computed(() => {
  return polls.value
    .filter(isOpen)
    .sort(
      (first, second) => Date.parse(first.expires) - Date.parse(second.expires),
    )
})
const closedPolls = computed(() => {
  return polls.value
    .filter((poll) => !isOpen(poll))
    .sort(
      (first, second) => Date.parse(second.expires) - Date.parse(first.expires),
    )
})

// Only the server sends the counts of a poll that closed, so a poll that closed by the clock is fetched once.
// By its end as well, a poll that is reopened and closes again is fetched again.
const fetchedClosings = new Set<string>()
watch(closedPolls, (newClosedPolls) => {
  const closingsWithoutCounts = newClosedPolls
    .filter((poll) => poll.items.some((item) => item.votes === null))
    .map((poll) => `${poll.id}:${poll.expires}`)
    .filter((closing) => !fetchedClosings.has(closing))
  if (closingsWithoutCounts.length === 0) {
    return
  }
  closingsWithoutCounts.forEach((closing) => fetchedClosings.add(closing))
  void refresh()
})

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<PollEntry>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<PollEntry>()
const onConfirmRemove = async (poll: PollEntry) => {
  const success = await $polls.apiDelete(poll.id)
  if (success) {
    await refresh()
  }
}

const {
  isConfirmDialogOpen: isCloseDialogOpen,
  confirmDialogData: closeDialogData,
  onDelete: onClose,
} = useConfirmationDialog<PollEntry>()
const onConfirmClose = async (poll: PollEntry) => {
  const success = await $polls.apiClose(poll.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.poll-section-title {
  margin: 0 0 12px;
  font-size: 1.125rem;
  font-weight: 600;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}
</style>
