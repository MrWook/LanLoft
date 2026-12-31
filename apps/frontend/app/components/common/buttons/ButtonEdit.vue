<template>
  <VBtn
    :icon="mdiPencil"
    :aria-label="
      label ? $t('editNamed', { name: shortName(label) }) : $t('edit')
    "
    data-testid="button-edit"
    density="compact"
    variant="plain"
    @click="onClick"
  />
</template>

<script lang="ts" setup>
import shortName from '~/utils/shortName'
import { mdiPencil } from '@mdi/js'

interface Props {
  // The entry the button is about, so a screen reader names it instead of hearing the same word once per row.
  label?: string
}

defineProps<Props>()
const $emit = defineEmits(['click'])

const onClick = (event: Event) => {
  $emit('click', event)
}
</script>
