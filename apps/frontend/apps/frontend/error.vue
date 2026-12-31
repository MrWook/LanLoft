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
            <VBtn
              :prepend-icon="mdiHome"
              color="primary"
              variant="flat"
              to="/"
              data-testid="error-page-home"
            >
              {{ $t('errorPage.toHome') }}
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
import { mdiHome, mdiRefresh } from '@mdi/js'
import type { LooseObject } from '~~/apps/frontend/types'

interface Props {
  error: LooseObject
}

const props = defineProps<Props>()

const statusCode = computed(() => props.error.statusCode ?? 500)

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
