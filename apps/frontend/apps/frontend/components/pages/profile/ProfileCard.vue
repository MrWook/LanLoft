<template>
  <LayoutWidgetForm
    v-if="profile"
    :key="formKey"
    :title="$t('pages.profile.fields.title')"
    :btn-secondary-show="false"
    :btn-primary-show="isAllowedToEdit"
    :enable-content-actions="true"
    :is-loading="isLoading"
    data-testid="profile-card"
    @primary="submit"
  >
    <VRow>
      <VCol cols="12" md="8">
        <VTextField
          v-model="model.nickname"
          name="nickname"
          :label="$t('pages.profile.fields.nickname')"
          :hint="$t('pages.profile.fields.nicknameHint')"
          :maxlength="PROFILE_FIELD_MAX_LENGTHS.nickname"
          :counter="PROFILE_FIELD_MAX_LENGTHS.nickname"
          :readonly="!isAllowedToEdit"
          :error-messages="nicknameErrors"
          @update:model-value="nicknameTaken = false"
        />
      </VCol>
      <VCol cols="12" md="4">
        <VTextField
          v-model="model.clanTag"
          name="clanTag"
          :label="$t('pages.profile.fields.clanTag')"
          :maxlength="PROFILE_FIELD_MAX_LENGTHS.clanTag"
          :counter="PROFILE_FIELD_MAX_LENGTHS.clanTag"
          :readonly="!isAllowedToEdit"
        />
      </VCol>
      <VCol v-for="field in handleFields" :key="field" cols="12" md="6">
        <VTextField
          v-model="model[field]"
          :name="field"
          :label="$t(`pages.profile.fields.${field}`)"
          :maxlength="PROFILE_FIELD_MAX_LENGTHS[field]"
          :counter="PROFILE_FIELD_MAX_LENGTHS[field]"
          :readonly="!isAllowedToEdit"
        />
      </VCol>
    </VRow>
  </LayoutWidgetForm>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import useProfile from '~/composables/pages/general/useProfile'
import useUser from '~/composables/useUser'
import {
  PROFILE_FIELD_MAX_LENGTHS,
  type ProfileFields,
} from '@repo/shared/src/api/profile/profile.schema'

const handleFields = ['steam', 'discord', 'battleNet', 'epic'] as const

const $i18n = useI18n()
const { user } = useUser()
const { profile, nicknameTaken, isAllowedToEdit, load, save } = useProfile()

const model = ref<ProfileFields>({
  nickname: null,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
})
// remounts the form after a save, so that it shows what the server stored
const formKey = ref(0)

const fillModel = () => {
  if (!profile.value) {
    return
  }
  const { nickname, clanTag, steam, discord, battleNet, epic } = profile.value
  model.value = { nickname, clanTag, steam, discord, battleNet, epic }
}
watch(profile, fillModel, { immediate: true })
onMounted(load)
// the load is skipped while the password has to change, so it follows once the change is done
watch(
  () => user.value.mustChangePassword,
  (mustChangePassword) => {
    if (!mustChangePassword) {
      void load()
    }
  },
)

const nicknameErrors = computed(() => {
  return nicknameTaken.value ? [$i18n.t('fetch.errors.nicknameTaken')] : []
})

const isLoading = ref(false)
const submit = async () => {
  isLoading.value = true
  try {
    const isSaved = await save({ ...model.value })
    if (isSaved) {
      formKey.value++
    }
  } finally {
    isLoading.value = false
  }
}
</script>
