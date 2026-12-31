<template>
  <VBtn
    icon="mdi-minus"
    data-testid="button-delete"
    density="compact"
    variant="plain"
    @click="onClick"
  />
</template>

<script lang="ts" setup>
const $emit = defineEmits(['click'])

const onClick = (event: Event) => {
  $emit('click', event)
}
</script>
