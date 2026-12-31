<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="recap" />
    </VCol>

    <!-- The archived parties come first, as their cards are short and the live recap is long, and from their own request,
         so they show even when the live recap failed to load. -->
    <VCol cols="12">
      <h2 class="text-h6">{{ $t('pages.recap.hallOfFame') }}</h2>
    </VCol>
    <VCol v-if="parties.length" cols="12">
      <LayoutWidgetGrid>
        <NuxtLink
          v-for="party in parties"
          :key="party.id"
          :to="`/general/recap/${party.id}`"
          class="hall-of-fame-link"
          data-testid="hall-of-fame-party"
        >
          <LayoutWidget :title="party.name" wrap-title>
            <template #widget-content>
              <div class="d-flex align-center ga-2">
                <VIcon :icon="mdiTrophy" color="amber" />
                <span>
                  {{ formatPartyDate(party.start, locale) }} –
                  {{ formatPartyDate(party.end, locale) }}
                </span>
              </div>
              <p
                class="text-body-2 text-medium-emphasis mt-2 mb-0"
                data-testid="hall-of-fame-numbers"
              >
                {{
                  $t(
                    'pages.recap.attendeeCount',
                    { count: party.attendees },
                    party.attendees,
                  )
                }}
                ·
                {{
                  $t(
                    'pages.recap.tournamentCount',
                    { count: party.tournaments },
                    party.tournaments,
                  )
                }}
              </p>
            </template>
          </LayoutWidget>
        </NuxtLink>
      </LayoutWidgetGrid>
    </VCol>
    <VCol v-else-if="isListLoadFailed" cols="12">
      <LoadFailed :on-retry="load" />
    </VCol>
    <VCol v-else-if="isListLoaded" cols="12">
      <p class="text-medium-emphasis" data-testid="hall-of-fame-empty">
        {{ $t('pages.recap.noParties') }}
      </p>
    </VCol>
    <!-- The list loads in the browser, so the server renders this and the empty state shows only once it is true. -->
    <VCol v-else cols="12" data-testid="hall-of-fame-loading">
      <VProgressCircular
        indeterminate
        :aria-label="$t('pages.recap.loading')"
      />
    </VCol>

    <template v-if="live">
      <VCol cols="12">
        <h2 class="text-h6">{{ $t('pages.recap.live') }}</h2>
        <p class="text-body-2 text-medium-emphasis">
          {{ $t('pages.recap.liveHint') }}
        </p>
      </VCol>
      <VCol cols="12" data-testid="recap-live">
        <PartyRecap :recap="live" is-live />
      </VCol>
    </template>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiTrophy } from '@mdi/js'
import { useDebounceFn } from '@vueuse/core'
import LoadFailed from '~/components/common/LoadFailed.vue'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import PartyRecap from '~/components/pages/general/PartyRecap.vue'
import useParties from '~/composables/pages/general/useParties'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import formatPartyDate from '~/utils/formatPartyDate'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const RELOAD_DELAY = 1500

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.recap')),
})
const { locale } = $i18n

const { live, parties, isListLoaded, isListLoadFailed, load } = useParties()

// The money of the recap depends on the login, so the browser loads it.
onMounted(load)
// The recap reads these tables (the ratings of the feedback, the sponsors and the downloads too), and the archive
// empties them and adds a party to the Hall of Fame. Every change of the ETI or an order would rebuild the whole recap,
// and the archive publishes all topics at once, so the changes of a moment load it once.
const reload = useDebounceFn(load, RELOAD_DELAY)
useLiveUpdates(
  [
    LiveUpdateTopic.PLAYING,
    LiveUpdateTopic.TOURNAMENTS,
    LiveUpdateTopic.POLLS,
    LiveUpdateTopic.ORDERS,
    LiveUpdateTopic.ATTENDEES,
    LiveUpdateTopic.FEEDBACK,
    LiveUpdateTopic.SPONSORS,
    LiveUpdateTopic.DOWNLOADS,
  ],
  reload,
)
</script>

<style lang="scss" scoped>
.hall-of-fame-link {
  color: inherit;
  text-decoration: none;
}
</style>
