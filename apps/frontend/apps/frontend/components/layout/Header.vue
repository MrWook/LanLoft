<template>
  <VAppBar data-testid="layout-header">
    <VAppBarNavIcon
      :aria-label="$t('toggleMenu')"
      data-testid="drawer-icon"
      @click.stop="drawerClick"
    />
    <NuxtLink to="/" exact class="router-link">
      <VToolbarTitle class="header-title">
        {{ title }}
      </VToolbarTitle>
    </NuxtLink>
    <VSpacer />
    <!-- a field, on a phone an icon that expands -->
    <LayoutHeaderSearch />
    <!-- the hall's clock, in the party's time zone; in the browser only, since the server's minute may differ. Not on a
         phone: its buttons fill the bar there, and the phone's own status bar shows the time. -->
    <ClientOnly>
      <time
        :datetime="now.toISOString()"
        class="header-clock arena-numerals d-none d-sm-block"
        data-testid="header-clock"
      >
        {{ format(now, 'HH:mm', { in: inTimeZone }) }}
      </time>
    </ClientOnly>
    <!-- the viewer's balance, in the browser only since it loads after login; not on a phone, where the bar is full -->
    <ClientOnly>
      <LayoutHeaderBalance class="d-none d-sm-flex" />
    </ClientOnly>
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
import { format } from 'date-fns'
import AnnouncementSoundButton from '~/components/layout/AnnouncementSoundButton.vue'
import DialogFeedback from '~/components/dialogs/DialogFeedback.vue'
import DialogLogin from '~/components/dialogs/DialogLogin.vue'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  title: string
  showLogoutButton: boolean
}

defineProps<Props>()

const { user } = useUser()
const { inTimeZone } = useTimeZone()
// a tick a second, so the minute turns over on time; vueuse's useNow ticks on every frame without a scheduler
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, 1000),
})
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

.header-title {
  font-family: var(--v-font-heading);
  font-size: 1.375rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.header-clock {
  margin-inline: 8px 16px;
  font-size: 2.25rem;
  line-height: 1;
  color: rgb(var(--v-theme-primary));
}
</style>
