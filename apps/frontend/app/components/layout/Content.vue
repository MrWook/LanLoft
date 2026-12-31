<template>
  <!-- the target of the skip link, focusable from the script only -->
  <VMain id="main-content" tabindex="-1" data-testid="layout-content">
    <!-- the announcements are only fetched in the browser, where the live connection is -->
    <ClientOnly>
      <AnnouncementStrip />
    </ClientOnly>
    <VContainer fluid>
      <slot />
    </VContainer>
  </VMain>
</template>

<script lang="ts" setup>
import AnnouncementStrip from '~/components/layout/AnnouncementStrip.vue'
</script>
