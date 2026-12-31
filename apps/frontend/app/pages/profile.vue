<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="profile" />
    </VCol>
    <!-- the server refuses everything but the password change while the password has to be changed, so the tabs and the
         cards that would offer more stay away until then. The arrows reach the tabs a phone cuts off. -->
    <VCol v-if="!user.mustChangePassword" cols="12">
      <VTabs
        :model-value="activeTab"
        mandatory="force"
        show-arrows
        data-testid="profile-tabs"
        @update:model-value="selectTab"
      >
        <VTab
          v-for="tab in tabs"
          :key="tab"
          :value="tab"
          :data-testid="`profile-tab-${tab}`"
        >
          {{ $t(`pages.profile.tabs.${tab}`) }}
        </VTab>
      </VTabs>
    </VCol>
    <!-- The tabs stay rendered, so what was typed into a form survives a look at another tab. -->
    <VCol
      v-if="!user.mustChangePassword"
      v-show="activeTab === 'profile'"
      cols="12"
    >
      <ProfileCard />
    </VCol>
    <VCol v-show="isShown('account')" cols="12">
      <!-- remounted after a change, as emptying the fields would show them as invalid -->
      <LayoutWidgetForm
        :key="formKey"
        :title="$t('pages.profile.passwordTitle')"
        :btn-primary-text="$t('pages.profile.passwordTitle')"
        :btn-secondary-show="false"
        :enable-content-actions="true"
        :is-loading="isLoading"
        data-testid="profile-password"
        @primary="save"
      >
        <VRow>
          <VCol cols="12">
            <p data-testid="profile-username">
              {{ $t('pages.profile.username', { username: user.username }) }}
            </p>
          </VCol>
          <VCol v-if="user.mustChangePassword" cols="12">
            <VAlert type="warning" data-testid="profile-must-change-password">
              {{ $t('pages.profile.mustChangePassword') }}
            </VAlert>
          </VCol>
          <!-- a username field, hidden, lets password managers store the new password for the right account -->
          <input
            type="text"
            name="username"
            autocomplete="username"
            :value="user.username"
            hidden
            readonly
          />
          <VCol cols="12">
            <VTextField
              v-model="model.currentPassword"
              name="currentPassword"
              type="password"
              autocomplete="current-password"
              :label="$t('pages.profile.currentPassword')"
              :rules="[ruleRequire]"
              :maxlength="PASSWORD_MAX_LENGTH"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              v-model="model.newPassword"
              name="newPassword"
              type="password"
              autocomplete="new-password"
              :label="$t('pages.profile.newPassword')"
              :hint="
                $t('pages.profile.newPasswordHint', {
                  min: PASSWORD_MIN_LENGTH,
                })
              "
              persistent-hint
              :rules="[ruleRequire, ruleMinLength(PASSWORD_MIN_LENGTH)]"
              :maxlength="PASSWORD_MAX_LENGTH"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              ref="confirmField"
              v-model="model.confirmPassword"
              name="confirmPassword"
              type="password"
              autocomplete="new-password"
              :label="$t('pages.profile.confirmPassword')"
              :rules="[ruleRequire, ruleMatchesNewPassword]"
              :maxlength="PASSWORD_MAX_LENGTH"
            />
          </VCol>
        </VRow>
      </LayoutWidgetForm>
    </VCol>
    <template v-if="!user.mustChangePassword">
      <VCol v-show="activeTab === 'account'" cols="12">
        <AccountCard />
      </VCol>
      <VCol
        v-if="checkPermissionByRouteName('doNotDisturb')"
        v-show="activeTab === 'notifications'"
        cols="12"
      >
        <LayoutWidget
          :title="$t('pages.doNotDisturb.label')"
          :enable-header="true"
          :enable-content="true"
        >
          <template #widget-content>
            <p class="mb-3">{{ $t('pages.doNotDisturb.hint') }}</p>
            <DoNotDisturbMenu />
          </template>
        </LayoutWidget>
      </VCol>
      <VCol v-show="activeTab === 'notifications'" cols="12">
        <NotificationCard />
      </VCol>
      <VCol v-show="activeTab === 'notifications'" cols="12">
        <GameFollowsCard />
      </VCol>
      <VCol v-show="activeTab === 'home'" cols="12">
        <HomeLayoutCard />
      </VCol>
      <VCol v-show="activeTab === 'chat'" cols="12">
        <ChatBlocksCard />
      </VCol>
    </template>
  </VRow>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import DoNotDisturbMenu from '~/components/layout/DoNotDisturbMenu.vue'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import useFormRules from '~/composables/utils/useFormRules'
import ProfileCard from '~/components/pages/profile/ProfileCard.vue'
import ChatBlocksCard from '~/components/pages/profile/ChatBlocksCard.vue'
import GameFollowsCard from '~/components/pages/profile/GameFollowsCard.vue'
import AccountCard from '~/components/pages/profile/AccountCard.vue'
import HomeLayoutCard from '~/components/pages/profile/HomeLayoutCard.vue'
import NotificationCard from '~/components/pages/profile/NotificationCard.vue'
import useUser from '~/composables/useUser'
import usePermissions from '~/composables/usePermissions'
import useQueryTab from '~/composables/utils/useQueryTab'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '@repo/shared/src/api/admin/users/createUser.schema'

const { ruleMinLength, ruleRequire } = useFormRules()

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('pages.profile.header')),
})

const { user, changePassword } = useUser()
const { checkPermissionByRouteName } = usePermissions()

// The topics of the profile, one tab each. The account tab holds the password, so it is there for everyone.
const tabNames = [
  'profile',
  'account',
  'notifications',
  'home',
  'chat',
] as const
type TabName = (typeof tabNames)[number]

const isAllowed = (tab: TabName) => {
  switch (tab) {
    case 'profile':
    case 'account':
    case 'notifications':
    case 'home':
      return true
    case 'chat':
      return checkPermissionByRouteName('chatBlocks')
    default: {
      const unknownTab: never = tab
      throw new Error(`Unhandled tab ${JSON.stringify(unknownTab)}`)
    }
  }
}
const { tabs, activeTab, selectTab } = useQueryTab(tabNames, isAllowed)

// The password form is the only card while the password has to be changed, whatever tab the address names.
const isShown = (tab: TabName) =>
  user.value.mustChangePassword || activeTab.value === tab

const emptyModel = () => ({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})
const model = ref(emptyModel())
const formKey = ref(0)

// a typo in a password nobody can read would lock the user out
const ruleMatchesNewPassword = (value: string) => {
  return value === model.value.newPassword
    ? true
    : $i18n.t('pages.profile.passwordMismatch')
}

// A field is validated when its own text changes, so a mismatch shown under the repetition would stay after the new
// password is corrected to match it.
const confirmField = useTemplateRef<{ validate: () => Promise<string[]> }>(
  'confirmField',
)
watch(
  () => model.value.newPassword,
  () => {
    if (model.value.confirmPassword) {
      void confirmField.value?.validate()
    }
  },
)

const isLoading = ref(false)
const save = async () => {
  isLoading.value = true
  const success = await changePassword({
    currentPassword: model.value.currentPassword,
    newPassword: model.value.newPassword,
  })
  isLoading.value = false
  if (success) {
    model.value = emptyModel()
    formKey.value++
  }
}
</script>
