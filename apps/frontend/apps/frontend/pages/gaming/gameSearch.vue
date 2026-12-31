<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="gameSearch"
        :title="$t('menu.gaming.gameSearch')"
      >
        <template #actions>
          <VBtn
            v-if="$gameSearch.isAllowedToCreate.value"
            data-testid="dialog-open-add"
            @click="openPost"
          >
            <VIcon :icon="mdiPlus" />
            <span>{{ $t('pages.gameSearch.post') }}</span>
          </VBtn>
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <VCol v-if="searches.length" cols="12">
      <GameSearchGrid :searches="searches" @changed="refresh()" />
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
import DialogGameSearch from '~/components/dialogs/pages/DialogGameSearch.vue'
import GameSearchGrid from '~/components/pages/gaming/gameSearch/GameSearchGrid.vue'
import useGameSearch from '~/composables/pages/gaming/useGameSearch'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { type GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.gameSearch'),
})

const $gameSearch = useGameSearch()

const { data, refresh } = await useAsyncData('game-search-list', async () => {
  return await $gameSearch.apiList()
})
useLiveUpdates(LiveUpdateTopic.GAME_SEARCH, refresh)

// in the order of the route, open ones first
const searches = ref<GameSearchEntry[]>([])
watch(
  data,
  (response) => {
    // keep the shown searches when a reload fails
    if (!response) {
      return
    }
    searches.value = response
  },
  { immediate: true },
)

const isDialogOpen = ref(false)
const openPost = () => {
  isDialogOpen.value = true
}
</script>
