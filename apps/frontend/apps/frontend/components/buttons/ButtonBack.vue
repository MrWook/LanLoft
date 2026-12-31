<template>
  <VBtn icon="mdi-arrow-left" :to="to" data-testid="button-back" />
</template>

<script lang="ts" setup>
interface Props {
  to: string
}

defineProps<Props>()
</script>
