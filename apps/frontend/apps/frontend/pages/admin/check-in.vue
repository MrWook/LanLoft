<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="checkIn" />
    </VCol>

    <!-- stays in view while the list scrolls, so the desk always sees the count and the search -->
    <VCol cols="12" class="check-in-sticky">
      <div class="check-in-count" data-testid="check-in-count">
        <VChip size="large" data-testid="check-in-count-checked-in">
          {{ $t('pages.checkIn.checkedIn') }}: {{ counts.checkedIn }} /
          {{ counts.active }}
        </VChip>
        <VChip size="large" data-testid="check-in-count-paid">
          {{ $t('pages.checkIn.paid') }}: {{ counts.paid }}
        </VChip>
      </div>
      <VTextField
        v-model="search"
        :label="$t('pages.checkIn.search')"
        :prepend-inner-icon="mdiMagnify"
        autofocus
        clearable
        hide-details
        data-testid="check-in-search"
      />
    </VCol>

    <VCol v-if="filtered.length" cols="12">
      <LayoutWidgetGrid>
        <VCard
          v-for="entry in filtered"
          :key="entry.id"
          data-testid="check-in-entry"
        >
          <VCardTitle>{{ entry.username }}</VCardTitle>
          <VCardText class="check-in-toggles">
            <!-- the order is fixed, as the list reloads after a tap and a swap would put the next tap on the other switch -->
            <VSwitch
              v-for="toggle in getToggles(entry)"
              :key="`${toggle.key}-${switchVersion}`"
              :model-value="toggle.isOn"
              :label="$t(`pages.checkIn.${toggle.key}`)"
              :data-testid="toggle.testId"
              :class="{ 'check-in-next': toggle.isNext }"
              :disabled="!$attendance.isAllowedToUpdate.value"
              color="success"
              density="comfortable"
              hide-details
              @update:model-value="toggle.set(entry.id, $event === true)"
            />
          </VCardText>
        </VCard>
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else-if="isLoaded" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center text-h6 text-grey-lighten-1">
            {{ $t('pages.checkIn.noEntries') }}
          </div>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import useAttendance from '~/composables/pages/admin/useAttendance'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { AttendanceEntry } from '@repo/shared/src/api/admin/attendance/listAttendance.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.checkIn'),
})

const $attendance = useAttendance()
const {
  load,
  counts,
  isLoaded,
  switchVersion,
  search,
  filtered,
  setPaid,
  setCheckedIn,
} = $attendance

const getToggles = (entry: AttendanceEntry) => {
  const paid = {
    key: 'paid',
    testId: 'check-in-paid',
    isOn: entry.paidAt !== null,
    // the entry pays first, so the paid switch is the next step until it is on
    isNext: entry.paidAt === null,
    set: setPaid,
  }
  const checkedIn = {
    key: 'checkedIn',
    testId: 'check-in-checked-in',
    isOn: entry.checkedInAt !== null,
    isNext: entry.paidAt !== null && entry.checkedInAt === null,
    set: setCheckedIn,
  }
  return [paid, checkedIn]
}

// the desk phone loads in the browser like the attendee list, whose request needs the login
onMounted(load)
// another desk phone, an approval or a sign-up changes the list and the counts
useLiveUpdates(LiveUpdateTopic.USERS, load)
</script>

<style scoped>
.check-in-sticky {
  position: sticky;
  /* below the fixed app bar of the layout, which would cover the block */
  top: var(--v-layout-top, 64px);
  z-index: 2;
  background: rgb(var(--v-theme-background));
}

.check-in-count {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.check-in-toggles {
  display: flex;
  flex-direction: column;
}

/* marks the open step by weight and color, as the position of a switch must not change under the finger */
.check-in-next :deep(.v-label) {
  font-weight: 700;
  opacity: 1;
  color: rgb(var(--v-theme-primary));
}
</style>
