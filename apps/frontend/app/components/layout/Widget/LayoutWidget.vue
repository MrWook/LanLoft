<template>
  <VCard
    :to="to"
    :elevation="elevation"
    :class="{ 'widget--wrap-title': wrapTitle }"
    class="widget"
    data-testid="layout-widget"
    min-width="300"
  >
    <VImg v-if="Boolean(image)" :src="image" data-testid="widget-image" />
    <VToolbar
      v-if="enableHeader"
      color="transparent"
      data-testid="widget-header"
      density="comfortable"
    >
      <slot name="widget-header-text">
        <VToolbarTitle data-testid="widget-header-text">
          <h2 class="widget-title">
            <slot name="widget-title-prepend" />
            {{ title }}
          </h2>
        </VToolbarTitle>
      </slot>
      <slot name="widget-header-action" />
    </VToolbar>
    <VDivider
      v-if="enableHeader && enableContent"
      data-testid="widget-divider"
    />
    <VCardText v-if="enableContent" data-testid="widget-content">
      <slot name="widget-content" />
    </VCardText>

    <VDivider
      v-if="enableContent && enableContentActions"
      data-testid="widget-divider-actions"
    />
    <VCardActions
      v-if="enableContentActions"
      data-testid="widget-content-action"
    >
      <slot name="widget-content-action" />
    </VCardActions>
  </VCard>
</template>

<script lang="ts" setup>
interface Props {
  title?: string
  image?: string
  to?: string
  enableHeader?: boolean
  enableContent?: boolean
  enableContentActions?: boolean
  elevation?: number
  // a long title wraps onto further lines instead of being cut off
  wrapTitle?: boolean
}

withDefaults(defineProps<Props>(), {
  title: '',
  image: '',
  to: '',
  enableHeader: true,
  enableContent: true,
  enableContentActions: false,
  elevation: 0,
  wrapTitle: false,
})
</script>

<style lang="scss">
h1 {
  margin-top: 0;
}
.widget-title {
  font-family: var(--v-font-heading);
  font-size: 1.1875rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  margin-block: 1.1em;
}
.widget {
  height: 100%;

  .v-card {
    height: 100%;
  }
}

// VToolbar sets the height of its content inline, so it only grows with the title through !important. Only the
// widget's own header, not the toolbars in its content.
.widget--wrap-title > .v-toolbar {
  > .v-toolbar__content {
    height: auto !important;
    min-height: 56px;
  }

  .v-toolbar-title__placeholder {
    white-space: normal;
  }

  .widget-title {
    margin-block: 12px;
  }
}
</style>
