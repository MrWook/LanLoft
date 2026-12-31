<template>
  <div>
    <VitePwaManifest />
    <!-- a page that loads its data before it shows would otherwise look as if the click did nothing -->
    <NuxtLoadingIndicator color="rgb(var(--v-theme-primary))" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'

// Screen readers and translation tools take the language of the page from <html lang>
const { locale } = useI18n()
useHead({ htmlAttrs: { lang: locale } })
</script>
