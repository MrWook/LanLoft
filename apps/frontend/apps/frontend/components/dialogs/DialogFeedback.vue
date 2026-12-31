<template>
  <DialogWrapper
    v-model="dialog"
    :title="$t('feedback.title')"
    :btn-primary-text="$t('form.submit')"
    @save="save"
  >
    <template #activator="props">
      <VBtn color="green" v-bind="props">
        <span class="mr-3">
          {{ $t('feedback.feedback') }}
        </span>
        <VIcon>mdi-comment</VIcon>
      </VBtn>
    </template>
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.username"
            name="username"
            :label="$t('feedback.username')"
          />
        </VCol>
        <VCol cols="12">
          <FormTextArea
            v-model="model.feedback"
            name="feedback"
            :label="$t('feedback.feedback')"
            :rules="[ruleRequire]"
          />
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import { ruleRequire } from '~/utils/formRules'
import FormTextArea from '~/components/form/FormTextArea.vue'
import useApiCall from '~/composables/utils/useApiCall'

const dialog = ref(false)
const dialogClose = () => {
  dialog.value = false
}

const model = ref({
  username: '',
  feedback: '',
})

const resetForm = () => {
  model.value = {
    username: '',
    feedback: '',
  }
}

const apiConfig = {
  route: '/admin/feedback',
  method: 'post' as const,
}
const save = async () => {
  const result = await useApiCall(apiConfig.route, {
    method: apiConfig.method,
    body: model.value,
  })

  if (result) {
    resetForm()
    dialogClose()
  }
}
</script>
