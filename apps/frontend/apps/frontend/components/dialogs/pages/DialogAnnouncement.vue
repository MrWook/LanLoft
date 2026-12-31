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
        <!-- picking needs the users, without the permission to list them an announcement goes to everyone -->
        <VCol v-if="$users.isAllowedToList.value" cols="12">
          <VAutocomplete
            v-model="userIds"
            name="userIds"
            :items="recipientOptions"
            :label="$t('pages.announcements.dialog.recipients')"
            :hint="$t('pages.announcements.dialog.recipientsHint')"
            :loading="isLoadingUsers"
            persistent-hint
            multiple
            chips
            closable-chips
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
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useUsers from '~/composables/pages/admin/useUsers'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import { type ListUserPayloadSchema } from '@repo/shared/src/api/admin/users/listUser.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)

const message = ref('')
// none means everyone
const userIds = ref<number[]>([])

const $users = useUsers()
const users = ref<ListUserPayloadSchema>([])
const isLoadingUsers = ref(false)
const loadUsers = async () => {
  isLoadingUsers.value = true
  users.value = await $users.apiList()
  isLoadingUsers.value = false
}
// only those who can log in, the others would never see it
const recipientOptions = computed(() => {
  return users.value
    .filter(({ status }) => status === UserStatus.ACTIVE)
    .map(({ id, username }) => ({ title: username, value: id }))
    .sort((first, second) => first.title.localeCompare(second.title))
})
// loaded on every opening, so a user added meanwhile can be picked
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen && $users.isAllowedToList.value) {
      void loadUsers()
    }
  },
  { immediate: true },
)

const $announcements = useAnnouncements()
const onSave = async () => {
  const response = await $announcements.apiCreate({
    message: message.value,
    userIds: userIds.value,
  })
  if (response) {
    $emit('save')
    message.value = ''
    userIds.value = []
    isDialogOpen.value = false
  }
}
</script>
