<template>
  <PagePlaying />
</template>

<script lang="ts" setup>
import PagePlaying from '~/components/pages/gaming/PagePlaying.vue'

// Page setup
const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.gaming.playing')),
})
</script>
