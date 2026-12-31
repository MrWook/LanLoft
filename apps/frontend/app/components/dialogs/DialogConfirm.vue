<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="title ?? $t('dialog.confirm.header')"
    :btn-primary-text="confirmText ?? $t('form.delete')"
    :btn-primary-color="confirmColor"
    :max-width="560"
    @save="onSave"
  >
    <template #default>
      <p data-testid="dialog-confirm-text">{{ shownText }}</p>
      <!-- what the confirmation concerns, e.g. the people who lose their seat -->
      <slot />
      <p
        v-if="!text"
        class="text-medium-emphasis mt-2"
        data-testid="dialog-confirm-irreversible"
      >
        {{ $t('dialog.confirm.irreversible') }}
      </p>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'

// Asks before deleting unless other texts are given
interface Props {
  data: unknown
  modelValue: boolean
  // names the entry that is deleted, e.g. the name of the game
  itemName?: string
  title?: string
  text?: string
  confirmText?: string
  confirmColor?: string
}

const props = withDefaults(defineProps<Props>(), {
  itemName: undefined,
  title: undefined,
  text: undefined,
  confirmText: undefined,
  confirmColor: 'error',
})
const $emit = defineEmits(['update:modelValue', 'confirm'])
const isDialogOpen = useModelWrapper<boolean>(props)

// long names such as the text of a rule are cut, the name only has to make the entry recognisable
const maxNameLength = 80

const $i18n = useI18n()
const shownText = computed(() => {
  if (props.text) {
    return props.text
  }
  if (!props.itemName) {
    return $i18n.t('dialog.confirm.text')
  }
  const name =
    props.itemName.length > maxNameLength
      ? `${props.itemName.slice(0, maxNameLength - 1).trimEnd()}…`
      : props.itemName
  return $i18n.t('dialog.confirm.textNamed', { name })
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const onSave = async () => {
  $emit('confirm', props.data)
  dialogClose()
}
</script>
