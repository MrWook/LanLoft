<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.announcements.dialog.header')"
    @save="onSave"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <!-- a browser counts UTF-16 units, so an emoji takes two, the server has the last word -->
          <VTextarea
            v-model="message"
            name="message"
            :label="$t('pages.announcements.dialog.message')"
            :counter="ANNOUNCEMENT_MAX_LENGTH"
            :maxlength="ANNOUNCEMENT_MAX_LENGTH"
            :rules="[ruleRequire]"
            auto-grow
            rows="2"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import { ruleRequire } from '~/utils/formRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)

const message = ref('')

const $announcements = useAnnouncements()
const onSave = async () => {
  const response = await $announcements.apiCreate({ message: message.value })
  if (response) {
    $emit('save')
    message.value = ''
    isDialogOpen.value = false
  }
}
</script>
