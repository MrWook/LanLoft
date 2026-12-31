<template>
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
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface AdminGamesFilter {
  search: string
}

interface Props {
  modelValue: AdminGamesFilter
}

const props = defineProps<Props>()
const filter = useModelWrapper<AdminGamesFilter>(props)
</script>

<style scoped>
.games-search {
  max-width: 400px;
}
</style>
