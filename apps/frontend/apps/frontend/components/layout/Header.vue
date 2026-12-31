<template>
  <VAppBar data-testid="layout-header">
    <VAppBarNavIcon
      :aria-label="$t('toggleMenu')"
      data-testid="drawer-icon"
      @click.stop="drawerClick"
    />
    <NuxtLink to="/" exact class="router-link">
      <VToolbarTitle>
        {{ title }}
      </VToolbarTitle>
    </NuxtLink>
    <VSpacer />
    <AnnouncementSoundButton />
    <DialogFeedback />
    <!-- login and logout in the same place, at the end -->
    <DialogLogin />
    <VBtn
      v-if="showProfileButton"
      icon
      nuxt
      to="/profile"
      :aria-label="$t('login.profile')"
      data-testid="profile-button"
    >
      <VIcon :icon="mdiAccount" />
      <VTooltip activator="parent" location="bottom">
        {{ $t('login.profile') }}
      </VTooltip>
    </VBtn>
    <!-- a rare action, so it stays a quiet icon instead of competing with the feedback button -->
    <VBtn
      v-if="showLogoutButton"
      icon
      :aria-label="$t('login.logout')"
      @click="logout"
    >
      <VIcon :icon="mdiLogout" />
      <VTooltip activator="parent" location="bottom">
        {{ $t('login.logout') }}
      </VTooltip>
    </VBtn>
  </VAppBar>
</template>

<script lang="ts" setup>
import { mdiAccount, mdiLogout } from '@mdi/js'
import AnnouncementSoundButton from '~/components/layout/AnnouncementSoundButton.vue'
import DialogFeedback from '~/components/dialogs/DialogFeedback.vue'
import DialogLogin from '~/components/dialogs/DialogLogin.vue'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

interface Props {
  title: string
  showLogoutButton: boolean
}

defineProps<Props>()

const { user } = useUser()
const { checkPermissionByRouteName } = usePermissions()
// a flagged user may change the password whatever the group holds, the backend lets them through
const showProfileButton = computed(() => {
  return (
    user.value.isLoggedIn &&
    (user.value.mustChangePassword ||
      checkPermissionByRouteName('profileUpdate'))
  )
})

const $emit = defineEmits(['drawer', 'logout'])
const drawerClick = () => {
  $emit('drawer')
}

const logout = () => {
  $emit('logout')
}
</script>

<style scoped>
.router-link {
  text-decoration: none;
  color: inherit;
}
</style>
