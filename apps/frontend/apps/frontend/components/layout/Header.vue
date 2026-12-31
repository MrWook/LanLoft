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
    <VBtn v-if="showLogoutButton" color="red" @click="logout">
      <span class="mr-3">
        {{ $t('login.logout') }}
      </span>
      <VIcon :icon="mdiLogout" />
    </VBtn>
    <DialogLogin />
    <DialogFeedback />
  </VAppBar>
</template>

<script lang="ts" setup>
import { mdiLogout } from '@mdi/js'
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
