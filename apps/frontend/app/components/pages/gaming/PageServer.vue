<template>
  <div class="server-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="server"
          :allowed="$gameServers.isAllowedToAdd.value"
          :disable-cta="isPreview"
          :show-more-link="showMoreLink"
          @add="openAdd"
        ></LayoutWidgetPageHeader>
      </VCol>

      <VCol v-if="isAgentOffline" cols="12">
        <VAlert type="warning" variant="tonal" data-testid="agent-offline">
          {{ $t('pages.gaming.server.agentOffline') }}
        </VAlert>
      </VCol>

      <VCol v-if="serversFiltered?.length" cols="12">
        <LayoutWidgetGrid>
          <LayoutWidget
            v-for="server in serversFiltered"
            :key="server.id"
            :title="server?.gameName"
            :class="{ 'server--offline': isOffline(server) }"
          >
            <template v-if="!server.customServer" #widget-title-prepend>
              <!-- the colour is for a glance, the state is named in words below -->
              <span
                :class="stripColors[stateOf(server)]"
                aria-hidden="true"
                class="server-status"
                data-testid="server-status"
              />
            </template>
            <template #widget-header-action>
              <ButtonEdit
                v-if="$gameServers.isAllowedToUpdate.value && !isPreview"
                :label="`${server.gameName} (${server.info.socketAddress})`"
                @click.stop="openEdit(server)"
              />
              <ButtonDelete
                v-if="$gameServers.isAllowedToDelete.value && !isPreview"
                :label="`${server.gameName} (${server.info.socketAddress})`"
                @click.stop="onDelete(server)"
              />
            </template>

            <template #widget-content>
              <div v-if="server.info">
                <div
                  v-if="!server.customServer"
                  :class="stateTextColors[stateOf(server)]"
                  class="text-body-2 font-weight-medium mb-2"
                  data-testid="server-state"
                >
                  {{ $t(`pages.gaming.server.info.${stateOf(server)}`) }}
                </div>
                <div class="text-caption text-medium-emphasis">
                  {{ $t('pages.gaming.server.info.ipAddress') }}
                </div>
                <div class="d-flex align-center mb-3">
                  <span class="server-address" data-testid="server-address">
                    {{ server.info.socketAddress }}
                  </span>
                  <CopyToClipboard
                    v-model="server.info.socketAddress"
                    :copied-message="
                      $t('pages.gaming.server.messages.copiedToClipboard')
                    "
                    class="ml-1"
                  />
                </div>

                <div
                  v-if="server.customServer"
                  class="d-flex align-center text-medium-emphasis"
                >
                  <VIcon :icon="mdiServerNetworkOff" class="mr-2" />
                  {{ $t('pages.gaming.server.info.noFurtherInformation') }}
                </div>

                <div v-else-if="isOffline(server)" class="text-medium-emphasis">
                  {{ $t('pages.gaming.server.info.offlineHint') }}
                </div>

                <div
                  v-else-if="isOnline(server) === null"
                  class="text-medium-emphasis"
                >
                  <!-- without the poll agent no check comes, so "about to be checked" would never come true -->
                  {{
                    $t(
                      server.info.agentOffline
                        ? 'pages.gaming.server.info.agentUnknownHint'
                        : 'pages.gaming.server.info.unknownHint',
                    )
                  }}
                </div>

                <template v-else>
                  <div v-if="server.info.serverName" class="mb-1">
                    <strong>
                      {{ $t('pages.gaming.server.info.serverName') }}:
                    </strong>
                    {{ server.info.serverName }}
                  </div>
                  <div class="mb-1">
                    <strong>
                      {{ $t('pages.gaming.server.info.players') }}:
                    </strong>
                    {{ server.info.players.length
                    }}{{
                      server.info.maxPlayers ? `/${server.info.maxPlayers}` : ''
                    }}
                  </div>
                  <!-- who is on it tells a friend's server apart from a stranger's at a glance -->
                  <div
                    v-if="playerNamesOf(server).length"
                    class="server-players mb-1"
                    data-testid="server-players"
                  >
                    <VChip
                      v-for="(name, index) in playerNamesOf(server).slice(
                        0,
                        MAX_PLAYER_CHIPS,
                      )"
                      :key="index"
                      size="x-small"
                      variant="tonal"
                    >
                      {{ name }}
                    </VChip>
                    <!-- a full server would make a card far taller than the others, the count above names them all -->
                    <VChip
                      v-if="playerNamesOf(server).length > MAX_PLAYER_CHIPS"
                      size="x-small"
                      variant="text"
                      data-testid="server-players-more"
                    >
                      {{
                        $t('pages.gaming.server.info.morePlayers', {
                          n: playerNamesOf(server).length - MAX_PLAYER_CHIPS,
                        })
                      }}
                    </VChip>
                  </div>
                  <div v-if="server.info.map">
                    <strong>{{ $t('pages.gaming.server.info.map') }}:</strong>
                    {{ server.info.map }}
                  </div>
                </template>
              </div>
              <div
                v-if="!server.customServer && stripOf(server.id).length"
                class="server-history mt-3"
                data-testid="server-history"
              >
                <div class="text-caption text-medium-emphasis mb-1">
                  {{ $t('pages.gaming.server.history.header') }}
                </div>
                <div
                  :aria-label="historyLabelOf(server.id)"
                  :title="historyLabelOf(server.id)"
                  role="img"
                  class="server-history__strip"
                >
                  <span
                    v-for="(segment, index) in stripOf(server.id)"
                    :key="index"
                    :class="segment.color"
                    :style="{ width: `${segment.percent}%` }"
                    class="server-history__segment"
                    data-testid="server-history-segment"
                  />
                </div>
                <div
                  class="d-flex justify-space-between text-caption text-medium-emphasis"
                >
                  <span>{{ $t('pages.gaming.server.history.start') }}</span>
                  <span>{{ $t('pages.gaming.server.history.now') }}</span>
                </div>
              </div>
            </template>
          </LayoutWidget>
        </LayoutWidgetGrid>
      </VCol>

      <VCol v-if="isLoadFailed" cols="12">
        <LoadFailed :on-retry="refresh" />
      </VCol>
      <VCol v-else-if="servers.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon
                  :icon="mdiServerOff"
                  size="64"
                  color="grey-lighten-1"
                  class="mb-4"
                />
                <div class="text-h6 text-grey-lighten-1">
                  {{ $t('pages.gaming.server.noServers') }}
                </div>
                <!-- only those who can add a server can act on it -->
                <div
                  v-if="$gameServers.isAllowedToAdd.value && !isPreview"
                  class="text-body-2 text-grey-lighten-1 mt-2"
                  data-testid="server-add-hint"
                >
                  {{ $t('pages.gaming.server.noServersSubtext') }}
                </div>
              </VCol>
            </VRow>
          </template>
        </LayoutWidget>
      </VCol>
    </VRow>

    <!-- the preview has no buttons to open it, and it would load every game into the home page's payload -->
    <DialogServer
      v-if="
        !isPreview &&
        ($gameServers.isAllowedToAdd.value ||
          $gameServers.isAllowedToUpdate.value)
      "
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="refresh"
      @edit="refresh"
    />

    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="
        confirmDialogData &&
        `${confirmDialogData.gameName} (${confirmDialogData.info.socketAddress})`
      "
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiServerNetworkOff, mdiServerOff } from '@mdi/js'
import { defineAsyncComponent } from 'vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useGameServers from '~/composables/pages/gaming/useGameServers'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import type { ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import type { GameServerHistoryPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/gameServerHistory.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'

// Only rendered for admins, async so that its form fields stay out of the bundle of everyone else
const DialogServer = defineAsyncComponent(
  () => import('~/components/dialogs/pages/DialogServer.vue'),
)

interface Props {
  maxEntries?: number
  showMoreLink?: string
  // shown on the home page, without the add, edit and delete buttons
  isPreview?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxEntries: undefined,
  showMoreLink: '',
  isPreview: false,
})
const $gameServers = useGameServers()
const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListGameServerEntry>()

const { data, refresh } = await useAsyncData('server-list', async () => {
  return await $gameServers.apiList()
})
// a failed reload keeps the servers shown
const servers = useLastLoaded(data, [])
// a first load that failed is no empty party
const isLoadFailed = useLoadFailed(data)
useLiveUpdates(LiveUpdateTopic.GAME_SERVERS, refresh)

// A server can answer without a name, so the route tells whether it answered. Null until its first poll, and always
// for a custom server, which is not polled.
const isOnline = (server: ListGameServerEntry) => {
  return server.info.online
}
// GameDig names a player only where the game's query tells it, so an unnamed one counts but shows no chip
const MAX_PLAYER_CHIPS = 8
const playerNamesOf = (server: ListGameServerEntry) =>
  server.info.players.flatMap((player) => (player.name ? [player.name] : []))
// The flag is the same on every entry, so one is enough to show the hint once above the list
const isAgentOffline = computed(() =>
  servers.value.some((server) => server.info.agentOffline),
)
const isOffline = (server: ListGameServerEntry) => {
  return isOnline(server) === false
}
const stateOf = (server: ListGameServerEntry) => {
  const online = isOnline(server)
  if (online === null) {
    return 'unknown'
  }
  return online ? 'online' : 'offline'
}

// The strip shows the last day; the route answers the state at its left edge, so it is drawn from there.
const HISTORY_HOURS = 24
const HISTORY_MS = HISTORY_HOURS * 60 * 60 * 1000

// A strip older than this is loaded again on the next update of the list, so its right edge keeps up with the time
const HISTORY_REFRESH_MS = 5 * 60 * 1000

interface StripHistory {
  history: GameServerHistoryPayloadSchema
  // the right edge of the strip, the time the history was loaded
  loadedAt: number
  // the state of the server in the list when the history was loaded, a change of it is a new event at the right edge
  online: boolean | null
}
const histories = ref<Partial<Record<number, StripHistory>>>({})
// The number of the last request per server. The list updates on every poll that changes a server, so a slow answer
// can arrive after the one of a later request, and only the answer of the last request is kept.
const historyRequests = new Map<number, number>()

const needsHistory = (server: ListGameServerEntry, now: number) => {
  const entry = histories.value[server.id]
  if (!entry) {
    return true
  }
  return (
    entry.online !== isOnline(server) ||
    now - entry.loadedAt >= HISTORY_REFRESH_MS
  )
}

const loadHistory = async (server: ListGameServerEntry) => {
  const request = (historyRequests.get(server.id) ?? 0) + 1
  historyRequests.set(server.id, request)
  const online = isOnline(server)
  const history = await $gameServers.apiHistory(server.id, HISTORY_HOURS)
  // a failed load keeps the strip that is shown, and a server removed meanwhile gets none
  if (!history || historyRequests.get(server.id) !== request) {
    return
  }
  histories.value = {
    ...histories.value,
    [server.id]: { history, loadedAt: Date.now(), online },
  }
}

// The list changes with every player who joins, so only the strips whose state changed, the new ones and the old
// ones are loaded again, side by side.
const loadHistories = async () => {
  const polled = servers.value.filter((server) => !server.customServer)
  const ids = new Set(polled.map(({ id }) => id))
  for (const id of historyRequests.keys()) {
    if (!ids.has(id)) {
      historyRequests.delete(id)
    }
  }
  histories.value = Object.fromEntries(
    Object.entries(histories.value).filter(([id]) => ids.has(Number(id))),
  )
  const now = Date.now()
  await Promise.all(
    polled
      .filter((server) => needsHistory(server, now))
      .map((server) => loadHistory(server)),
  )
}
// Loaded in the browser only: on the server the Nuxt context is gone after the first await, and the strip's right
// edge is the time of loading anyway. It follows the list, so a live update of the servers reloads what changed
onMounted(loadHistories)
watch(servers, loadHistories)

const stripColors = {
  online: 'bg-success',
  offline: 'bg-error',
  // before the first logged state nothing is known
  unknown: 'bg-grey-lighten-1',
} as const

const stateTextColors = {
  online: 'text-success',
  offline: 'text-error',
  unknown: 'text-medium-emphasis',
} as const

const stripOf = (serverId: number) => {
  const entry = histories.value[serverId]
  if (!entry) {
    return []
  }
  const end = entry.loadedAt
  const start = end - HISTORY_MS
  const stateColor = (online: boolean | null) =>
    online === null
      ? stripColors.unknown
      : online
        ? stripColors.online
        : stripColors.offline

  const segments: { color: string; percent: number }[] = []
  let cursor = start
  let state = entry.history.onlineBefore
  const push = (until: number) => {
    const percent = ((until - cursor) / HISTORY_MS) * 100
    if (percent > 0) {
      segments.push({ color: stateColor(state), percent })
    }
    cursor = Math.max(cursor, until)
  }
  for (const event of entry.history.events) {
    const at = Math.min(Math.max(new Date(event.at).getTime(), start), end)
    push(at)
    state = event.online
  }
  push(end)
  return segments
}

const $i18n = useI18n()
// The colours mean nothing to a screen reader, so the label says how much of the strip was online
const historyLabelOf = (serverId: number) => {
  const percent = stripOf(serverId)
    .filter(({ color }) => color === stripColors.online)
    .reduce((sum, segment) => sum + segment.percent, 0)
  return $i18n.t('pages.gaming.server.history.label', {
    percent: Math.round(percent),
  })
}

const serversFiltered = computed(() => {
  if (props.maxEntries) {
    return servers.value.slice(0, props.maxEntries)
  }
  return servers.value
})

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListGameServerEntry>()
const onConfirmRemove = async (server: ListGameServerEntry) => {
  const success = await $gameServers.apiDelete(server.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.server-players {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.server-status {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 10px;
  border-radius: 50%;
  vertical-align: middle;
}

.server-address {
  font-family: monospace;
  font-size: 1.25rem;
  font-weight: 500;
}

.server-history__strip {
  display: flex;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
}

.server-history__segment {
  display: block;
  height: 100%;
}

// Offline servers step back, so that the running ones are found at a glance,
// through their address only: fading the whole card made its text too faint to read
.server--offline .server-address {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
