<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.helpDesk.closeDialog.header')"
    :btn-primary-text="$t('pages.helpDesk.close')"
    :is-loading="isLoading"
    :persistent="isLoading"
    @save="onSave"
  >
    <template #default>
      <!-- The helper who holds the ticket may already be on the way to the seat, as the other close dialogs say as well -->
      <VAlert
        v-if="claimer !== undefined"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-4"
        data-testid="help-desk-close-claimer"
      >
        {{ $t('pages.helpDesk.claimedByOther', { name: claimer }) }}
      </VAlert>
      <p class="mb-4">{{ $t('pages.helpDesk.closeDialog.text') }}</p>
      <HelpDeskReplyPicker :is-open="isDialogOpen" @pick="answer = $event" />
      <VTextarea
        v-model="answer"
        name="answer"
        :label="$t('pages.helpDesk.closeDialog.answer')"
        :hint="$t('pages.helpDesk.closeDialog.answerHint')"
        :counter="HELP_DESK_REPLY_TEXT_MAX_LENGTH"
        :maxlength="HELP_DESK_REPLY_TEXT_MAX_LENGTH"
        persistent-hint
        rows="3"
        auto-grow
      />
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import HelpDeskReplyPicker from '~/components/pages/general/helpDesk/HelpDeskReplyPicker.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { HELP_DESK_REPLY_TEXT_MAX_LENGTH } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'

// The orga on duty closes a ticket and may answer the asker, with a saved answer or a text of their own.
interface Props {
  modelValue: boolean
  isLoading?: boolean
  // the name of another helper who holds the ticket
  claimer?: string
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  claimer: undefined,
})
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  // an empty field is no answer
  'save': [answer: string | undefined]
}>()
const isDialogOpen = useModelWrapper<boolean>(props)

const answer = ref('')

// The field starts empty whenever the dialog opens, not with what the last ticket was answered.
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    answer.value = ''
  }
})

const onSave = () => {
  const trimmed = answer.value.trim()
  $emit('save', trimmed === '' ? undefined : trimmed)
}
</script>
