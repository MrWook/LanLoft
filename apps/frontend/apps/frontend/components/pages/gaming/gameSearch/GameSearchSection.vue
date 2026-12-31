<template>
  <!-- nothing while no open search has a free place, so the home page doesn't head an empty section -->
  <VRow v-if="shownSearches.length" data-testid="game-search-section">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="gameSearch"
        :title="$t('pages.gameSearch.home.header')"
        :show-more-link="showMoreLink"
        is-section
      />
    </VCol>
    <VCol cols="12">
      <GameSearchGrid :searches="shownSearches" @changed="refresh()" />
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import GameSearchGrid from '~/components/pages/gaming/gameSearch/GameSearchGrid.vue'
import useGameSearch from '~/composables/pages/gaming/useGameSearch'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { freeSlots } from '~/utils/gameSearchActions'
import { type GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface Props {
  showMoreLink: string
  // how many of the open searches are shown
  maxEntries: number
}

const props = defineProps<Props>()

const $gameSearch = useGameSearch()
const { data, refresh } = await useAsyncData('game-search-home', () => {
  return $gameSearch.apiList()
})
useLiveUpdates(LiveUpdateTopic.GAME_SEARCH, refresh)

// a failed reload keeps the searches shown, so that it doesn't hide the section
const searches = useLastLoaded<GameSearchEntry[]>(data, [])

// The route sends the open searches first, the newest first, so the first ones with a free place are the ones to show.
// A full one has nobody left to ask for, a running one has started.
const shownSearches = computed(() =>
  searches.value
    .filter(
      (search) =>
        search.status === GameSearchStatus.OPEN && freeSlots(search) > 0,
    )
    .slice(0, props.maxEntries),
)
</script>
