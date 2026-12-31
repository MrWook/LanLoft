<template>
  <PageServer />
</template>

<script lang="ts" setup>
import PageServer from '~/components/pages/gaming/PageServer.vue'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.gaming.server')),
})
</script>
