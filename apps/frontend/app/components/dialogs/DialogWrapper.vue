<template>
  <!-- scrollable: a tall form scrolls between the title and the buttons, which stay in view. opened: the dialog has
       finished opening, and a field focused now keeps the focus, which Vuetify would move to the dialog before. -->
  <VDialog
    v-model="isOpen"
    :persistent="persistent"
    :max-width="maxWidth"
    scrollable
    data-testid="dialog-wrapper"
    @after-enter="emit('opened')"
  >
    <template #activator="{ props }">
      <slot name="activator" v-bind="props" />
    </template>

    <LayoutWidgetForm
      :title="title"
      :enable-content-actions="true"
      :btn-primary-text="btnPrimaryText"
      :btn-primary-color="btnPrimaryColor"
      :btn-primary-show="btnPrimaryShow"
      :btn-secondary-show="btnSecondaryShow"
      :btn-secondary-text="btnSecondaryText"
      :is-loading="isLoading"
      :is-primary-disabled="isPrimaryDisabled"
      @primary="save"
      @secondary="close"
    >
      <template #default>
        <slot />
      </template>
    </LayoutWidgetForm>
  </VDialog>
</template>

<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'

interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  persistent?: boolean
  maxWidth?: number
}

const emit = defineEmits(['update:modelValue', 'save', 'opened'])
const componentProps = withDefaults(defineProps<Props>(), {
  // wide enough for two fields side by side, e.g. ip and port, on large screens
  maxWidth: 640,
  btnPrimaryShow: true,
  btnSecondaryShow: true,
})
const isOpen = useModelWrapper<boolean>(componentProps)

const save = async () => {
  emit('save')
}

const close = () => {
  isOpen.value = false
}
</script>
