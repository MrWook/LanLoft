<template>
  <NuxtLayout name="default">
    <!-- like the pages, so the title starts where theirs does -->
    <VRow>
      <VCol cols="12">
        <section class="error-page" data-testid="error-page">
          <p class="error-page-status" data-testid="error-page-status">
            {{ $t('errorPage.status', { code: statusCode }) }}
          </p>
          <h1 class="error-page-title">
            {{ $t(`errorPage.${type}.title`) }}
          </h1>
          <p class="error-page-text">
            {{ $t(`errorPage.${type}.text`) }}
          </p>
          <div class="error-page-actions">
            <!-- a guest following a link to a page that needs an account gets to it by logging in -->
            <VBtn
              v-if="isLoginOffered"
              :prepend-icon="mdiLogin"
              color="primary"
              variant="flat"
              data-testid="error-page-login"
              @click="openLogin"
            >
              {{ $t('login.login') }}
            </VBtn>
            <VBtn
              :prepend-icon="mdiHome"
              :color="isLoginOffered ? undefined : 'primary'"
              :variant="isLoginOffered ? 'text' : 'flat'"
              to="/"
              data-testid="error-page-home"
            >
              {{ $t('errorPage.toHome') }}
            </VBtn>
            <!-- only after a navigation inside the app, a link opened anew has no page of LanLoft to go back to -->
            <VBtn
              v-if="hasPreviousPage"
              :prepend-icon="mdiArrowLeft"
              variant="text"
              data-testid="error-page-back"
              @click="goBack"
            >
              {{ $t('errorPage.back') }}
            </VBtn>
            <!-- a server error is often gone a moment later, unlike a missing page -->
            <VBtn
              v-if="type === 'serverError'"
              :prepend-icon="mdiRefresh"
              variant="text"
              data-testid="error-page-retry"
              @click="retry"
            >
              {{ $t('errorPage.retry') }}
            </VBtn>
          </div>
        </section>
      </VCol>
    </VRow>
  </NuxtLayout>
</template>

<script lang="ts" setup>
import { mdiArrowLeft, mdiHome, mdiLogin, mdiRefresh } from '@mdi/js'
import type { NuxtError } from '#app'
import useLoginDialog from '~/composables/useLoginDialog'
import useUser from '~/composables/useUser'

interface Props {
  error: NuxtError
}

const props = defineProps<Props>()

const statusCode = computed(() => props.error.status ?? 500)

const type = computed(() => {
  switch (statusCode.value) {
    case 403:
      return 'accessDenied'
    case 404:
      return 'notFound'
    default:
      return 'serverError'
  }
})

const route = useRoute()
// loads the page that failed again, from the server like the first time
const retry = () => {
  reloadNuxtApp({ path: route.fullPath, force: true })
}

// The page the visitor wanted, which the auth middleware passes along, as a refused client navigation leaves the route
// where it was
const isPathData = (data: unknown): data is { path: string } =>
  typeof data === 'object' &&
  data !== null &&
  'path' in data &&
  typeof data.path === 'string'
const wantedPath = computed(() =>
  isPathData(props.error.data) ? props.error.data.path : route.fullPath,
)

const { user } = useUser()
const { openLogin } = useLoginDialog()
const isLoginOffered = computed(
  () => type.value === 'accessDenied' && !user.value.isLoggedIn,
)
const router = useRouter()
// Tries the page again once the login is done. Forced, so the auth middleware checks it also when the route is still
// the wanted one (a page load), and shows this page again when the account lacks the permission too.
watch(
  () => user.value.isLoggedIn,
  (isLoggedIn) => {
    if (!isLoggedIn || type.value !== 'accessDenied') {
      return
    }
    const { path, query, hash } = router.resolve(wantedPath.value)
    void router.replace({ path, query, hash, force: true })
  },
)

// A page the guard refused in the app keeps the route on the page before, and Nuxt adds the refused URL to the history
// only after this page mounted, so the history entry read below is still the one of the page before then.
const isRefusedInApp = computed(() => wantedPath.value !== route.fullPath)
const hasHistoryBack = ref(false)
// The router keeps the page it came from in the state of the history entry, read on the client only
// The History API types its state as any, so it is read as unknown and narrowed
const readHistoryState = (): unknown => window.history.state
onMounted(() => {
  const state = readHistoryState()
  hasHistoryBack.value =
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof state.back === 'string'
})
const hasPreviousPage = computed(
  () => isRefusedInApp.value || hasHistoryBack.value,
)
const goBack = () => {
  window.history.back()
}

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t(`errorPage.${type.value}.title`)),
})
</script>

<style lang="scss" scoped>
.error-page {
  max-width: 560px;
}

.error-page-status {
  margin-bottom: 4px;
  font-size: 0.875rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}

.error-page-title {
  margin: 0 0 8px;
  // as large as the page titles, it takes their place
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.3;
}

.error-page-text {
  margin-bottom: 24px;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}

.error-page-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
