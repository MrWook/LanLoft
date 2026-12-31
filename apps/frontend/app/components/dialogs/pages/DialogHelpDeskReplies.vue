<template>
  <!-- The editor saves each change on its own, so the dialog has nothing to confirm and only closes. -->
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.helpDesk.savedAnswers.header')"
    :btn-primary-show="false"
    :btn-secondary-text="$t('form.close')"
    :max-width="800"
  >
    <HelpDeskRepliesEditor />
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import HelpDeskRepliesEditor from '~/components/pages/general/helpDesk/HelpDeskRepliesEditor.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'

// The orga keeps the saved answers of the help desk where they close the requests.
interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
defineEmits<{ 'update:modelValue': [isOpen: boolean] }>()
const isDialogOpen = useModelWrapper<boolean>(props)
</script>
