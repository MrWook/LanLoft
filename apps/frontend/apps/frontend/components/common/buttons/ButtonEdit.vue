<template>
  <VBtn
    icon="mdi-pencil"
    data-testid="button-edit"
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
