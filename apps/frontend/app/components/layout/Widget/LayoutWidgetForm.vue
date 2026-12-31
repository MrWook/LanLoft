<template>
  <LayoutWidget :title="title" :enable-content-actions="enableContentActions">
    <template #widget-content>
      <VForm
        ref="form"
        v-model="isFormValid"
        lazy-validation
        @submit.prevent="primaryFn"
      >
        <slot />
        <VBtn class="d-none" type="submit"></VBtn>
      </VForm>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <VBtn v-if="btnSecondaryShow" color="secondary" @click="secondaryFn">
        {{ secondaryText }}
      </VBtn>
      <VBtn
        v-if="btnPrimaryShow"
        :color="btnPrimaryColor"
        :disabled="isLoading"
        @click="primaryFn"
      >
        {{ primaryText }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import type { VFormRef } from '~/types'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'

const emit = defineEmits(['primary', 'secondary'])
const props = withDefaults(defineProps<LayoutWidgetFormProps>(), {
  btnPrimaryColor: 'primary',
  btnPrimaryShow: true,
  btnSecondaryShow: true,
})
const form = ref<VFormRef | null>(null)

const isFormValid = ref(false)

const $i18n = useI18n()
const primaryText = computed(() => {
  if (props.btnPrimaryText) {
    return props.btnPrimaryText
  }
  return $i18n.t('form.save')
})
const primaryFn = async () => {
  if (props.isLoading) {
    return
  }
  if (!form.value) {
    return
  }
  const validated = await form.value.validate()
  if (!validated.valid) {
    return
  }
  emit('primary')
}

const secondaryText = computed(() => {
  if (props.btnSecondaryText) {
    return props.btnSecondaryText
  }
  return $i18n.t('form.cancel')
})
const secondaryFn = () => {
  emit('secondary')
}
</script>
