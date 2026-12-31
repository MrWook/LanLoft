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

      <VCol v-if="serversFiltered?.length" cols="12">
        <LayoutWidgetGrid>
          <LayoutWidget
            v-for="server in serversFiltered"
            :key="server.id"
            :title="server?.gameName"
            :class="{ 'server--offline': isOffline(server) }"
          >
            <template v-if="!server.customServer" #widget-title-prepend>
              <span
                :class="isOnline(server) ? 'bg-success' : 'bg-error'"
                :aria-label="
                  isOnline(server)
                    ? $t('pages.gaming.server.info.online')
                    : $t('pages.gaming.server.info.offline')
                "
                role="img"
                class="server-status"
                data-testid="server-status"
              />
            </template>
            <template #widget-header-action>
              <ButtonEdit
                v-if="$gameServers.isAllowedToUpdate.value && !isPreview"
                @click.stop="openEdit(server)"
              />
              <ButtonDelete
                v-if="$gameServers.isAllowedToDelete.value && !isPreview"
                @click.stop="onDelete(server)"
              />
            </template>

            <template #widget-content>
              <div v-if="server.info">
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

                <template v-else>
                  <div class="mb-1">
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
                  <div v-if="server.info.map">
                    <strong>{{ $t('pages.gaming.server.info.map') }}:</strong>
                    {{ server.info.map }}
                  </div>
                </template>
              </div>
            </template>
          </LayoutWidget>
        </LayoutWidgetGrid>
      </VCol>

      <VCol v-if="!servers || servers.length === 0" cols="12">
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

    <DialogServer
      v-if="
        $gameServers.isAllowedToAdd.value ||
        $gameServers.isAllowedToUpdate.value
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
import { type ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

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

const { data: servers, refresh } = await useAsyncData(
  'server-list',
  async () => {
    return await $gameServers.apiList()
  },
)
useLiveUpdates(LiveUpdateTopic.GAME_SERVERS, refresh)

// Every server has an info, the poll stores an empty name when the server does not answer
// and the name is null until the first poll
const isOnline = (server: ListGameServerEntry) => {
  return Boolean(server.info.serverName)
}
// Custom servers are not polled, so they have no status
const isOffline = (server: ListGameServerEntry) => {
  return !server.customServer && !isOnline(server)
}

const serversFiltered = computed(() => {
  if (servers.value && props.maxEntries) {
    return servers.value?.slice(0, props.maxEntries)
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

// Offline servers step back, so that the running ones are found at a glance,
// through their address only: fading the whole card made its text too faint to read
.server--offline .server-address {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
