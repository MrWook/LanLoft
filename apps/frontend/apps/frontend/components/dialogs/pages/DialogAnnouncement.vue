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
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="tournamentIds"
            name="tournamentIds"
            :items="toOptions(targetOptions.tournaments)"
            :label="$t('pages.announcements.dialog.tournaments')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="permissionGroupIds"
            name="permissionGroupIds"
            :items="toOptions(targetOptions.permissionGroups)"
            :label="$t('pages.announcements.dialog.permissionGroups')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="seatingPlanIds"
            name="seatingPlanIds"
            :items="toOptions(targetOptions.seatingPlans)"
            :label="$t('pages.announcements.dialog.seatingPlans')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            ref="sendAtField"
            v-model="sendAt"
            name="sendAt"
            type="datetime-local"
            :label="$t('pages.announcements.dialog.sendAt')"
            :hint="$t('pages.announcements.dialog.sendAtHint', { timeZone })"
            :rules="[ruleCompleteDateTime]"
            persistent-hint
            clearable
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
import {
  type AnnouncementTarget,
  AnnouncementTargetKind,
} from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { type AnnouncementTargetOptionsPayloadSchema } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import useTimeZone from '~/composables/useTimeZone'
import { TZDate } from '@date-fns/tz'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const $i18n = useI18n()
const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)

const message = ref('')
// none of the pickers filled means everyone
const userIds = ref<number[]>([])
const tournamentIds = ref<number[]>([])
const permissionGroupIds = ref<number[]>([])
const seatingPlanIds = ref<number[]>([])
// the local time of the field, e.g. "2026-12-01T20:30", empty means now
const sendAt = ref('')
const sendAtField = ref<{ $el: HTMLElement } | null>(null)

const { timeZone } = useTimeZone()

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
const targetOptions = ref<AnnouncementTargetOptionsPayloadSchema>({
  tournaments: [],
  permissionGroups: [],
  seatingPlans: [],
})
const toOptions = (entries: { id: number; name: string }[]) => {
  return entries.map(({ id, name }) => ({ title: name, value: id }))
}
const loadTargets = async () => {
  const response = await $announcements.apiTargets()
  // a failed load keeps what was there, the announcement can still go to the users or everyone
  if (response) {
    targetOptions.value = response
  }
}
// loaded on every opening, so a plan or a tournament added meanwhile can be picked
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen) {
      void loadTargets()
    }
  },
  { immediate: true },
)

// A datetime-local with only the date or only the time filled has an empty value, and the announcement would go out
// at once, so the browser's own verdict on the half-filled input is read from the input.
const ruleCompleteDateTime = () => {
  const input = sendAtField.value?.$el.querySelector('input')
  if (input?.validity.badInput) {
    return $i18n.t('pages.announcements.dialog.sendAtIncomplete')
  }
  return true
}

// The field holds a wall clock time without a zone, which is the one of the party, not of the device.
const toSendAt = () => {
  if (!sendAt.value) {
    return undefined
  }
  // The numbers are given to TZDate one by one, as it reads a string without an offset in the zone of the device.
  const [year, month, day, hour, minute] = sendAt.value
    .split(/[-T:]/)
    .map(Number)
  // a plain Date, since the ISO string of a TZDate carries the offset of the party instead of Z
  const date = new Date(
    new TZDate(year, month - 1, day, hour, minute, timeZone.value),
  )
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

const toTargets = () => {
  const ofKind = (kind: AnnouncementTargetKind, ids: number[]) => {
    return ids.map((id): AnnouncementTarget => ({ kind, id }))
  }
  return [
    ...ofKind(AnnouncementTargetKind.TOURNAMENT, tournamentIds.value),
    ...ofKind(
      AnnouncementTargetKind.PERMISSION_GROUP,
      permissionGroupIds.value,
    ),
    ...ofKind(AnnouncementTargetKind.SEATING_PLAN, seatingPlanIds.value),
  ]
}

const onSave = async () => {
  const targets = toTargets()
  const sendAtIso = toSendAt()
  // The picked users go as `userIds`, which the route counts as targets of the kind user without the limit on `targets`.
  const response = await $announcements.apiCreate({
    message: message.value,
    ...(userIds.value.length ? { userIds: userIds.value } : {}),
    ...(targets.length ? { targets } : {}),
    ...(sendAtIso ? { sendAt: sendAtIso } : {}),
  })
  // an immediate one whose targets resolved to nobody answers without ids and counts as sent
  if (response) {
    $emit('save')
    message.value = ''
    userIds.value = []
    tournamentIds.value = []
    permissionGroupIds.value = []
    seatingPlanIds.value = []
    sendAt.value = ''
    isDialogOpen.value = false
  }
}
</script>
