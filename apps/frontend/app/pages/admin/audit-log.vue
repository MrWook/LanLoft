<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="auditLog" />
    </VCol>
    <VCol cols="12">
      <VRow density="compact">
        <VCol cols="12" sm="6" md="4">
          <VSelect
            v-model="filter.scope"
            :items="scopeItems"
            :label="$t('pages.auditLog.filter.scope')"
            hide-details
            data-testid="audit-log-scope"
          />
        </VCol>
        <VCol cols="12" sm="6" md="4">
          <VAutocomplete
            v-model="filter.username"
            :items="usernames"
            :label="$t('pages.auditLog.filter.username')"
            clearable
            hide-details
            data-testid="audit-log-username"
          />
        </VCol>
        <VCol cols="12" sm="6" md="4">
          <VSelect
            v-model="filter.routeName"
            :items="routeNameItems"
            :label="$t('pages.auditLog.filter.routeName')"
            clearable
            hide-details
            data-testid="audit-log-route-name"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="targetIdInput"
            :label="$t('pages.auditLog.filter.targetId')"
            :hint="$t('pages.auditLog.filter.targetIdHint')"
            persistent-hint
            type="number"
            min="1"
            clearable
            data-testid="audit-log-target-id"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="untilInput"
            :label="$t('pages.auditLog.filter.until')"
            :hint="$t('pages.auditLog.filter.untilHint', { timeZone })"
            persistent-hint
            type="datetime-local"
            clearable
            data-testid="audit-log-until"
          />
        </VCol>
      </VRow>
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="reload" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
      <!-- the server pages, so the table shows every loaded row on one page -->
      <DataTableCards
        :headers="headers"
        :items="entries"
        item-value="id"
        :loading="isLoading"
        :items-per-page="-1"
        hide-default-footer
      >
        <template #[`item.createdAt`]="{ item }">
          <span class="text-no-wrap">
            {{ $d(new Date(item.createdAt), 'dateDayTime') }}
          </span>
        </template>
        <template #[`item.routeName`]="{ item }">
          <span data-testid="audit-log-action">
            {{ actionLabel(item.routeName) }}
          </span>
          <VChip
            v-if="item.scope === 'attendee'"
            size="x-small"
            class="ml-2"
            data-testid="audit-log-attendee-chip"
          >
            {{ $t('pages.auditLog.attendeeChip') }}
          </VChip>
          <!-- an entry made while the admin viewed the app as a group -->
          <VChip
            v-if="item.viewAsGroupName"
            size="x-small"
            color="warning"
            class="ml-2"
            data-testid="audit-log-view-as-chip"
          >
            {{ $t('pages.auditLog.viewAs') }} {{ item.viewAsGroupName }}
          </VChip>
        </template>
        <template #[`item.change`]="{ item }">
          <span v-if="item.change" class="audit-log-change">
            {{ item.change }}
          </span>
        </template>
      </DataTableCards>
    </VCol>
    <VCol v-if="!isLoadFailed" cols="12" class="d-flex ga-2">
      <VBtn
        :loading="isLoading"
        :prepend-icon="mdiReload"
        data-testid="audit-log-reload"
        @click="reload"
      >
        {{ $t('pages.auditLog.reload') }}
      </VBtn>
      <VBtn
        v-if="hasMore"
        :loading="isLoading"
        data-testid="audit-log-load-more"
        @click="loadMore"
      >
        {{ $t('pages.auditLog.loadMore') }}
      </VBtn>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiReload } from '@mdi/js'
import DataTableCards from '~/components/common/DataTableCards.vue'
import LoadFailed from '~/components/common/LoadFailed.vue'
import type { DataTableHeader } from '~/types'
import useAuditLog from '~/composables/admin/useAuditLog'
import debounce from '~/utils/debounce'
import useTimeZone from '~/composables/useTimeZone'
import { fromWallClock } from '~/utils/wallClock'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.system.auditLog')),
})

const {
  entries,
  usernames,
  routeNames,
  filter,
  hasMore,
  isLoading,
  isLoadFailed,
  reload,
  loadMore,
} = useAuditLog()
// The composable's state is not part of the payload the server sends, so a load on the server would leave the table empty
// after the hydration: the log is loaded in the browser only.
await useAsyncData(
  'audit-log',
  async () => {
    await reload()
    return true
  },
  { server: false },
)

// A name without a label, e.g. the permission of a route that is gone, shows as it is stored.
const actionLabel = (routeName: string) => {
  const key = `pages.permissionGroups.permissions.${routeName}`
  return $i18n.te(key) ? $i18n.t(key) : routeName
}

const scopeItems = (['staff', 'attendee', 'all'] as const).map((scope) => ({
  title: $i18n.t(`pages.auditLog.scope.${scope}`),
  value: scope,
}))
const routeNameItems = computed(() =>
  routeNames.value.map((routeName) => ({
    title: actionLabel(routeName),
    value: routeName,
  })),
)

// Every keystroke would reload the log, so the id counts once the typing stops.
const targetIdInput = ref<string | number | null>(null)
const applyTargetId = debounce(
  (value: string | number | null) => {
    const targetId = Number(value)
    filter.value.targetId = targetId >= 1 ? targetId : undefined
  },
  400,
  false,
)
watch(targetIdInput, applyTargetId)

// The field holds a wall clock without a zone, which is the one of the party, not of the device. A cleared or
// incomplete field is an empty string or null, which is no filter.
const { timeZone } = useTimeZone()
const untilInput = ref<string | null>(null)
watch(untilInput, (value) => {
  const until = value
    ? fromWallClock(value.replace('T', ' '), timeZone.value)
    : undefined
  filter.value.until =
    until && !Number.isNaN(until.getTime()) ? until.toISOString() : undefined
})

const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.auditLog.table.createdAt'),
    key: 'createdAt',
    width: 180,
    sortable: false,
  },
  {
    title: $i18n.t('pages.auditLog.table.username'),
    key: 'username',
    width: 160,
    sortable: false,
  },
  {
    title: $i18n.t('pages.auditLog.table.routeName'),
    key: 'routeName',
    sortable: false,
  },
  {
    title: $i18n.t('pages.auditLog.table.targetId'),
    key: 'targetId',
    width: 100,
    sortable: false,
  },
  {
    title: $i18n.t('pages.auditLog.table.change'),
    key: 'change',
    sortable: false,
  },
]
</script>

<style lang="scss" scoped>
.audit-log-change {
  font-family: monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
