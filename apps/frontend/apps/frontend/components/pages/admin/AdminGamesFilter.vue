<template>
  <TableFilter v-model="filter">
    <VRow>
      <VCol cols="6">
        <VTextField
          v-model="filter.search"
          data-testid="text-field-search"
          :append-icon="mdiMagnify"
          :label="$t(`pages.gamesAdmin.search`)"
          single-line
          hide-details
        />
      </VCol>
    </VRow>
  </TableFilter>
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import TableFilter from '~/components/common/TableFilter.vue'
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
