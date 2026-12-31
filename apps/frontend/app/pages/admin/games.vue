<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="gamesAdmin">
        <template #actions>
          <VBtn
            v-if="$games.isAllowedToUpdateData.value"
            data-testid="dialog-open-add"
            @click="onUpdateData"
          >
            <VIcon :icon="mdiRefresh" />
            <!-- names what is updated, a bare "update" reads like reloading the table -->
            <span>{{ $t('pages.gamesAdmin.updateData.title') }}</span>
          </VBtn>
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <!-- Games Table -->
    <VCol cols="12" class="entry-row">
      <AdminGamesFilter v-model="filter" class="mb-4" />
      <DataTableCards
        v-model="selectedGames"
        :headers="headers"
        :search="filter.search"
        :items="filteredGames"
        item-value="name"
        :loading="status === 'pending'"
        show-select
        @update:model-value="onSelectionChange"
      >
        <!-- a merge takes exactly two games, selecting all of them is never what is meant -->
        <template #[`header.data-table-select`]>
          <span class="d-sr-only">
            {{ $i18n.t('pages.gamesAdmin.select') }}
          </span>
        </template>
        <!-- Action bar, shown without a selection as well so the checkboxes have a visible purpose -->
        <template #top>
          <div class="merge-bar" data-testid="games-merge-bar">
            <div class="merge-bar-text">
              <div v-if="selectedGames.length > 0" class="font-weight-medium">
                {{
                  $i18n.t('pages.gamesAdmin.selected', {
                    count: selectedGames.length,
                  })
                }}
              </div>
              <div class="text-medium-emphasis" data-testid="games-merge-hint">
                {{ mergeHint }}
              </div>
            </div>
            <!-- the first selected game is kept, so the order of the clicks would decide which name survives -->
            <VBtn
              v-if="canMergeSelected"
              variant="text"
              :prepend-icon="mdiSwapHorizontal"
              data-testid="games-merge-swap"
              @click="swapSelection"
            >
              {{ $i18n.t('pages.gamesAdmin.swap') }}
            </VBtn>
            <VBtn
              v-if="selectedGames.length > 0"
              variant="outlined"
              @click="clearSelection"
            >
              {{ $i18n.t('pages.gamesAdmin.clearSelection') }}
            </VBtn>
            <VBtn
              color="primary"
              :disabled="!isMergeEnabled"
              @click="onMergeSelected"
            >
              {{ $i18n.t('pages.gamesAdmin.merge.action') }}
            </VBtn>
          </div>
        </template>
        <template #[`item.gamedigId`]="{ item }">
          {{ item.gamedigId || emptyCell }}
        </template>
        <template #[`item.etiId`]="{ item }">
          {{ item.etiId || emptyCell }}
        </template>
      </DataTableCards>
    </VCol>

    <!-- Update Data Dialog -->
    <DialogUpdateData
      v-model="isUpdateDataDialogOpen"
      @success="onUpdateDataSuccess"
    />

    <DialogConfirm
      v-model="isMergeDialogOpen"
      :data="mergeDialogData"
      :title="mergeDialogData?.title"
      :text="mergeDialogData?.message"
      :confirm-text="$i18n.t('pages.gamesAdmin.merge.action')"
      @confirm="onConfirmMerge"
    />
  </VRow>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import { mdiRefresh, mdiSwapHorizontal } from '@mdi/js'
import type { DataTableHeader } from '~/types'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogUpdateData from '~/components/dialogs/pages/DialogUpdateData.vue'
import useGames from '~/composables/admin/useGames'
import AdminGamesFilter from '~/components/pages/admin/AdminGamesFilter.vue'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'

// Composables
const $games = useGames()
const $i18n = useI18n()

// Page setup
useHead({
  title: $i18n.t('menu.admin.games'),
})

// Data fetching
const {
  data: loadedGames,
  refresh,
  status,
} = await useAsyncData('games-list', async () => {
  return await $games.apiList()
})
const data = useLastLoaded<ListGamesPayloadSchema>(loadedGames, [])

// Selection state
const selectedGames = ref<string[]>([])
const maxSelection = 2

// Dialog state
const isUpdateDataDialogOpen = ref(false)
const isMergeDialogOpen = ref(false)
const mergeDialogData = ref<{
  title: string
  message: string
  games: ListGamesPayloadSchema
} | null>(null)
const filter = ref({ search: '', onlyUnmerged: false })

// Table headers
const emptyCell = '–'
const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.gamesAdmin.table.name'),
    key: 'name',
    sortable: true,
  },
  {
    title: $i18n.t('pages.gamesAdmin.table.gamedigId'),
    key: 'gamedigId',
  },
  {
    title: $i18n.t('pages.gamesAdmin.table.etiId'),
    key: 'etiId',
  },
]

const canMergeSelected = computed(() => {
  if (selectedGames.value.length !== 2) return false

  const game1 = data.value.find((g) => g.name === selectedGames.value[0])
  const game2 = data.value.find((g) => g.name === selectedGames.value[1])

  if (!game1 || !game2) return false

  return $games.canMergeGames(game1, game2)
})
// A game with both ids is merged already, so the filter leaves the games a merge can still pair
const filteredGames = computed(() =>
  filter.value.onlyUnmerged
    ? data.value.filter((game) => !game.gamedigId || !game.etiId)
    : data.value,
)

// says why two selected games cannot be merged, instead of only disabling the button, and which one stays when
// they can
const mergeHint = computed(() => {
  if (canMergeSelected.value) {
    return $i18n.t('pages.gamesAdmin.mergeDirection', {
      keep: selectedGames.value[0],
      remove: selectedGames.value[1],
    })
  }
  if (selectedGames.value.length === maxSelection) {
    return $i18n.t('pages.gamesAdmin.cannotMerge')
  }
  return $i18n.t('pages.gamesAdmin.mergeHint')
})
const isMergeEnabled = computed(() => {
  return canMergeSelected.value && $games.isAllowedToMerge.value
})

const onSelectionChange = (selection: string[]) => {
  // Limit selection to maxSelection items
  if (selection.length > maxSelection) {
    selectedGames.value = selection.slice(-maxSelection)
  } else {
    selectedGames.value = selection
  }
}

const swapSelection = () => {
  selectedGames.value = [...selectedGames.value].reverse()
}

const clearSelection = () => {
  selectedGames.value = []
}

const onUpdateData = () => {
  isUpdateDataDialogOpen.value = true
}

const onUpdateDataSuccess = async () => {
  await refresh()
  clearSelection()
}

const onMergeSelected = () => {
  if (selectedGames.value.length !== 2) return

  const game1 = data.value.find((g) => g.name === selectedGames.value[0])
  const game2 = data.value.find((g) => g.name === selectedGames.value[1])

  if (!game1 || !game2) return

  mergeDialogData.value = {
    title: $i18n.t('pages.gamesAdmin.merge.title'),
    message: $i18n.t('pages.gamesAdmin.merge.message', {
      game1: game1.name,
      game2: game2.name,
    }),
    games: [game1, game2],
  }

  isMergeDialogOpen.value = true
}

const onConfirmMerge = async () => {
  if (selectedGames.value.length !== 2) return

  const result = await $games.apiMerge({
    targetName: selectedGames.value[0],
    sourceName: selectedGames.value[1],
  })

  // A refused merge mostly means another admin merged or removed one of the games first, so the list is reloaded
  // either way and the retry starts from what is stored. The selection stays only after a failure, to retry it.
  await refresh()
  if (result?.success) {
    clearSelection()
  }
}
</script>

<style lang="scss" scoped>
.merge-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 12px 16px;
  border-bottom: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.merge-bar-text {
  flex: 1 1 auto;
}
</style>
