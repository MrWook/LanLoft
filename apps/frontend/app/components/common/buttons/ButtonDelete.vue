<template>
  <VBtn
    :icon="mdiDeleteOutline"
    :aria-label="
      label ? $t('removeNamed', { name: shortName(label) }) : $t('remove')
    "
    data-testid="button-delete"
    density="compact"
    variant="plain"
    @click="onClick"
  />
</template>

<script lang="ts" setup>
import shortName from '~/utils/shortName'
import { mdiDeleteOutline } from '@mdi/js'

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
