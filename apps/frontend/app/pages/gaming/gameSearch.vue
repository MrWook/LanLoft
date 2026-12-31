<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="gameSearch"
        :title="$t('menu.gaming.gameSearch')"
      >
        <template #actions>
          <VBtn
            v-if="$gameSearch.isAllowedToCreate.value && !hasOwnSearch"
            data-testid="dialog-open-add"
            @click="openPost"
          >
            <VIcon :icon="mdiPlus" />
            <span>{{ $t('pages.gameSearch.post') }}</span>
          </VBtn>
          <!-- says why the button is gone, a creator would look for it in vain -->
          <span
            v-else-if="$gameSearch.isAllowedToCreate.value"
            class="text-body-2 text-medium-emphasis"
            data-testid="game-search-own-hint"
          >
            {{ $t('pages.gameSearch.ownSearchHint') }}
          </span>
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <VCol v-if="searches.length" cols="12">
      <GameSearchGrid :searches="searches" @changed="refresh()" />
    </VCol>

    <VCol v-else-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>

    <VCol v-else cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="game-search-empty">
            <VIcon
              :icon="mdiAccountSearch"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.gameSearch.empty') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <DialogGameSearch
      v-if="$gameSearch.isAllowedToCreate.value"
      v-model="isDialogOpen"
      @created="refresh()"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiAccountSearch, mdiPlus } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogGameSearch from '~/components/dialogs/pages/DialogGameSearch.vue'
import GameSearchGrid from '~/components/pages/gaming/gameSearch/GameSearchGrid.vue'
import useGameSearch from '~/composables/pages/gaming/useGameSearch'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.gaming.gameSearch')),
})

const $gameSearch = useGameSearch()

const { data, refresh } = await useAsyncData('game-search-list', async () => {
  return await $gameSearch.apiList()
})
useLiveUpdates(LiveUpdateTopic.GAME_SEARCH, refresh)

// in the order of the route, open ones first
const searches = useLastLoaded<GameSearchEntry[]>(data, [])
const isLoadFailed = useLoadFailed(data)

// The backend refuses a second open or running search of the same creator, so the button would only lead to an error
const { user } = useUser()
const hasOwnSearch = computed(() =>
  searches.value.some(
    (search) =>
      search.creatorUserId === user.value.userId &&
      search.status !== GameSearchStatus.DONE,
  ),
)

const isDialogOpen = ref(false)
const openPost = () => {
  isDialogOpen.value = true
}
</script>
