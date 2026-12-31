<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="duty"
        :allowed="$duty.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>

    <template v-if="$duty.shiftsByDay.value.length">
      <VCol
        v-for="{ day, shifts } in $duty.shiftsByDay.value"
        :key="day"
        cols="12"
        data-testid="duty-day"
      >
        <LayoutWidget
          :title="$d(new Date(shifts[0]!.start), 'dayHeading')"
          wrap-title
        >
          <template #widget-content>
            <ul class="duty-list">
              <li
                v-for="shift in shifts"
                :key="shift.id"
                class="duty-shift"
                :class="{ 'duty-shift--running': isRunning(shift) }"
                data-testid="duty-shift"
              >
                <div class="duty-shift__time text-body-2">
                  {{ formatTime(shift.start) }} – {{ formatTime(shift.end) }}
                </div>
                <div class="duty-shift__main">
                  <div class="text-subtitle-1">{{ shift.title }}</div>
                  <div class="text-body-2">
                    {{ shift.user?.displayName ?? $t('pages.duty.open') }}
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
                    color="primary"
                    size="small"
                    data-testid="duty-running-chip"
                  >
                    {{ $t('pages.duty.running') }}
                  </VChip>
                  <ButtonEdit
                    v-if="$duty.isAllowedToUpdate.value"
                    @click="openEdit(shift)"
                  />
                  <ButtonDelete
                    v-if="$duty.isAllowedToDelete.value"
                    @click="onDelete(shift)"
                  />
                </div>
              </li>
            </ul>
          </template>
        </LayoutWidget>
      </VCol>
    </template>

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

    <DialogDutyShift
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="$duty.load"
      @edit="$duty.load"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiCalendarClock } from '@mdi/js'
import { format } from 'date-fns'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogDutyShift from '~/components/dialogs/pages/DialogDutyShift.vue'
import useDuty from '~/composables/pages/general/useDuty'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useTimeZone from '~/composables/useTimeZone'
import pollInterval from '~/utils/pollInterval'
import { type DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.duty'),
})

const $duty = useDuty()
const { inTimeZone } = useTimeZone()

// the list sits behind the login, so the browser loads it and the server renders no list
onMounted($duty.load)
useLiveUpdates(LiveUpdateTopic.DUTY, $duty.load)

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<DutyShiftEntry>()
const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<DutyShiftEntry>()

const onConfirmRemove = async (shift: DutyShiftEntry) => {
  await $duty.remove(shift.id)
}

// the clock ticks on its own, so the highlight moves on when a shift starts or ends
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const isRunning = ({ start, end }: DutyShiftEntry) =>
  new Date(start) <= now.value && now.value < new Date(end)

const formatTime = (iso: string) =>
  format(new Date(iso), 'HH:mm', { in: inTimeZone.value })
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

.duty-shift--running {
  border-left-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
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
