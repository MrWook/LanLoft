<template>
  <PageGameInformation />
</template>

<script lang="ts" setup>
// we use an extra component so that we can show the rules in a shorter way on the main page
import PageGameInformation from '~/components/pages/gaming/gameInformation/PageGameInformation.vue'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.gaming.gameInformation')),
})
</script>
