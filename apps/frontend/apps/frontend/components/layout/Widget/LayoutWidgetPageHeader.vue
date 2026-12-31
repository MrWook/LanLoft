<template>
  <LayoutWidget :enable-content="enableHeaderContent" :title="usedTitle">
    <template #widget-header-action>
      <slot name="actions" />
      <VBtn v-if="showMoreLink" nuxt :to="showMoreLink">
        {{ $t('showMore') }}
      </VBtn>
      <VBtn
        v-if="allowed && !disableCta"
        data-testid="dialog-open-add"
        @click="add"
      >
        <VIcon>mdi-plus</VIcon>
        <span>{{ $t('add') }}</span>
      </VBtn>
    </template>
    <template #widget-content>
      {{ headerContent }}
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import { useI18n } from 'vue-i18n'

export interface Props {
  name: string
  headerContent?: string
  showMoreLink?: string
  allowed?: boolean
  disableCta?: boolean
  title?: string
}

const props = withDefaults(defineProps<Props>(), {
  headerContent: '',
  showMoreLink: '',
  allowed: false,
  disableCta: false,
  title: '',
})

const enableHeaderContent = computed(() => {
  return !!props.headerContent
})

const $emit = defineEmits(['add'])

const add = () => {
  $emit('add')
}

const $i18n = useI18n()
const usedTitle = computed(() => {
  if (props.title) {
    return props.title
  }
  return $i18n.t(`pages.${props.name}.header`)
})
</script>
