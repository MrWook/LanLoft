<template>
  <!-- a header like the other sections of the home page, so the steps don't read as a part of the announcements -->
  <VRow v-if="isShown" data-testid="first-steps-section">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="firstSteps"
        is-section
        :title="$t('pages.firstSteps.title')"
      >
        <template #actions>
          <VBtn
            :icon="mdiClose"
            :aria-label="$t('pages.firstSteps.dismiss')"
            size="small"
            data-testid="first-steps-dismiss"
            @click="isDismissed = true"
          />
        </template>
      </LayoutWidgetPageHeader>
    </VCol>
    <VCol cols="12">
      <LayoutWidget :enable-header="false">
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
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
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

const DISMISSED_KEY = 'lanLoft-firstSteps-dismissed'
// long enough for every party this browser comes to
const DISMISSED_MAX_AGE = 60 * 60 * 24 * 365 * 5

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

// Per browser, so a guest who hid the card on the laptop still sees it once on the phone. A cookie rather than the
// local storage, so the server already knows and renders the card in place instead of it popping in after the load.
const isDismissed = useCookie<boolean>(DISMISSED_KEY, {
  default: () => false,
  maxAge: DISMISSED_MAX_AGE,
  sameSite: 'lax',
})

const flatten = (menu: MenuRoutes[]): MenuRoutes[] =>
  menu.flatMap((entry) => (entry.children ? flatten(entry.children) : [entry]))

// Only the pages this user can open, so a disabled page or one behind a permission never shows up as a step
const steps = computed(() => {
  const paths = new Set(flatten(userMenu.value).map((entry) => entry.props?.to))
  return allSteps.filter((step) => paths.has(step.to))
})

const isShown = computed(
  () =>
    !isDismissed.value && Boolean(user.value.userId) && steps.value.length > 0,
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
