<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.tournaments.teams.dialog.addMemberHeader')"
    :btn-primary-text="$t('add')"
    @save="onSave"
  >
    <template #default>
      <VSwitch
        v-model="model.isGuest"
        :label="$t('pages.tournaments.teams.dialog.isGuest')"
        color="primary"
        density="compact"
        hide-details
        class="mb-2"
      />
      <!-- a user is found by the username, the backend answers with an error when it does not know it -->
      <VTextField
        v-model="model.text"
        name="member"
        :label="
          $t(
            model.isGuest
              ? 'pages.tournaments.teams.dialog.guestName'
              : 'pages.tournaments.teams.dialog.username',
          )
        "
        :maxlength="
          model.isGuest ? TOURNAMENT_GUEST_NAME_MAX_LENGTH : undefined
        "
        :rules="[ruleRequireText]"
      />
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { TOURNAMENT_GUEST_NAME_MAX_LENGTH } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// An admin adds a user or a guest to a team
interface Props {
  modelValue: boolean
  tournamentId: number
  teamId: number
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $tournaments = useTournaments()

const createEmptyForm = () => ({ isGuest: false, text: '' })
const model = ref(createEmptyForm())
watch(isDialogOpen, (isOpen) => {
  // whatever was left in the form when the dialog closed is not who the next one adds
  if (isOpen) {
    model.value = createEmptyForm()
  }
})

const ruleRequireText = (value: string) => {
  return value.trim() === ''
    ? $i18n.t('pages.tournaments.dialog.validation.required')
    : true
}

const onSave = async () => {
  const text = model.value.text.trim()
  const success = await $tournaments.apiAdminAddMember(
    props.tournamentId,
    props.teamId,
    model.value.isGuest ? { guestName: text } : { username: text },
  )
  if (success) {
    $emit('save')
    model.value = createEmptyForm()
    isDialogOpen.value = false
  }
}
</script>
