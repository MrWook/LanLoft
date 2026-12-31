<template>
  <div>
    <VitePwaManifest />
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
