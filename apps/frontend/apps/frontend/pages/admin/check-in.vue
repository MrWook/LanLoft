<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="checkIn" />
    </VCol>

    <!-- It stays in view while the list scrolls, so the desk always sees the count and the search. -->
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
      <VSwitch
        v-model="isOnlyOpen"
        :label="$t('pages.checkIn.onlyOpen')"
        color="primary"
        density="compact"
        hide-details
        data-testid="check-in-only-open"
      />
    </VCol>

    <!-- Above the attendees, as a sign-up at the desk needs its approval before the switches mean anything. -->
    <VCol v-if="filteredPending.length" cols="12">
      <h2 class="text-h6 mb-2" data-testid="check-in-pending-header">
        {{ $t('pages.checkIn.pendingHeader') }}
      </h2>
      <LayoutWidgetGrid>
        <VCard
          v-for="signUp in filteredPending"
          :key="signUp.id"
          variant="outlined"
          color="amber"
          data-testid="check-in-pending"
        >
          <VCardTitle>{{ signUp.username }}</VCardTitle>
          <VCardSubtitle v-if="signUp.nickname">
            {{ signUp.nickname }}
          </VCardSubtitle>
          <VCardActions v-if="$attendance.isAllowedToApprove.value">
            <!-- A saving button is read-only like a saving switch, so a second tap sends nothing. -->
            <VBtn
              :prepend-icon="mdiCheck"
              :loading="isApproving(signUp.id)"
              color="success"
              variant="flat"
              data-testid="check-in-approve"
              @click="approve(signUp.id)"
            >
              {{ $t('pages.users.approve') }}
            </VBtn>
          </VCardActions>
        </VCard>
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-if="filtered.length" cols="12">
      <LayoutWidgetGrid>
        <VCard
          v-for="entry in filtered"
          :key="entry.id"
          data-testid="check-in-entry"
        >
          <VCardTitle>{{ entry.username }}</VCardTitle>
          <VCardSubtitle v-if="entry.nickname" data-testid="check-in-nickname">
            {{ entry.nickname }}
          </VCardSubtitle>
          <VCardText class="check-in-toggles">
            <!-- The order is fixed, as the entry changes after a tap and a swap would put the next tap on the other switch. -->
            <!-- A saving switch is read-only, which ignores a second tap without the dimming of a disabled one. -->
            <VSwitch
              v-for="toggle in getToggles(entry)"
              :key="`${toggle.key}-${getSwitchVersion(entry.id, toggle.key)}`"
              :model-value="toggle.isOn"
              :label="$t(`pages.checkIn.${toggle.key}`)"
              :data-testid="toggle.testId"
              :class="{ 'check-in-next': toggle.isNext }"
              :disabled="!$attendance.isAllowedToUpdate.value"
              :readonly="isPending(entry.id, toggle.key)"
              :loading="isPending(entry.id, toggle.key)"
              color="success"
              density="comfortable"
              hide-details
              @update:model-value="toggle.set(entry.id, $event === true)"
            />
          </VCardText>
        </VCard>
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else-if="isLoaded && !filteredPending.length" cols="12">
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
import { mdiCheck, mdiMagnify } from '@mdi/js'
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
  getSwitchVersion,
  isPending,
  search,
  isOnlyOpen,
  filtered,
  filteredPending,
  isApproving,
  approve,
  setPaid,
  setCheckedIn,
} = $attendance

const getToggles = (entry: AttendanceEntry) => {
  const paid = {
    key: 'paid' as const,
    testId: 'check-in-paid',
    isOn: entry.paidAt !== null,
    // The entry pays first, so the paid switch is the next step until it is on.
    isNext: entry.paidAt === null,
    set: setPaid,
  }
  const checkedIn = {
    key: 'checkedIn' as const,
    testId: 'check-in-checked-in',
    isOn: entry.checkedInAt !== null,
    isNext: entry.paidAt !== null && entry.checkedInAt === null,
    set: setCheckedIn,
  }
  return [paid, checkedIn]
}

// The desk phone loads in the browser like the attendee list, whose request needs the login.
onMounted(load)
// Another desk phone, an approval or a sign-up changes the list and the counts.
useLiveUpdates(LiveUpdateTopic.USERS, load)
</script>

<style scoped>
.check-in-sticky {
  position: sticky;
  /* It sits below the fixed app bar of the layout, which would cover the block. */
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

/* It marks the open step by weight and color, as the position of a switch must not change under the finger. A disabled
   switch keeps the dimming of its label. */
.check-in-next:not(.v-input--disabled) :deep(.v-label) {
  font-weight: 700;
  opacity: 1;
  color: rgb(var(--v-theme-primary));
}
</style>
