<template>
  <VBtn
    :icon="mdiMinus"
    :aria-label="$t('remove')"
    data-testid="button-delete"
    density="compact"
    variant="plain"
    @click="onClick"
  />
</template>

<script lang="ts" setup>
import { mdiMinus } from '@mdi/js'
const $emit = defineEmits(['click'])

const onClick = (event: Event) => {
  $emit('click', event)
}
</script>
