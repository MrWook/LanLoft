<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="title"
    :btn-primary-text="primaryText"
    :is-loading="isSaving"
    @save="onSave"
  >
    <template #default>
      <p
        v-if="isSolo"
        class="text-body-2 text-medium-emphasis mb-4"
        data-testid="team-dialog-solo-hint"
      >
        {{ $t('pages.tournaments.teams.dialog.soloHint') }}
      </p>
      <!-- the name of a single player who signs up is the team's, an admin names the team of a single player -->
      <VTextField
        v-if="!isSolo"
        v-model="model.name"
        name="name"
        :label="$t('pages.tournaments.teams.dialog.name')"
        :counter="TOURNAMENT_TEAM_NAME_MAX_LENGTH"
        :maxlength="TOURNAMENT_TEAM_NAME_MAX_LENGTH"
        :rules="[ruleRequireText]"
        data-testid="team-dialog-name"
      />

      <fieldset v-if="isAdminAdd" class="team-dialog__members">
        <legend class="text-subtitle-1 mb-2">
          {{ $t('pages.tournaments.teams.dialog.members') }}
        </legend>
        <div
          v-for="member in model.members"
          :key="member.key"
          class="team-dialog__member"
          data-testid="team-member-field"
        >
          <VSwitch
            v-model="member.isGuest"
            :label="$t('pages.tournaments.teams.dialog.isGuest')"
            color="primary"
            hide-details
          />
          <VTextField
            v-model="member.text"
            :name="`member${member.key}`"
            :label="
              $t(
                member.isGuest
                  ? 'pages.tournaments.teams.dialog.guestName'
                  : 'pages.tournaments.teams.dialog.username',
              )
            "
            :maxlength="
              member.isGuest ? TOURNAMENT_GUEST_NAME_MAX_LENGTH : undefined
            "
            :rules="[ruleRequireText]"
          >
            <template #append>
              <VBtn
                :icon="mdiClose"
                :aria-label="$t('pages.tournaments.admin.removeMember')"
                :disabled="model.members.length <= 1"
                density="compact"
                variant="plain"
                @click="removeMember(member.key)"
              />
            </template>
          </VTextField>
        </div>
        <VBtn
          :prepend-icon="mdiPlus"
          :disabled="model.members.length >= teamSize"
          variant="text"
          @click="addMember"
        >
          {{ $t('pages.tournaments.admin.addMember') }}
        </VBtn>
      </fieldset>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiClose, mdiPlus } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TOURNAMENT_GUEST_NAME_MAX_LENGTH,
  TOURNAMENT_TEAM_NAME_MAX_LENGTH,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// One dialog for the three things that ask for the name of a team: an attendee signing up, an admin adding a team of
// users and guests, and the captain or an admin renaming a team
interface Props {
  modelValue: boolean
  tournamentId: number
  teamSize: number
  asAdmin: boolean
  // the team to rename
  team?: TournamentDetailsTeam
}

interface MemberField {
  // keeps the fields in place while rows are removed
  key: number
  isGuest: boolean
  text: string
}

const props = withDefaults(defineProps<Props>(), { team: undefined })
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $tournaments = useTournaments()

const isRename = computed(() => Boolean(props.team))
const isAdminAdd = computed(() => props.asAdmin && !isRename.value)
// the name of a player who signs up alone is their own
const isSolo = computed(
  () => !props.asAdmin && !isRename.value && props.teamSize === 1,
)

const title = computed(() => {
  if (isRename.value) {
    return $i18n.t('pages.tournaments.teams.dialog.renameHeader')
  }
  return $i18n.t(
    isAdminAdd.value
      ? 'pages.tournaments.teams.dialog.addHeader'
      : 'pages.tournaments.teams.dialog.createHeader',
  )
})
const primaryText = computed(() => {
  if (isRename.value) {
    return $i18n.t('form.edit')
  }
  return $i18n.t(isAdminAdd.value ? 'add' : 'pages.tournaments.teams.signUp')
})

let nextKey = 0
const createMemberField = (): MemberField => {
  nextKey += 1
  return { key: nextKey, isGuest: false, text: '' }
}

const model = ref({
  name: '',
  members: [createMemberField()],
})

const resetForm = () => {
  model.value = {
    name: props.team?.name ?? '',
    members: [createMemberField()],
  }
}
resetForm()
watch(isDialogOpen, (isOpen) => {
  // whatever was left in the form when the dialog closed is not what the next one asks for
  if (isOpen) {
    resetForm()
  }
})
watch(
  () => props.team,
  () => {
    // the team of a page that keeps up to date is a new object with every refresh, which must not take the text from
    // under the fingers of whoever types: the dialog fills the form again when it opens
    if (!isDialogOpen.value) {
      resetForm()
    }
  },
)

const addMember = () => {
  model.value.members.push(createMemberField())
}
const removeMember = (key: number) => {
  model.value.members = model.value.members.filter(
    (member) => member.key !== key,
  )
}

const ruleRequireText = (value: string) => {
  return value.trim() === '' ? $i18n.t('form.validation.required') : true
}

const dialogClose = () => {
  isDialogOpen.value = false
}

const finish = (success: unknown) => {
  if (!success) {
    return
  }
  $emit('save')
  resetForm()
  dialogClose()
}

const rename = async (name: string) => {
  const { team } = props
  if (!team) {
    return
  }
  // nothing to ask the backend for
  if (name === team.name) {
    dialogClose()
    return
  }
  finish(
    props.asAdmin
      ? await $tournaments.apiAdminEditTeam(props.tournamentId, team.id, {
          name,
        })
      : await $tournaments.apiRenameTeam(props.tournamentId, team.id, name),
  )
}

const addTeam = async (name: string) => {
  const members = model.value.members.map((member) => {
    const text = member.text.trim()
    return member.isGuest ? { guestName: text } : { username: text }
  })
  finish(
    await $tournaments.apiAdminAddTeam(props.tournamentId, { name, members }),
  )
}

const signUp = async (name: string) => {
  finish(
    isSolo.value
      ? await $tournaments.apiSignUp(props.tournamentId)
      : await $tournaments.apiSignUp(props.tournamentId, name),
  )
}

// a second click while the call runs would add the team twice
const isSaving = ref(false)
const onSave = async () => {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  const name = model.value.name.trim()
  try {
    if (isRename.value) {
      await rename(name)
    } else if (isAdminAdd.value) {
      await addTeam(name)
    } else {
      await signUp(name)
    }
  } finally {
    isSaving.value = false
  }
}
</script>

<style lang="scss" scoped>
.team-dialog__members {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}

.team-dialog__member {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 16px;

  .v-input:last-child {
    flex: 1 1 220px;
  }
}
</style>
