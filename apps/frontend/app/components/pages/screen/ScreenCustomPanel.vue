<template>
  <section
    class="screen-custom-panel"
    :class="{ 'screen-custom-panel--split': hasImage && hasText }"
    data-testid="screen-custom-panel"
  >
    <h2 class="screen-custom-panel__label">{{ panel.title }}</h2>
    <div class="screen-custom-panel__body">
      <img
        v-if="hasImage"
        class="screen-custom-panel__image"
        :src="imageSrc"
        :alt="panel.title"
        data-testid="screen-custom-panel-image"
      />
      <div
        v-if="hasText"
        class="screen-custom-panel__text"
        :class="`screen-custom-panel__text--${textSize}`"
        data-testid="screen-custom-panel-text"
      >
        <MarkdownView :model-value="markup" />
      </div>
    </div>
  </section>
</template>

<script lang="ts" setup>
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import MarkdownView from '~/components/common/MarkdownView.vue'
import sponsorLogoUrl from '~/utils/sponsorLogoUrl'

interface Props {
  panel: ScreenPanelItem
}

const props = defineProps<Props>()

// The font steps down with the length of the text, so a long one still fits the screen; the rest is cut off with a
// fade at the bottom.
const LARGE_TEXT = 200
const MEDIUM_TEXT = 600

const markup = computed(() => props.panel.markup?.trim() ?? '')
const hasText = computed(() => markup.value !== '')
const hasImage = computed(() => props.panel.imageUrl !== null)
// the backend stores the path like the one of a sponsor's logo
const imageSrc = computed(() =>
  props.panel.imageUrl === null
    ? undefined
    : sponsorLogoUrl(props.panel.imageUrl),
)
const textSize = computed(() => {
  if (markup.value.length <= LARGE_TEXT) {
    return 'large'
  }
  return markup.value.length <= MEDIUM_TEXT ? 'medium' : 'small'
})
</script>

<style lang="scss" scoped>
.screen-custom-panel {
  display: flex;
  flex-direction: column;
  gap: 4vh;
  height: 100%;
}

.screen-custom-panel__label {
  margin: 0;
  color: rgb(var(--v-theme-primary));
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-custom-panel__body {
  display: flex;
  flex: 1;
  gap: 4vw;
  align-items: center;
  min-height: 0;
}

.screen-custom-panel__image {
  flex: 1;
  min-width: 0;
  max-height: 100%;
  object-fit: contain;
  // without a text the image takes the whole panel, so it is not stretched past its own size
  width: 100%;
  height: 100%;
}

.screen-custom-panel--split .screen-custom-panel__image {
  flex: 0 1 45%;
}

.screen-custom-panel__text {
  flex: 1;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  line-height: 1.2;
  // fades out, so a text cut off at the bottom does not look like its end
  mask-image: linear-gradient(to bottom, #000 88%, transparent);
}

.screen-custom-panel__text--large {
  font-size: max(2rem, min(4.5vw, 8vh));
  font-weight: 700;
}

.screen-custom-panel__text--medium {
  font-size: max(1.5rem, min(3vw, 5.4vh));
  font-weight: 600;
}

.screen-custom-panel__text--small {
  font-size: max(1.25rem, min(2.2vw, 3.9vh));
}

// the Markdown's own margins are made for a page, the screen keeps the paragraphs close
.screen-custom-panel__text :deep(p) {
  margin-block: 0 0.5em;
}

// the text is cut off at its edges, so a list's markers need room inside it, growing with the font
.screen-custom-panel__text :deep(ul),
.screen-custom-panel__text :deep(ol) {
  padding-inline-start: 1.2em;
}
</style>
