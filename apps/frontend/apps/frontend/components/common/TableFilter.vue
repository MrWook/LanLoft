<template>
  <VExpansionPanels class="my-3">
    <VExpansionPanel>
      <VExpansionPanelTitle data-testid="table-filter-accordion">
        {{ $t('table.filter') }}
        <VChip
          v-for="(value, key) in filter"
          :key="key"
          class="ml-2"
          closable
          :data-testid="`chip-remove-${key}`"
          @click:close="removeFilter(key, $event)"
        >
          {{ key }}: {{ value }}
        </VChip>
      </VExpansionPanelTitle>
      <VExpansionPanelText>
        <slot />
      </VExpansionPanelText>
    </VExpansionPanel>
  </VExpansionPanels>
</template>

<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import removeEmptyEntriesFromObject from '~/utils/removeEmptyEntriesFromObject'

interface Props {
  modelValue: Record<string, any>
}

const props = defineProps<Props>()
const data = useModelWrapper<Record<string, any>>(props)

const filter = computed<Record<string, any>>(() => {
  return removeEmptyEntriesFromObject(data.value)
})
const removeFilter = (key: string, event: Event) => {
  event.preventDefault()
  event.stopPropagation()
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete data.value[key]
}
</script>
