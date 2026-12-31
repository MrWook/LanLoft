<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="isEdit && editTitle ? editTitle : title"
    :btn-primary-text="primaryBtnText"
    :is-loading="isLoading"
    :is-primary-disabled="isPrimaryDisabled"
    :persistent="isLoading"
    @save="save"
  >
    <!-- persistent while saving, so a click beside it or Escape doesn't hide a save that is still on its way -->
    <template #default>
      <slot :is-saving="isLoading" />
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
  // the text of the save button when "Submit" doesn't say what it does, e.g. "Lend"
  primaryText?: string
  // e.g. while the entry to edit is still loading, so a save can't send the empty form
  isPrimaryDisabled?: boolean
  // Props, not emits: the dialog awaits them and keeps the save button disabled meanwhile, so a double click or a
  // click during a slow upload sends one request. A parent's @save and @edit bind to them.
  onSave?: () => unknown
  onEdit?: () => unknown
}

const props = defineProps<Props>()
defineEmits(['update:modelValue'])
const isDialogOpen = useModelWrapper<boolean>(props)

const $i18n = useI18n()
const primaryBtnText = computed(() => {
  if (props.primaryText) {
    return props.primaryText
  }
  if (props.isEdit) {
    return $i18n.t('form.edit')
  }
  return $i18n.t('form.submit')
})

const isLoading = ref(false)
const save = async () => {
  if (isLoading.value) {
    return
  }
  isLoading.value = true
  try {
    await (props.isEdit ? props.onEdit?.() : props.onSave?.())
  } finally {
    isLoading.value = false
  }
}
</script>
