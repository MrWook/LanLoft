<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="games"
        :allowed="$games.isAllowedToUpdateData.value"
        @add="onUpdateData"
      >
        <template #add-button-text>
          {{ $i18n.t('pages.games.updateData') }}
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <!-- Statistics Cards -->
    <VCol cols="12" v-if="statistics">
      <VRow>
        <VCol cols="3">
          <VCard>
            <VCardText>
              <div class="text-h6">{{ statistics.total }}</div>
              <div class="text-caption">
                {{ $i18n.t('pages.games.stats.total') }}
              </div>
            </VCardText>
          </VCard>
        </VCol>
        <VCol cols="3">
          <VCard>
            <VCardText>
              <div class="text-h6">{{ statistics.complete }}</div>
              <div class="text-caption">
                {{ $i18n.t('pages.games.stats.complete') }}
              </div>
            </VCardText>
          </VCard>
        </VCol>
        <VCol cols="3">
          <VCard>
            <VCardText>
              <div class="text-h6">{{ statistics.gamedigOnly }}</div>
              <div class="text-caption">
                {{ $i18n.t('pages.games.stats.gamedigOnly') }}
              </div>
            </VCardText>
          </VCard>
        </VCol>
        <VCol cols="3">
          <VCard>
            <VCardText>
              <div class="text-h6">{{ statistics.etiOnly }}</div>
              <div class="text-caption">
                {{ $i18n.t('pages.games.stats.etiOnly') }}
              </div>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>
    </VCol>

    <!-- Action Bar -->
    <VCol cols="12" v-if="selectedGames.length > 0">
      <VCard>
        <VCardText>
          <div class="d-flex align-center justify-space-between">
            <div>
              {{
                $i18n.t('pages.games.selected', { count: selectedGames.length })
              }}
            </div>
            <div>
              <VBtn
                v-if="selectedGames.length === 2 && canMergeSelected"
                color="primary"
                :disabled="!$games.isAllowedToMerge.value"
                @click="onMergeSelected"
              >
                {{ $i18n.t('pages.games.merge') }}
              </VBtn>
              <VBtn variant="outlined" @click="clearSelection" class="ml-2">
                {{ $i18n.t('common.clear') }}
              </VBtn>
            </div>
          </div>
        </VCardText>
      </VCard>
    </VCol>

    <!-- Games Table -->
    <VCol cols="12" class="entry-row">
      <VDataTable
        v-model="selectedGames"
        :headers="headers"
        :items="data || []"
        item-value="name"
        :loading="status === 'pending'"
        show-select
        :item-props="getItemProps"
        @update:model-value="onSelectionChange"
      >
        <template #item.status="{ item }">
          <VChip :color="getStatusColor(item)" size="small" variant="flat">
            {{ getStatusText(item) }}
          </VChip>
        </template>

        <template #item.gamedigId="{ item }">
          <VIcon v-if="item.gamedigId" color="success" size="small">
            mdi-check-circle
          </VIcon>
          <VIcon v-else color="grey" size="small">mdi-minus-circle</VIcon>
        </template>

        <template #item.etiId="{ item }">
          <VIcon v-if="item.etiId" color="success" size="small">
            mdi-check-circle
          </VIcon>
          <VIcon v-else color="grey" size="small">mdi-minus-circle</VIcon>
        </template>
      </VDataTable>
    </VCol>

    <!-- Update Data Dialog -->
    <DialogUpdateData
      v-model="isUpdateDataDialogOpen"
      @success="onUpdateDataSuccess"
    />

    <!-- Merge Confirmation Dialog -->
    <DialogConfirm
      v-model="isMergeDialogOpen"
      :data="mergeDialogData"
      @confirm="onConfirmMerge"
    />
  </VRow>
</template>

<script lang="ts" setup>
import type { DataTableHeader } from '~/types'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useGames from '~/composables/admin/useGames'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'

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

// Table headers
const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.games.table.name'),
    key: 'name',
    sortable: true,
  },
  {
    title: $i18n.t('pages.games.table.status'),
    key: 'status',
    sortable: false,
  },
  {
    title: $i18n.t('pages.games.table.gamedigId'),
    key: 'gamedigId',
    sortable: false,
  },
  {
    title: $i18n.t('pages.games.table.etiId'),
    key: 'etiId',
    sortable: false,
  },
]

// Computed properties
const statistics = computed(() => {
  if (!data.value) return null

  const total = data.value.length
  let complete = 0
  let gamedigOnly = 0
  let etiOnly = 0

  data.value.forEach((game) => {
    const status = $games.getGameStatus(game)
    if (status === 'complete') complete++
    else if (status === 'gamedig-only') gamedigOnly++
    else if (status === 'eti-only') etiOnly++
  })

  return { total, complete, gamedigOnly, etiOnly }
})

const canMergeSelected = computed(() => {
  if (selectedGames.value.length !== 2 || !data.value) return false

  const game1 = data.value.find((g) => g.name === selectedGames.value[0])
  const game2 = data.value.find((g) => g.name === selectedGames.value[1])

  if (!game1 || !game2) return false

  return $games.canMergeGames(game1, game2)
})

// Methods
const getItemProps = (item: ListGamesPayloadSchema[0]) => {
  const status = $games.getGameStatus(item)
  return {
    disabled:
      status === 'complete' &&
      selectedGames.value.length >= maxSelection &&
      !selectedGames.value.includes(item.name),
  }
}

const getStatusColor = (item: ListGamesPayloadSchema[0]) => {
  const status = $games.getGameStatus(item)
  switch (status) {
    case 'complete':
      return 'success'
    case 'gamedig-only':
      return 'warning'
    case 'eti-only':
      return 'info'
    default:
      return 'grey'
  }
}

const getStatusText = (item: ListGamesPayloadSchema[0]) => {
  const status = $games.getGameStatus(item)
  switch (status) {
    case 'complete':
      return $i18n.t('pages.games.status.complete')
    case 'gamedig-only':
      return $i18n.t('pages.games.status.gamedigOnly')
    case 'eti-only':
      return $i18n.t('pages.games.status.etiOnly')
    default:
      return $i18n.t('pages.games.status.unknown')
  }
}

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
    title: $i18n.t('pages.games.merge.title'),
    message: $i18n.t('pages.games.merge.message', {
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

<style scoped>
.entry-row {
  /* Add any specific styling for the games table */
}
</style>
