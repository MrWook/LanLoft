<template>
  <VBtn
    :icon="mdiPencil"
    :aria-label="$t('edit')"
    data-testid="button-edit"
    density="compact"
    variant="plain"
    @click="onClick"
  />
</template>

<script lang="ts" setup>
import { mdiPencil } from '@mdi/js'
const $emit = defineEmits(['click'])

const onClick = (event: Event) => {
  $emit('click', event)
}
</script>
