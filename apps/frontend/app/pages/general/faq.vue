<template>
  <PageFaq />
</template>
<script lang="ts" setup>
// we use an extra component so that we can show the rules in a shorter way on the main page
import PageFaq from '~/components/pages/general/PageFaq.vue'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.general.faq')),
})
</script>
