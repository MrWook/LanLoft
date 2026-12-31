<template>
  <VApp :class="{ 'layout--unmeasured': !isViewportMeasured }">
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
    <!-- hidden until scrolling anyway, rendered once its layout slot is known so it does not move -->
    <ButtonToTop v-if="isViewportMeasured" />
  </VApp>
</template>

<script lang="ts" setup>
import { useDisplay } from 'vuetify'
import LayoutContent from '~/components/layout/Content.vue'
import LayoutHeader from '~/components/layout/Header.vue'
import LayoutSidebar from '~/components/layout/Sidebar.vue'
import Toast from '~/components/layout/Toast.vue'
import ButtonToTop from '~/components/common/buttons/ButtonToTop.vue'
import useSettings from '~/composables/useSettings'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

const isDrawerOpen = ref()
const changeDrawerState = () => {
  isDrawerOpen.value = !isDrawerOpen.value
}
const { settings } = useSettings()
const { userMenu } = usePermissions()

const { user, logout } = useUser()
const showLogoutBtn = computed(() => {
  return user.value.isLoggedIn
})

// The server renders with a viewport width of 0, Vuetify measures the real one
// after hydration. Until then, the styles below lay out the page like Vuetify
// will once it measured, so the content does not jump.
const { width } = useDisplay()
const isViewportMeasured = computed(() => width.value > 0)
</script>

<style lang="scss">
// Mirrors the layout Vuetify computes on the client: the app bar (64px high by
// default) is not measured during SSR, and from the lg breakpoint (1145px, the
// thresholds in vuetify/lib/composables/display.js) on the sidebar (256px wide
// by default) is permanent instead of temporary.
// !important because Vuetify sets the inline layout styles on mount, a render
// before it measured the viewport.
.layout--unmeasured {
  .v-main {
    --v-layout-top: 64px !important;
  }

  @media (min-width: 1145px) {
    .v-main {
      --v-layout-left: 256px !important;
    }

    .v-app-bar {
      left: 256px !important;
      width: calc(100% - 256px) !important;
    }

    .layout-sidebar {
      top: 0;
      width: 256px;
      transform: none !important;
    }
  }
}
</style>
