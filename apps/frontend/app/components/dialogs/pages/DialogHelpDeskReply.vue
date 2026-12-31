<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.helpDeskReplies.dialog.header')"
    :edit-title="$t('pages.helpDeskReplies.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.helpDeskReplies.dialog.title')"
            :counter="HELP_DESK_REPLY_TITLE_MAX_LENGTH"
            :maxlength="HELP_DESK_REPLY_TITLE_MAX_LENGTH"
            :rules="[ruleFilled]"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.text"
            name="text"
            :label="$t('pages.helpDeskReplies.dialog.text')"
            :counter="HELP_DESK_REPLY_TEXT_MAX_LENGTH"
            :maxlength="HELP_DESK_REPLY_TEXT_MAX_LENGTH"
            :rules="[ruleFilled]"
            rows="4"
            auto-grow
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useHelpDeskReplies from '~/composables/admin/useHelpDeskReplies'
import type { Language } from '@repo/shared/src/api/language.schema'
import {
  HELP_DESK_REPLY_TEXT_MAX_LENGTH,
  HELP_DESK_REPLY_TITLE_MAX_LENGTH,
  type HelpDeskReplyEditBody,
  type HelpDeskReplyEntry,
} from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'

const { ruleFilled } = useFormRules()

interface Props {
  modelValue: boolean
  // the saved answer to edit, none to add one
  data?: HelpDeskReplyEntry
  // the language of the list, in which a new saved answer is added
  language: Language
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'save': []
  'edit': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const isEdit = computed(() => Boolean(props.data))

const model = ref<HelpDeskReplyEditBody>({ title: '', text: '' })
const resetForm = () => {
  model.value = { title: '', text: '' }
}
useFillOnOpen(props, (data) => {
  if (data) {
    model.value = { title: data.title, text: data.text }
  } else {
    resetForm()
  }
})

const $replies = useHelpDeskReplies()

// The Promises of the save and the edit keep the button disabled while the request runs, as DialogEditAdd awaits them.
const onSave = async () => {
  const response = await $replies.apiCreate({
    language: props.language,
    ...model.value,
  })
  if (response) {
    $emit('save')
    resetForm()
    isDialogOpen.value = false
  }
}

const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const response = await $replies.apiUpdate(data.id, model.value)
  if (response) {
    $emit('edit')
    resetForm()
    isDialogOpen.value = false
  }
}
</script>
