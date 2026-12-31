<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="isEdit && editTitle ? editTitle : title"
    :btn-primary-text="primaryBtnText"
    @save="save"
  >
    <template #default>
      <slot />
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { useI18n } from 'vue-i18n'

interface Props {
  title: string
  // the title while editing, e.g. "Edit rule" instead of "Add rule"
  editTitle?: string
  modelValue: boolean
  isEdit?: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const $i18n = useI18n()
const primaryBtnText = computed(() => {
  if (props.isEdit) {
    return $i18n.t('form.edit')
  }
  return $i18n.t('form.submit')
})

const save = async () => {
  if (props.isEdit) {
    $emit('edit')
    return
  }
  $emit('save')
}
</script>
