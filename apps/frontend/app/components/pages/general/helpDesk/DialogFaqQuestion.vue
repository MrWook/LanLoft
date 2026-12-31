<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.helpDesk.faqDialog.header')"
    :btn-primary-text="$t('pages.helpDesk.closeToFaq')"
    :is-loading="isLoading"
    @save="onSave"
  >
    <template #default>
      <!-- The helper who holds the ticket may already be on the way to the seat, as the close dialog says as well -->
      <VAlert
        v-if="claimer !== undefined"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-4"
        data-testid="faq-question-claimer"
      >
        {{ $t('pages.helpDesk.claimedByOther', { name: claimer }) }}
      </VAlert>
      <VTextField
        v-model="question"
        name="question"
        :label="$t('pages.helpDesk.faqDialog.question')"
        :rules="[ruleFilled, ruleQuestionNoHeading]"
        :counter="FAQ_QUESTION_MAX_LENGTH"
        :maxlength="FAQ_QUESTION_MAX_LENGTH"
      />
      <!-- the saved answer is the FAQ's answer and the ticket's, as the field's text goes to both -->
      <HelpDeskReplyPicker :is-open="isDialogOpen" @pick="answer = $event" />
      <VTextarea
        v-model="answer"
        name="answer"
        :label="$t('pages.helpDesk.faqDialog.answer')"
        :rules="[ruleFilled, ruleAnswerNotSplitting]"
        :counter="ANSWER_MAX_LENGTH"
        :maxlength="ANSWER_MAX_LENGTH"
        rows="4"
        auto-grow
      />
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import HelpDeskReplyPicker from '~/components/pages/general/helpDesk/HelpDeskReplyPicker.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { HELP_DESK_REPLY_TEXT_MAX_LENGTH } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import {
  FAQ_ANSWER_MAX_LENGTH,
  FAQ_QUESTION_MAX_LENGTH,
  splitsFaq,
} from '@repo/shared/src/api/markup/addFaqQuestion.schema'

// The answer also goes to the close of the ticket, which takes fewer characters than the FAQ, so the field stops there:
// an answer the close would refuse can't be sent after the question was added.
const ANSWER_MAX_LENGTH = Math.min(
  FAQ_ANSWER_MAX_LENGTH,
  HELP_DESK_REPLY_TEXT_MAX_LENGTH,
)

// The duty closes a ticket and turns it into a question of the FAQ with the answer they give
interface Props {
  modelValue: boolean
  ticketText: string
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
  'save': [body: { question: string; answer: string }]
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const { ruleFilled } = useFormRules()

// A question is one line, so the line breaks and the runs of spaces of the ticket's text become one space.
// The text is cut by characters, not by UTF-16 units, so an emoji is not cut in two.
const createQuestion = () =>
  Array.from(props.ticketText.replace(/\s+/g, ' ').trim())
    .slice(0, FAQ_QUESTION_MAX_LENGTH)
    .join('')
    .trim()
const question = ref(createQuestion())
const answer = ref('')

// The form starts from the ticket whenever the dialog opens, not from what was left in it by the last one.
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    question.value = createQuestion()
    answer.value = ''
  }
})

// The backend refuses a question that starts with a heading mark, since it becomes a heading itself.
const ruleQuestionNoHeading = (value: string) =>
  value.trimStart().startsWith('#')
    ? $i18n.t('pages.helpDesk.faqDialog.questionHeading')
    : true
const ruleAnswerNotSplitting = (value: string) =>
  splitsFaq(value) ? $i18n.t('pages.helpDesk.faqDialog.answerSplits') : true

const onSave = () => {
  $emit('save', { question: question.value, answer: answer.value })
}
</script>
