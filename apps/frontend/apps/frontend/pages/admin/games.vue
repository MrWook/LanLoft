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
            <VIcon :icon="mdiPlus" />
            <span>{{ $t('update') }}</span>
          </VBtn>
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <!-- Action Bar -->
    <VCol v-if="selectedGames.length > 0" cols="12">
      <VCard>
        <VCardText>
          <div class="d-flex align-center justify-space-between">
            <div>
              {{
                $i18n.t('pages.gamesAdmin.selected', {
                  count: selectedGames.length,
                })
              }}
            </div>
            <div>
              <VBtn
                v-if="selectedGames.length === 2 && canMergeSelected"
                color="primary"
                :disabled="!$games.isAllowedToMerge.value"
                @click="onMergeSelected"
              >
                {{ $i18n.t('pages.gamesAdmin.merge.action') }}
              </VBtn>
              <VBtn variant="outlined" class="ml-2" @click="clearSelection">
                {{ $i18n.t('pages.gamesAdmin.clearSelection') }}
              </VBtn>
            </div>
          </div>
        </VCardText>
      </VCard>
    </VCol>

    <!-- Games Table -->
    <VCol cols="12" class="entry-row">
      <AdminGamesFilter v-model="filter" />
      <VDataTable
        v-model="selectedGames"
        :headers="headers"
        :search="filter.search"
        :items="data || []"
        item-value="name"
        :loading="status === 'pending'"
        show-select
        @update:model-value="onSelectionChange"
      ></VDataTable>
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
import { mdiPlus } from '@mdi/js'
import type { DataTableHeader } from '~/types'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogUpdateData from '~/components/dialogs/pages/DialogUpdateData.vue'
import useGames from '~/composables/admin/useGames'
import AdminGamesFilter from '~/components/pages/admin/AdminGamesFilter.vue'

// Composables
const $games = useGames()
const $i18n = useI18n()

// Page setup
useHead({
  title: $i18n.t('menu.admin.games'),
})

// Data fetching
const { data, refresh, status } = await useAsyncData('games-list', async () => {
  return await $games.apiList()
})

// Selection state
const selectedGames = ref<string[]>([])
const maxSelection = 2

// Dialog state
const isUpdateDataDialogOpen = ref(false)
const isMergeDialogOpen = ref(false)
const mergeDialogData = ref<any>(null)
const filter = ref({ search: '' })

// Table headers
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
  if (selectedGames.value.length !== 2 || !data.value) return false

  const game1 = data.value.find((g) => g.name === selectedGames.value[0])
  const game2 = data.value.find((g) => g.name === selectedGames.value[1])

  if (!game1 || !game2) return false

  return $games.canMergeGames(game1, game2)
})

const onSelectionChange = (selection: string[]) => {
  // Limit selection to maxSelection items
  if (selection.length > maxSelection) {
    selectedGames.value = selection.slice(-maxSelection)
  } else {
    selectedGames.value = selection
  }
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
  if (selectedGames.value.length !== 2 || !data.value) return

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

  if (result?.success) {
    await refresh()
    clearSelection()
    // Show success notification
  } else {
    // Show error notification
  }
}
</script>
