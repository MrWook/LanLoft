<template>
  <div class="server-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="server"
          :allowed="$gameServers.isAllowedToAdd.value"
          @add="openAdd"
        ></LayoutWidgetPageHeader>
      </VCol>

      <!-- Server Cards Grid -->
      <VCol v-for="server in servers" :key="server.id" cols="12" sm="6" md="4">
        <LayoutWidget>
          <template #widget-header-text>
            <h4>{{ server.game?.gameName || 'Unknown Game' }}</h4>
          </template>

          <template #widget-header-action>
            <ButtonEdit
              v-if="$gameServers.isAllowedToUpdate.value"
              @click.stop="openEdit(server)"
            />
            <ButtonDelete
              v-if="$gameServers.isAllowedToDelete.value"
              @click.stop="onDelete(server)"
            />
          </template>

          <template #widget-content>
            <!-- Server Information Display -->
            <div v-if="server.gameServerInfo">
              <div class="mb-2">
                <strong>Server Name:</strong>
                {{ server.gameServerInfo.name || 'N/A' }}
              </div>
              <div class="mb-2 d-flex align-center">
                <strong class="mr-2">IP Address:</strong>
                <span class="mr-2">{{ server.ip }}</span>
                <CopyToClipboard v-model="server.ip" />
              </div>
              <div v-if="server.port" class="mb-2">
                <strong>Port:</strong>
                {{ server.port }}
              </div>
              <div v-if="server.port" class="mb-2">
                <strong>Socket Address:</strong>
                {{ server.ip }}:{{ server.port }}
              </div>
              <div class="mb-2">
                <strong>Status:</strong>
                <VChip
                  :color="server.gameServerInfo ? 'success' : 'error'"
                  size="small"
                  class="ml-2"
                >
                  {{ server.gameServerInfo ? 'Online' : 'Offline' }}
                </VChip>
              </div>
              <div
                v-if="server.gameServerInfo.players !== undefined"
                class="mb-2"
              >
                <strong>Players:</strong>
                {{ server.gameServerInfo.players
                }}{{
                  server.gameServerInfo.maxPlayers
                    ? `/${server.gameServerInfo.maxPlayers}`
                    : ''
                }}
              </div>
              <div v-if="server.gameServerInfo.map" class="mb-2">
                <strong>Map:</strong>
                {{ server.gameServerInfo.map }}
              </div>
            </div>

            <!-- Empty State -->
            <div v-else class="text-center py-4">
              <VIcon size="48" color="grey-lighten-1" class="mb-2">
                mdi-server-network-off
              </VIcon>
              <div class="text-body-2 text-grey-lighten-1">
                No server information available
              </div>
            </div>
          </template>
        </LayoutWidget>
      </VCol>

      <!-- Empty State for No Servers -->
      <VCol v-if="!servers || servers.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon size="64" color="grey-lighten-1" class="mb-4">
                  mdi-server-off
                </VIcon>
                <div class="text-h6 text-grey-lighten-1">
                  No game servers configured
                </div>
                <div class="text-body-2 text-grey-lighten-1 mt-2">
                  Click "Add Server" to create your first game server
                </div>
              </VCol>
            </VRow>
          </template>
        </LayoutWidget>
      </VCol>
    </VRow>

    <!-- Server Form Dialog -->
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

    <!-- Delete Confirmation Dialog -->
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted } from 'vue'
import DialogServer from '~/components/dialogs/pages/DialogServer.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useGameServers from '~/composables/pages/gaming/useGameServers'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import { type ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.server'), // Add translation key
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

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListGameServerEntry>()
const onConfirmRemove = async (server: ListGameServerEntry) => {
  const success = await $gameServers.apiDelete(server.id)
  if (success) {
    await refresh()
  }
}

const pollingInterval = ref<NodeJS.Timeout | null>(null)
onMounted(() => {
  pollingInterval.value = setInterval(refresh, 5000)
})

onUnmounted(() => {
  if (pollingInterval.value) {
    clearInterval(pollingInterval.value)
  }
})
</script>
