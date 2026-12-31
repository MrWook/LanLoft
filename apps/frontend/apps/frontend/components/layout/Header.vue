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
import { mdiLogout } from '@mdi/js'
import AnnouncementSoundButton from '~/components/layout/AnnouncementSoundButton.vue'
import DialogFeedback from '~/components/dialogs/DialogFeedback.vue'
import DialogLogin from '~/components/dialogs/DialogLogin.vue'

interface Props {
  title: string
  showLogoutButton: boolean
}

defineProps<Props>()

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
