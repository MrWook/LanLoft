<template>
  <!-- straight on the page background instead of a card, so the title does not look like one more content card -->
  <header class="page-header" data-testid="page-header">
    <!-- flat buttons, like the ones in a card header -->
    <VDefaultsProvider :defaults="{ VBtn: { variant: 'text' } }">
      <div class="page-header-bar">
        <!-- in front of the title, e.g. the way back to the page above -->
        <slot name="prepend" />
        <component
          :is="headingTag"
          class="page-header-title"
          data-testid="page-header-title"
        >
          {{ usedTitle }}
        </component>
        <div class="page-header-actions">
          <slot name="actions" />
          <ButtonShowMore
            v-if="showMoreLink"
            :to="showMoreLink"
            :title="usedTitle"
          />
          <VBtn
            v-if="allowed && !disableCta"
            data-testid="dialog-open-add"
            @click="add"
          >
            <VIcon :icon="mdiPlus" />
            <span>{{ $t('add') }}</span>
          </VBtn>
        </div>
      </div>
    </VDefaultsProvider>
    <p
      v-if="headerContent"
      class="page-header-content"
      data-testid="page-header-content"
    >
      {{ headerContent }}
    </p>
  </header>
</template>

<script lang="ts" setup>
import { mdiPlus } from '@mdi/js'
import ButtonShowMore from '~/components/common/buttons/ButtonShowMore.vue'
import { useI18n } from 'vue-i18n'

export interface Props {
  name: string
  headerContent?: string
  showMoreLink?: string
  allowed?: boolean
  disableCta?: boolean
  title?: string
  // heads a section of the home page without linking to a page, which the h1 of the home page sits above
  isSection?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  headerContent: '',
  showMoreLink: '',
  allowed: false,
  disableCta: false,
  title: '',
  isSection: false,
})

const $emit = defineEmits(['add'])

const add = () => {
  $emit('add')
}

// the title of the page, unless it heads a section of the home page
const headingTag = computed(() =>
  props.isSection || props.showMoreLink ? 'h2' : 'h1',
)

const $i18n = useI18n()
const usedTitle = computed(() => {
  if (props.title) {
    return props.title
  }
  return $i18n.t(`pages.${props.name}.header`)
})
</script>

<style lang="scss" scoped>
.page-header-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 16px;
  // as high as a card header, so the page does not move when an action appears
  min-height: 48px;
}

.page-header-title {
  flex: 1 1 auto;
  margin: 0;
  // larger than the titles of the cards below it, condensed and in capitals like the boards of the hall
  font-family: var(--v-font-heading);
  font-size: clamp(1.5rem, 1rem + 2.5vw, 2rem);
  font-weight: 700;
  letter-spacing: 0.03em;
  line-height: 1.15;
  text-transform: uppercase;
}

.page-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.page-header-content {
  margin-top: 4px;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}
</style>
