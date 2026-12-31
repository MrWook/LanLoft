<template>
  <LayoutWidget
    :title="$t('pages.settings.storage.header')"
    data-testid="settings-storage"
  >
    <template #widget-content>
      <VSkeletonLoader
        v-if="state.status === 'loading'"
        type="text, text, text"
        data-testid="storage-loading"
      />
      <div
        v-else-if="state.status === 'error'"
        class="d-flex align-center flex-wrap ga-2"
        data-testid="storage-failed"
      >
        <span>{{ $t('pages.settings.storage.failed') }}</span>
        <VBtn variant="tonal" data-testid="storage-retry" @click="load">
          {{ $t('fetch.retry') }}
        </VBtn>
      </div>
      <template v-else>
        <VAlert
          v-if="state.usage.isLow"
          type="warning"
          variant="tonal"
          class="mb-4"
          data-testid="storage-low"
        >
          {{ $t('pages.settings.storage.low') }}
        </VAlert>
        <div data-testid="storage-disk">
          <div class="d-flex justify-space-between flex-wrap ga-2">
            <span class="font-weight-medium">
              {{ $t('pages.settings.storage.disk') }}
            </span>
            <span data-testid="storage-disk-free">
              {{
                $t('pages.settings.storage.free', {
                  free: format(state.usage.disk.free),
                  total: format(state.usage.disk.total),
                })
              }}
            </span>
          </div>
          <VProgressLinear
            :model-value="usedPercent"
            :color="state.usage.isLow ? 'warning' : 'primary'"
            height="12"
            rounded
            class="mt-1"
            :aria-label="$t('pages.settings.storage.disk')"
          />
        </div>
        <div class="mt-4" data-testid="storage-uploads">
          <div class="d-flex justify-space-between flex-wrap ga-2">
            <span class="font-weight-medium">
              {{ $t('pages.settings.storage.uploads') }}
            </span>
            <span>
              <span data-testid="storage-uploads-total">
                {{ format(state.usage.uploads.total) }}
              </span>
              <span
                class="text-medium-emphasis"
                data-testid="storage-uploads-share"
              >
                {{
                  $t('pages.settings.storage.share', {
                    percent: Math.round(share(state.usage.uploads.total)),
                  })
                }}
              </span>
            </span>
          </div>
          <VProgressLinear
            :model-value="share(state.usage.uploads.total)"
            height="8"
            rounded
            class="mt-1"
            :aria-label="$t('pages.settings.storage.uploads')"
          />
        </div>
        <div class="mt-4" data-testid="storage-database">
          <div class="d-flex justify-space-between flex-wrap ga-2">
            <span class="font-weight-medium">
              {{ $t('pages.settings.storage.database') }}
            </span>
            <span>
              <span data-testid="storage-database-total">
                {{ format(state.usage.database.total) }}
              </span>
              <span
                class="text-medium-emphasis"
                data-testid="storage-database-share"
              >
                {{
                  $t('pages.settings.storage.share', {
                    percent: Math.round(share(state.usage.database.total)),
                  })
                }}
              </span>
            </span>
          </div>
          <VProgressLinear
            :model-value="share(state.usage.database.total)"
            height="8"
            rounded
            class="mt-1"
            :aria-label="$t('pages.settings.storage.database')"
          />
        </div>
        <p class="mt-4" data-testid="storage-backup-needs">
          {{
            $t('pages.settings.storage.backupNeeds', {
              size: format(state.usage.backupNeeds),
            })
          }}
        </p>
        <template v-if="state.usage.uploads.largest.length > 0">
          <h3 class="text-subtitle-1 mt-6">
            {{ $t('pages.settings.storage.largestFiles') }}
          </h3>
          <ul class="storage-list" data-testid="storage-largest">
            <li
              v-for="file in state.usage.uploads.largest"
              :key="file.name"
              class="d-flex justify-space-between flex-wrap ga-2"
              data-testid="storage-file"
            >
              <span class="storage-name">
                {{ file.name }}
                <NuxtLink
                  v-if="file.link"
                  :to="file.link"
                  data-testid="storage-file-link"
                >
                  {{ $t(`pages.settings.storage.use.${file.usedBy}`) }}
                </NuxtLink>
                <span v-else data-testid="storage-file-use">
                  {{ $t(`pages.settings.storage.use.${file.usedBy}`) }}
                </span>
              </span>
              <span>{{ format(file.size) }}</span>
            </li>
          </ul>
        </template>
        <template v-if="state.usage.database.largestTables.length > 0">
          <h3 class="text-subtitle-1 mt-6">
            {{ $t('pages.settings.storage.largestTables') }}
          </h3>
          <ul class="storage-list" data-testid="storage-tables">
            <li
              v-for="table in state.usage.database.largestTables"
              :key="table.name"
              class="d-flex justify-space-between flex-wrap ga-2"
              data-testid="storage-table"
            >
              <span>{{ table.name }}</span>
              <span>{{ format(table.size) }}</span>
            </li>
          </ul>
        </template>
      </template>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { StorageUsage } from '@repo/shared/src/api/admin/settings/storage.schema'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import useApiCall from '~/composables/utils/useApiCall'
import formatBytes from '~/utils/formatBytes'

type StorageState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; usage: StorageUsage }

const $i18n = useI18n()
const state = shallowRef<StorageState>({ status: 'loading' })

const format = (bytes: number) => formatBytes(bytes, $i18n.locale.value)

const usedPercent = computed(() => {
  if (state.value.status !== 'ok') {
    return 0
  }
  const { free, total } = state.value.usage.disk
  return total > 0 ? ((total - free) / total) * 100 : 0
})

// The uploads and the database are shown as shares of what a backup writes, as the database may not sit on this disk.
const share = (bytes: number) => {
  if (state.value.status !== 'ok' || state.value.usage.backupNeeds <= 0) {
    return 0
  }
  return (bytes / state.value.usage.backupNeeds) * 100
}

const load = async () => {
  // A retry keeps the failed state until the answer arrives, so its button stays where it is.
  if (state.value.status !== 'error') {
    state.value = { status: 'loading' }
  }
  const usage = await useApiCall<StorageUsage>('/admin/settings/storage', {
    method: 'get',
  })
  state.value = usage ? { status: 'ok', usage } : { status: 'error' }
}
void load()
</script>

<style scoped>
.storage-list {
  list-style: none;
  padding: 0;
}

.storage-name {
  overflow-wrap: anywhere;
}
</style>
