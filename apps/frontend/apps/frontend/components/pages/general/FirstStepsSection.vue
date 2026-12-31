<template>
  <!-- only once mounted: the server can't know whether this browser hid the card -->
  <LayoutWidget
    v-if="isShown"
    :title="$t('pages.firstSteps.title')"
    data-testid="first-steps-section"
  >
    <template #widget-header-action>
      <VBtn
        :icon="mdiClose"
        :aria-label="$t('pages.firstSteps.dismiss')"
        variant="text"
        size="small"
        data-testid="first-steps-dismiss"
        @click="isDismissed = true"
      />
    </template>
    <template #widget-content>
      <ol class="first-steps">
        <li
          v-for="step in steps"
          :key="step.key"
          :data-testid="`first-steps-${step.key}`"
        >
          <NuxtLink :to="step.to" class="first-steps__link">
            <VIcon :icon="step.icon" />
            {{ $t(`pages.firstSteps.steps.${step.key}`) }}
          </NuxtLink>
        </li>
      </ol>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
// explicit, the auto-imported useStorage is Nitro's
import { useMounted, useStorage } from '@vueuse/core'
import {
  mdiAccountSearchOutline,
  mdiClose,
  mdiDownloadOutline,
  mdiGavel,
  mdiLifebuoy,
  mdiSeatOutline,
} from '@mdi/js'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import type { MenuRoutes } from '~/composables/useSettings'

const DISMISSED_KEY = 'lanLoft:firstSteps:dismissed'

// The order a guest needs them in on arrival, not the order of the sidebar
const allSteps = [
  { key: 'seating', to: '/general/seating', icon: mdiSeatOutline },
  { key: 'rules', to: '/general/rules', icon: mdiGavel },
  { key: 'downloads', to: '/general/downloads', icon: mdiDownloadOutline },
  {
    key: 'gameSearch',
    to: '/gaming/gameSearch',
    icon: mdiAccountSearchOutline,
  },
  { key: 'helpDesk', to: '/general/help-desk', icon: mdiLifebuoy },
]

const { user } = useUser()
const { userMenu } = usePermissions()

// Reading window.localStorage throws where the user blocked the site's storage, and on the server
const findStorage = () => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
// Per browser, so a guest who hid the card on the laptop still sees it once on the phone
const isDismissed = useStorage(DISMISSED_KEY, false, findStorage(), {
  initOnMounted: true,
})
const isMounted = useMounted()

const flatten = (menu: MenuRoutes[]): MenuRoutes[] =>
  menu.flatMap((entry) => (entry.children ? flatten(entry.children) : [entry]))

// Only the pages this user can open, so a disabled page or one behind a permission never shows up as a step
const steps = computed(() => {
  const paths = new Set(flatten(userMenu.value).map((entry) => entry.props?.to))
  return allSteps.filter((step) => paths.has(step.to))
})

const isShown = computed(
  () =>
    isMounted.value &&
    !isDismissed.value &&
    Boolean(user.value.userId) &&
    steps.value.length > 0,
)
</script>

<style lang="scss" scoped>
.first-steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  margin: 0;
  list-style: none;
}

// a link as a whole, so the keyboard reaches the row and one click opens its page
.first-steps__link {
  display: flex;
  align-items: center;
  gap: 12px;
  color: inherit;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 4px;
    border-radius: 4px;
  }
}
</style>
