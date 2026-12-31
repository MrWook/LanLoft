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
      <!-- holds the clock's room until it mounts, so the search doesn't jump aside -->
      <template #fallback>
        <span
          class="header-clock header-clock--placeholder arena-numerals d-none d-sm-block"
          aria-hidden="true"
        >
          00:00
        </span>
      </template>
    </ClientOnly>
    <!-- the viewer's balance; not on a phone, where the bar is full -->
    <LayoutHeaderBalance class="d-none d-sm-flex" />
    <!-- the pages fall back to polling while the live updates are down, so what they show may be a little behind -->
    <ClientOnly>
      <VIcon
        v-if="isOffline"
        :icon="mdiCloudOffOutline"
        color="warning"
        class="mx-2"
        role="img"
        :aria-label="$t('layout.offline')"
        data-testid="header-offline"
      >
        <VTooltip activator="parent" location="bottom">
          {{ $t('layout.offline') }}
        </VTooltip>
      </VIcon>
    </ClientOnly>
    <AnnouncementSoundButton />
    <!-- only for the holders of the right, the button leaves itself out otherwise -->
    <DoNotDisturbMenu />
    <DialogFeedback />
    <!-- an admin's way into the view of a permission group; not on a phone, where an admin's bar would overflow -->
    <LayoutHeaderViewAs />
    <!-- login and logout in the same place, at the end -->
    <DialogLogin />
    <!-- On a phone the profile and the logout share one icon, which leaves the party's name room in the bar -->
    <VMenu v-if="showProfileButton || showLogoutButton" location="bottom end">
      <template #activator="{ props: menuProps }">
        <VBtn
          v-bind="menuProps"
          icon
          class="d-sm-none"
          :aria-label="$t('layout.account')"
          data-testid="header-account-menu"
        >
          <VIcon :icon="mdiAccount" />
        </VBtn>
      </template>
      <VList density="compact">
        <VListItem
          v-if="showProfileButton"
          to="/profile"
          :prepend-icon="mdiAccount"
          :title="$t('login.profile')"
          data-testid="header-account-profile"
        />
        <VListItem
          v-if="showLogoutButton"
          :prepend-icon="mdiLogout"
          :title="$t('login.logout')"
          data-testid="header-account-logout"
          @click="logout"
        />
      </VList>
    </VMenu>
    <VBtn
      v-if="showProfileButton"
      icon
      class="d-none d-sm-flex"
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
      class="d-none d-sm-flex"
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
import { mdiAccount, mdiCloudOffOutline, mdiLogout } from '@mdi/js'
import { useTimeoutFn } from '@vueuse/core'
import { format } from 'date-fns'
import DoNotDisturbMenu from '~/components/layout/DoNotDisturbMenu.vue'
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
// The connection opens a moment after the page loaded and reconnects after a short drop, neither of which is worth a
// warning, so the marker shows only once it stayed down for a few seconds
const offlineDelay = 5000
const { $liveUpdates } = useNuxtApp()
const isDisconnected = computed(() => !$liveUpdates.isConnected.value)
const isOffline = ref(false)
const offlineTimeout = useTimeoutFn(
  () => {
    isOffline.value = true
  },
  offlineDelay,
  { immediate: false },
)
// in the browser only, where the connection lives
onMounted(() => {
  watch(
    isDisconnected,
    (isDown) => {
      if (isDown) {
        offlineTimeout.start()
        return
      }
      offlineTimeout.stop()
      isOffline.value = false
    },
    { immediate: true },
  )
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

@media (max-width: 599.98px) {
  .header-title {
    font-size: 1.125rem;
    letter-spacing: 0.04em;
  }
}

.header-clock {
  margin-inline: 8px 16px;
  font-size: 2.25rem;
  line-height: 1;
  color: rgb(var(--v-theme-primary));
}

.header-clock--placeholder {
  visibility: hidden;
}
</style>
