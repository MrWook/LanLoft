<template>
  <div class="games-filter">
    <!-- open right away, behind a closed panel the search of 500 games was easy to miss -->
    <VTextField
      :model-value="filter.search"
      data-testid="text-field-search"
      class="games-search"
      :prepend-inner-icon="mdiMagnify"
      :label="$t(`pages.gamesAdmin.search`)"
      clearable
      single-line
      hide-details
      @update:model-value="filter.search = $event ?? ''"
    />
    <VCheckbox
      v-model="filter.onlyUnmerged"
      data-testid="games-only-unmerged"
      :label="$t('pages.gamesAdmin.onlyUnmerged')"
      hide-details
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface AdminGamesFilter {
  search: string
  onlyUnmerged: boolean
}

interface Props {
  modelValue: AdminGamesFilter
}

const props = defineProps<Props>()
const filter = useModelWrapper<AdminGamesFilter>(props)
</script>

<style scoped>
.games-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}

.games-search {
  flex: 1 1 240px;
  max-width: 400px;
}
</style>
