<template>
  <VMain data-testid="layout-content">
    <VContainer fluid>
      <slot />
    </VContainer>
  </VMain>
</template>

<script lang="ts" setup></script>
<style>
.v-main {
  padding-top: 64px; /* stop the transition on load for the header */
}
</style>
