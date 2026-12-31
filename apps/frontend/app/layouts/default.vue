<template>
  <VApp
    :class="{
      'layout--unmeasured': !isViewportMeasured,
      'layout--viewing': !!user.viewAs,
    }"
  >
    <!-- the first stop of the keyboard, so it doesn't have to tab through the whole menu on every page -->
    <a href="#main-content" class="skip-link" data-testid="skip-link">
      {{ $t('layout.skipToContent') }}
    </a>
    <!-- on every page but the big screen, until the view ends -->
    <LayoutViewAsBar />
    <LayoutSidebar v-model="isDrawerOpen" :menu="userMenu" />
    <LayoutHeader
      :title="settings.config.name"
      :show-logout-button="showLogoutBtn"
      @drawer="changeDrawerState"
      @logout="logout"
    />
    <LayoutContent>
      <!-- a page that opened from the cache says so and locks its actions -->
      <OfflineBanner />
      <slot />
    </LayoutContent>
    <Toast />
    <!-- hidden until scrolling anyway, rendered once its layout slot is known so it does not move -->
    <ButtonToTop v-if="isViewportMeasured" />
  </VApp>
</template>

<script lang="ts" setup>
import { useDisplay } from 'vuetify'
import OfflineBanner from '~/components/OfflineBanner.vue'
import LayoutContent from '~/components/layout/Content.vue'
import LayoutHeader from '~/components/layout/Header.vue'
import LayoutSidebar from '~/components/layout/Sidebar.vue'
import LayoutViewAsBar from '~/components/layout/ViewAsBar.vue'
import Toast from '~/components/layout/Toast.vue'
import ButtonToTop from '~/components/common/buttons/ButtonToTop.vue'
import useSettings from '~/composables/useSettings'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import usePresenceActivity from '~/composables/usePresenceActivity'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const isDrawerOpen = ref()
const changeDrawerState = () => {
  isDrawerOpen.value = !isDrawerOpen.value
}
const { settings } = useSettings()
const { userMenu } = usePermissions()

const { user, logout } = useUser()
// Tells the server whether a tab is in use, for the dot beside every attendee.
usePresenceActivity()
const showLogoutBtn = computed(() => {
  return user.value.isLoggedIn
})

// A restore of a backup makes the server exit and start again with other data, so every open page waits until it
// answers and reloads. The page that started the restore does the same on its own.
onMounted(() => {
  const unsubscribe = useNuxtApp().$liveUpdates.subscribe(
    LiveUpdateTopic.SERVER_RESTART,
    () => {
      void reloadWhenServerIsBack()
    },
  )
  onBeforeUnmount(unsubscribe)
})

// The server renders with a viewport width of 0, Vuetify measures the real one
// after hydration. Until then, the styles below lay out the page like Vuetify
// will once it measured, so the content does not jump.
const { width } = useDisplay()
const isViewportMeasured = computed(() => width.value > 0)
</script>

<style lang="scss">
// Out of sight until the keyboard reaches it
.skip-link {
  position: fixed;
  top: 8px;
  left: 8px;
  z-index: 3000;
  padding: 8px 16px;
  border-radius: 4px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  transform: translateY(calc(-100% - 16px));

  &:focus-visible {
    transform: none;
  }
}

// Mirrors the layout Vuetify computes on the client: the app bar (64px high by
// default) is not measured during SSR, and from the lg breakpoint (1145px, the
// thresholds in vuetify/lib/composables/display.js) on the sidebar (256px wide
// by default) is permanent instead of temporary.
// !important because Vuetify sets the inline layout styles on mount, a render
// before it measured the viewport.
// While a view runs, the bar of the view (44px, see ViewAsBar.vue) sits above the app bar.
.layout--unmeasured {
  .v-main {
    --v-layout-top: 64px !important;
  }

  &.layout--viewing {
    .v-main {
      --v-layout-top: 108px !important;
    }

    .v-app-bar {
      top: 44px !important;
    }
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
