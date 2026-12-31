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
          >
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
                <div class="mb-2 d-flex align-center">
                  <strong class="mr-2">
                    {{ $t('pages.gaming.server.info.ipAddress') }}:
                  </strong>
                  <span class="mr-2">{{ server.info.socketAddress }}</span>
                  <ClientOnly>
                    <CopyToClipboard v-model="server.ip" />
                  </ClientOnly>
                </div>
                <template v-if="!server.customServer">
                  <div class="mb-2">
                    <strong>
                      {{ $t('pages.gaming.server.info.serverName') }}:
                    </strong>
                    {{
                      server.info.serverName ||
                      $t('pages.gaming.server.info.notAvailable')
                    }}
                  </div>
                  <div class="mb-2">
                    <strong>
                      {{ $t('pages.gaming.server.info.status') }}:
                    </strong>
                    <VChip
                      :color="isOnline(server) ? 'success' : 'error'"
                      size="small"
                      class="ml-2"
                    >
                      {{
                        isOnline(server)
                          ? $t('pages.gaming.server.info.online')
                          : $t('pages.gaming.server.info.offline')
                      }}
                    </VChip>
                  </div>
                  <div class="mb-2">
                    <strong>
                      {{ $t('pages.gaming.server.info.players') }}:
                    </strong>
                    {{ server.info.players.length
                    }}{{
                      server.info.maxPlayers ? `/${server.info.maxPlayers}` : ''
                    }}
                  </div>
                  <div v-if="server.info.map" class="mb-2">
                    <strong>{{ $t('pages.gaming.server.info.map') }}:</strong>
                    {{ server.info.map }}
                  </div>
                </template>

                <div v-else class="text-center py-4">
                  <VIcon
                    :icon="mdiServerNetworkOff"
                    size="48"
                    color="grey-lighten-1"
                    class="mb-2"
                  />
                  <div class="text-body-2 text-grey-lighten-1">
                    {{ $t('pages.gaming.server.info.noFurtherInformation') }}
                  </div>
                </div>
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
                <div class="text-body-2 text-grey-lighten-1 mt-2">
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
import pollInterval from '~/utils/pollInterval'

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
useTimeoutPoll(refresh, pollInterval)

// Every server has an info, the poll stores an empty name when the server does not answer
// and the name is null until the first poll
const isOnline = (server: ListGameServerEntry) => {
  return Boolean(server.info.serverName)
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
