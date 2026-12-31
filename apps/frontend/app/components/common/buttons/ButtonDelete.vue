<template>
  <VBtn
    :icon="mdiDeleteOutline"
    :aria-label="$t('remove')"
    data-testid="button-delete"
    density="compact"
    variant="plain"
    @click="onClick"
  />
</template>

<script lang="ts" setup>
import { mdiDeleteOutline } from '@mdi/js'
const $emit = defineEmits(['click'])

const onClick = (event: Event) => {
  $emit('click', event)
}
</script>
