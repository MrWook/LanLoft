<template>
  <!-- the visible "show more" alone does not tell screen readers where the link goes -->
  <VBtn nuxt :to="to" :aria-label="`${$t('showMore')}: ${title}`">
    {{ $t('showMore') }}
  </VBtn>
</template>

<script lang="ts" setup>
interface Props {
  to: string
  title: string
}

defineProps<Props>()
</script>
