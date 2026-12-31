<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="attendees" />
    </VCol>

    <VCol cols="12">
      <VTextField
        v-model="search"
        :label="$t('pages.attendees.search')"
        :prepend-inner-icon="mdiMagnify"
        clearable
        hide-details
        data-testid="attendees-search"
      />
    </VCol>

    <VCol v-if="filtered.length" cols="12">
      <LayoutWidgetGrid>
        <AttendeeCard
          v-for="attendee in filtered"
          :key="attendee.id"
          :attendee="attendee"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else-if="isLoaded" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center">
            <VIcon
              :icon="mdiAccountOff"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.attendees.noAttendees') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiAccountOff, mdiMagnify } from '@mdi/js'
import AttendeeCard from '~/components/pages/general/AttendeeCard.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import useAttendees from '~/composables/pages/general/useAttendees'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.attendees'),
})

const { load, isLoaded, search, filtered } = useAttendees()

// the list sits behind the login, so the browser loads it and the server renders no list
onMounted(load)
// the games come from the ETI reports, the seats from the seating plan, the tournaments from their sign-ups and the
// rest from profiles and users
useLiveUpdates(LiveUpdateTopic.ATTENDEES, load)
useLiveUpdates(LiveUpdateTopic.PLAYING, load)
useLiveUpdates(LiveUpdateTopic.SEATING, load)
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, load)
</script>
