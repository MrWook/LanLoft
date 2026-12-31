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
          :data-highlight-id="attendee.id"
          :class="{ 'is-highlighted': highlightedId === String(attendee.id) }"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else-if="isLoaded" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center">
            <VIcon
              :icon="attendees.length ? mdiMagnifyClose : mdiAccountOff"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <!-- attendees that the search hides are still there -->
            <div class="text-h6 text-grey-lighten-1">
              {{
                $t(
                  attendees.length
                    ? 'pages.attendees.noMatch'
                    : 'pages.attendees.noAttendees',
                )
              }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <VCol v-else-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="load" />
    </VCol>

    <!-- holds the place of the cards, so the page does not jump once the list arrived -->
    <VCol v-else cols="12" data-testid="attendees-loading">
      <LayoutWidgetGrid>
        <VSkeletonLoader
          v-for="index in 6"
          :key="index"
          type="list-item-avatar-two-line"
        />
      </LayoutWidgetGrid>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiAccountOff, mdiMagnify, mdiMagnifyClose } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import AttendeeCard from '~/components/pages/general/AttendeeCard.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import useAttendees from '~/composables/pages/general/useAttendees'
import useHighlight from '~/composables/utils/useHighlight'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.general.attendees')),
})

const { load, isLoaded, isLoadFailed, attendees, search, filtered } =
  useAttendees()

// the list sits behind the login, so the browser loads it and the server renders no list
onMounted(load)
// an attendee that the search hides would not be on the page to scroll to
const route = useRoute()
watch(
  () => route.query.highlight,
  (highlight) => {
    if (highlight) {
      search.value = ''
    }
  },
  { immediate: true },
)
const { highlightedId } = useHighlight(isLoaded)
// the games come from the ETI reports, the seats from the seating plan, the tournaments from their sign-ups and the
// rest from profiles and users. A seat or tournament change publishes its own topic and ATTENDEES, so the topics share
// one call, which loads once per change.
useLiveUpdates(
  [
    LiveUpdateTopic.ATTENDEES,
    LiveUpdateTopic.PLAYING,
    LiveUpdateTopic.SEATING,
    LiveUpdateTopic.TOURNAMENTS,
  ],
  load,
)
</script>
