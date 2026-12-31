<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="duty"
        :allowed="$duty.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>

    <VCol cols="12">
      <VTabs v-model="tab" show-arrows data-testid="duty-tabs">
        <VTab value="roster" data-testid="duty-tab-roster">
          {{ $t('pages.duty.tabs.roster') }}
        </VTab>
        <VTab value="availability" data-testid="duty-tab-availability">
          {{ $t('pages.duty.tabs.availability') }}
        </VTab>
      </VTabs>
    </VCol>

    <!-- v-show keeps the card mounted, so a draft survives a look at the overview -->
    <VCol
      v-if="$availability.isAllowedToEdit.value"
      v-show="tab !== 'availability'"
      cols="12"
    >
      <DutyAvailabilityCard />
    </VCol>

    <VCol
      v-if="tab === 'availability'"
      cols="12"
      data-testid="duty-availability-tab"
    >
      <DutyAvailabilityOverview :availability="$availability.all.value" />
    </VCol>

    <template v-else>
      <VCol
        v-if="$duty.shiftsByDay.value.length"
        cols="12"
        class="duty-filters"
      >
        <VSwitch
          v-if="user.userId !== null"
          v-model="isOnlyMine"
          :label="$t('pages.duty.onlyMine')"
          color="primary"
          density="compact"
          hide-details
          data-testid="duty-only-mine"
        />
        <VBtn
          v-if="pastDayCount"
          variant="text"
          size="small"
          data-testid="duty-toggle-past"
          @click="isPastShown = !isPastShown"
        >
          {{
            isPastShown
              ? $t('pages.duty.hidePast')
              : $t('pages.duty.showPast', { count: pastDayCount }, pastDayCount)
          }}
        </VBtn>
      </VCol>

      <template v-if="shownDays.length">
        <VCol
          v-for="{ day, start, shifts } in shownDays"
          :key="day"
          cols="12"
          data-testid="duty-day"
        >
          <LayoutWidget :title="$d(new Date(start), 'dayHeading')" wrap-title>
            <template #widget-content>
              <ul class="duty-list">
                <li
                  v-for="shift in shifts"
                  :key="shift.id"
                  class="duty-shift"
                  :class="{
                    'duty-shift--running': isRunning(shift),
                    'duty-shift--own': isOwn(shift),
                    'duty-shift--ended': isEnded(shift),
                  }"
                  data-testid="duty-shift"
                >
                  <div class="duty-shift__time text-body-2">
                    {{ formatTime(shift.start) }} – {{ formatTime(shift.end) }}
                  </div>
                  <div class="duty-shift__main">
                    <div class="text-subtitle-1">
                      {{ shift.title }}
                      <VIcon
                        v-if="shift.seriesId !== null"
                        :icon="mdiRepeat"
                        size="small"
                        class="ml-1 text-medium-emphasis"
                        :title="$t('pages.duty.series')"
                        :aria-label="$t('pages.duty.series')"
                        data-testid="duty-series-mark"
                      />
                    </div>
                    <div class="text-body-2">
                      <span v-if="shift.user">
                        {{ shift.user.displayName }}
                      </span>
                      <span
                        v-else
                        class="text-medium-emphasis"
                        data-testid="duty-unassigned"
                      >
                        {{ $t('pages.duty.open') }}
                      </span>
                      <VChip
                        v-if="isOwn(shift)"
                        color="secondary"
                        size="x-small"
                        class="ml-1"
                        data-testid="duty-own-chip"
                      >
                        {{ $t('pages.duty.yours') }}
                      </VChip>
                    </div>
                    <div
                      v-if="shift.note"
                      class="text-caption text-medium-emphasis duty-shift__note"
                    >
                      {{ shift.note }}
                    </div>
                  </div>
                  <div class="duty-shift__actions">
                    <VChip
                      v-if="isRunning(shift)"
                      color="info"
                      size="small"
                      data-testid="duty-running-chip"
                    >
                      {{ $t('pages.duty.running') }}
                    </VChip>
                    <VChip
                      v-if="isEnded(shift)"
                      variant="outlined"
                      size="small"
                      data-testid="duty-ended-chip"
                    >
                      {{ $t('pages.duty.ended') }}
                    </VChip>
                    <VChip
                      v-if="isUpForGrabs(shift)"
                      color="warning"
                      size="small"
                      data-testid="duty-offered-chip"
                    >
                      {{ $t('pages.duty.upForGrabs') }}
                    </VChip>
                    <VBtn
                      v-if="canOffer(shift)"
                      size="small"
                      variant="tonal"
                      :loading="$duty.isSwapping(shift.id)"
                      data-testid="duty-offer"
                      @click="$duty.offer(shift)"
                    >
                      {{ $t('pages.duty.offer') }}
                    </VBtn>
                    <VBtn
                      v-if="canWithdraw(shift)"
                      size="small"
                      variant="tonal"
                      :loading="$duty.isSwapping(shift.id)"
                      data-testid="duty-withdraw"
                      @click="$duty.withdraw(shift)"
                    >
                      {{ $t('pages.duty.withdraw') }}
                    </VBtn>
                    <VBtn
                      v-if="canTake(shift)"
                      size="small"
                      color="primary"
                      variant="tonal"
                      :loading="$duty.isSwapping(shift.id)"
                      data-testid="duty-take"
                      @click="$duty.take(shift)"
                    >
                      {{ $t('pages.duty.take') }}
                    </VBtn>
                    <ButtonEdit
                      v-if="$duty.isAllowedToUpdate.value"
                      :label="shift.title"
                      @click="openEdit(shift)"
                    />
                    <VBtn
                      v-if="
                        shift.seriesId !== null &&
                        $duty.isAllowedToRemoveSeries.value
                      "
                      :icon="mdiDeleteSweepOutline"
                      :aria-label="$t('pages.duty.deleteSeries')"
                      :title="$t('pages.duty.deleteSeries')"
                      density="compact"
                      variant="plain"
                      data-testid="duty-delete-series"
                      @click="onDeleteSeries(shift)"
                    />
                    <ButtonDelete
                      v-if="$duty.isAllowedToDelete.value"
                      :label="shift.title"
                      @click="onDelete(shift)"
                    />
                  </div>
                </li>
              </ul>
            </template>
          </LayoutWidget>
        </VCol>
      </template>

      <VCol v-else-if="$duty.shiftsByDay.value.length" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <div
              class="text-center text-h6 text-grey-lighten-1"
              data-testid="duty-none-shown"
            >
              {{ $t('pages.duty.noneShown') }}
            </div>
          </template>
        </LayoutWidget>
      </VCol>

      <VCol v-else-if="$duty.isLoadFailed.value" cols="12">
        <LoadFailed :on-retry="$duty.load" />
      </VCol>

      <VCol v-else-if="$duty.isLoaded.value" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <div class="text-center" data-testid="duty-empty">
              <VIcon
                :icon="mdiCalendarClock"
                size="64"
                color="grey-lighten-1"
                class="mb-4"
              />
              <div class="text-h6 text-grey-lighten-1">
                {{ $t('pages.duty.noShifts') }}
              </div>
            </div>
          </template>
        </LayoutWidget>
      </VCol>
    </template>

    <DialogDutyShift
      v-model="isDialogEditAddOpen"
      :data="editData"
      :availability="$availability.all.value"
      :shifts="$duty.shifts.value"
      @save="$duty.load"
      @edit="$duty.load"
    />
    <DialogConfirm
      v-model="isSeriesConfirmOpen"
      :data="heldSeries"
      :title="$t('pages.duty.seriesConfirm.title')"
      :text="$t('pages.duty.seriesConfirm.heldText')"
      :confirm-text="$t('pages.duty.seriesConfirm.confirm')"
      :irreversible="true"
      @confirm="onConfirmRemoveSeries"
    >
      <ul data-testid="duty-series-held">
        <li v-for="held in heldSeries?.held" :key="held.id">
          {{ held.title }}, {{ formatDateTime(held.start) }},
          {{ held.holderName }}
        </li>
      </ul>
    </DialogConfirm>
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiCalendarClock, mdiDeleteSweepOutline, mdiRepeat } from '@mdi/js'
import { format } from 'date-fns'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogDutyShift from '~/components/dialogs/pages/DialogDutyShift.vue'
import DutyAvailabilityCard from '~/components/pages/general/duty/DutyAvailabilityCard.vue'
import DutyAvailabilityOverview from '~/components/pages/general/duty/DutyAvailabilityOverview.vue'
import useDuty from '~/composables/pages/general/useDuty'
import useDutyAvailability from '~/composables/pages/general/useDutyAvailability'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useToast, { ToastType } from '~/composables/utils/useToast'
import useUser from '~/composables/useUser'
import useTimeZone from '~/composables/useTimeZone'
import pollInterval from '~/utils/pollInterval'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { DeleteDutySeriesPayloadSchema } from '@repo/shared/src/api/general/duty/dutySeries.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.duty')),
})

const $duty = useDuty()
// the card keeps its own entry, the page only reads everyone's for the overview and the holder picker
const $availability = useDutyAvailability()
const tab = ref<'roster' | 'availability'>('roster')
const { inTimeZone } = useTimeZone()

// the list sits behind the login, so the browser loads it and the server renders no list
const loadAll = async () => {
  await Promise.all([$duty.load(), $availability.loadAll()])
}
onMounted(loadAll)
useLiveUpdates(LiveUpdateTopic.DUTY, loadAll)

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<DutyShiftEntry>()
const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<DutyShiftEntry>()

const onConfirmRemove = async (shift: DutyShiftEntry) => {
  await $duty.remove(shift.id)
}

// The first call goes without confirmHeld and the server answers with the held shifts when there are any, which the
// confirmation lists before the call is sent again.
const $toast = useToast()
const isSeriesConfirmOpen = ref(false)
const heldSeries = ref<{
  seriesId: number
  held: Extract<
    DeleteDutySeriesPayloadSchema,
    { status: 'confirmNeeded' }
  >['held']
}>()
const showRemoved = (result: DeleteDutySeriesPayloadSchema | null) => {
  if (result?.status === 'deleted') {
    $toast.show({
      type: ToastType.SUCCESS,
      message: $i18n.t('pages.duty.toast.seriesRemoved', {
        deleted: result.deleted,
        kept: result.kept,
      }),
    })
  }
}
const onDeleteSeries = async ({ seriesId }: DutyShiftEntry) => {
  if (seriesId === null) {
    return
  }
  const result = await $duty.removeSeries(seriesId, false)
  if (result?.status === 'confirmNeeded') {
    heldSeries.value = { seriesId, held: result.held }
    isSeriesConfirmOpen.value = true
    return
  }
  showRemoved(result)
}
const onConfirmRemoveSeries = async ({
  seriesId,
}: NonNullable<typeof heldSeries.value>) => {
  showRemoved(await $duty.removeSeries(seriesId, true))
}

// the clock ticks on its own, so the highlight moves on when a shift starts or ends
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const isRunning = ({ start, end }: DutyShiftEntry) =>
  new Date(start) <= now.value && now.value < new Date(end)

const { user } = useUser()
const isUpcoming = ({ start }: DutyShiftEntry) => new Date(start) > now.value
const isEnded = ({ end }: DutyShiftEntry) => new Date(end) <= now.value
const isOwn = ({ user: holder }: DutyShiftEntry) =>
  holder !== null && holder.id === user.value.userId
const canOffer = (shift: DutyShiftEntry) =>
  $duty.isAllowedToOffer.value &&
  isOwn(shift) &&
  isUpcoming(shift) &&
  !shift.offered
const canWithdraw = (shift: DutyShiftEntry) =>
  $duty.isAllowedToWithdraw.value &&
  isOwn(shift) &&
  isUpcoming(shift) &&
  shift.offered
// An unassigned shift is free for everyone, a held one only once its holder offered it, and never to the holder.
const canTake = (shift: DutyShiftEntry) =>
  $duty.isAllowedToTake.value &&
  isUpcoming(shift) &&
  !isOwn(shift) &&
  (shift.user === null || shift.offered)

// One signal for a shift someone may still take: a free or offered one that has not started, as the server refuses
// a take once the shift runs.
const isUpForGrabs = (shift: DutyShiftEntry) =>
  isUpcoming(shift) && (shift.offered || shift.user === null)

// A day whose every shift has ended is history, which the plan folds away so today comes first.
const isOverDay = (shifts: DutyShiftEntry[]) =>
  shifts.every(({ end }) => new Date(end) <= now.value)
const isOnlyMine = ref(false)
const isPastShown = ref(false)
const ownDays = computed(() =>
  // the heading shows the date of the day's first shift, a day without one is left out
  $duty.shiftsByDay.value.flatMap(({ day, shifts }) => {
    const shown = isOnlyMine.value ? shifts.filter(isOwn) : shifts
    const first = shown.at(0)
    return first ? [{ day, start: first.start, shifts: shown }] : []
  }),
)
const pastDayCount = computed(
  () => ownDays.value.filter(({ shifts }) => isOverDay(shifts)).length,
)
const shownDays = computed(() =>
  isPastShown.value
    ? ownDays.value
    : ownDays.value.filter(({ shifts }) => !isOverDay(shifts)),
)

const formatTime = (iso: string) =>
  format(new Date(iso), 'HH:mm', { in: inTimeZone.value })
const formatDateTime = (iso: string) =>
  format(new Date(iso), 'yyyy-MM-dd HH:mm', { in: inTimeZone.value })
</script>

<style lang="scss" scoped>
.duty-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.duty-shift {
  display: grid;
  grid-template-columns: 7.5rem 1fr auto;
  gap: 8px 16px;
  align-items: center;
  padding: 8px;
  border-radius: 4px;
  border-left: 4px solid transparent;
}

.duty-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.duty-shift--own {
  border-left-color: rgb(var(--v-theme-secondary));
}

.duty-shift--running {
  border-left-color: rgb(var(--v-theme-info));
  background: rgba(var(--v-theme-info), 0.12);
}

// an ended shift steps back, the chip says why
.duty-shift--ended {
  opacity: 0.6;
}

.duty-shift__main {
  min-width: 0;
  overflow-wrap: anywhere;
}

.duty-shift__actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

// on a phone the time sits above the text and the actions below
@media (max-width: 600px) {
  .duty-shift {
    grid-template-columns: 1fr;
  }
}
</style>
