<template>
  <VApp dark>
    <LayoutSidebar v-model="isDrawerOpen" :menu="userMenu" />
    <LayoutHeader
      :title="settings.config.name"
      :show-logout-button="showLogoutBtn"
      @drawer="changeDrawerState"
      @logout="logout"
    />
    <LayoutContent>
      <slot />
    </LayoutContent>
    <Toast />
    <ButtonToTop />
  </VApp>
</template>

<script lang="ts" setup>
import LayoutContent from '~/components/layout/Content.vue'
import LayoutHeader from '~/components/layout/Header.vue'
import LayoutSidebar from '~/components/layout/Sidebar.vue'
import Toast from '~/components/layout/Toast.vue'
import ButtonToTop from '~/components/buttons/ButtonToTop.vue'
import useSettings from '~/composables/useSettings'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

const isDrawerOpen = ref()
const changeDrawerState = () => {
  isDrawerOpen.value = !isDrawerOpen.value
}
const { settings } = useSettings()
const { userMenu } = usePermissions()

const $user = useUser()
const showLogoutBtn = computed(() => {
  return $user.isLoggedIn.value
})
const logout = async () => {
  await $user.logout()
}
</script>
