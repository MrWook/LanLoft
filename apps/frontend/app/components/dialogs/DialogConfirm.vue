<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="title ?? $t('dialog.confirm.header')"
    :btn-primary-text="confirmText ?? $t('form.delete')"
    :btn-primary-color="confirmColor"
    :btn-secondary-text="cancelText"
    :max-width="560"
    @save="onSave"
  >
    <template #default>
      <p data-testid="dialog-confirm-text">{{ shownText }}</p>
      <!-- what the confirmation concerns, e.g. the people who lose their seat -->
      <slot />
      <p
        v-if="irreversible ?? !text"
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
import shortName from '~/utils/shortName'

// Asks before deleting unless other texts are given
interface Props {
  data: unknown
  modelValue: boolean
  // names the entry that is deleted, e.g. the name of the game
  itemName?: string
  title?: string
  text?: string
  confirmText?: string
  // Names the way out when "Cancel" would read like the action itself, e.g. when an order is canceled
  cancelText?: string
  confirmColor?: string
  // A text of its own replaces the default question and with it the note that the step cannot be undone, which a
  // delete with a text of its own sets again
  irreversible?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  itemName: undefined,
  title: undefined,
  text: undefined,
  confirmText: undefined,
  cancelText: undefined,
  confirmColor: 'error',
  irreversible: undefined,
})
const $emit = defineEmits(['update:modelValue', 'confirm'])
const isDialogOpen = useModelWrapper<boolean>(props)

const $i18n = useI18n()
const shownText = computed(() => {
  if (props.text) {
    return props.text
  }
  if (!props.itemName) {
    return $i18n.t('dialog.confirm.text')
  }
  return $i18n.t('dialog.confirm.textNamed', {
    name: shortName(props.itemName),
  })
})

const dialogClose = () => {
  isDialogOpen.value = false
}

// The dialog stays clickable while it fades out, so a double click would confirm twice, e.g. send a second delete
// that fails. Each opening allows one confirm.
const isConfirmed = ref(false)
watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      isConfirmed.value = false
    }
  },
)

const onSave = () => {
  if (isConfirmed.value) {
    return
  }
  isConfirmed.value = true
  $emit('confirm', props.data)
  dialogClose()
}
</script>
