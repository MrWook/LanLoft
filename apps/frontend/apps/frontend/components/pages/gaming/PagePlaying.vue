<template>
  <div class="playing-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="playing"
          :allowed="false"
          :disable-cta="disableCta"
          :show-more-link="showMoreLink"
        />
      </VCol>

      <VCol v-if="playing && playing.length > 0" cols="12">
        <LayoutWidgetGrid>
          <LayoutWidget
            v-for="game in playingFiltered"
            :key="game.etiGameId"
            :title="game?.gameName"
          >
            <template #widget-header-action>
              <ButtonDelete
                v-if="$playing.isAllowedToDelete.value"
                @click.stop="onDelete(game)"
              />
            </template>

            <template #widget-content>
              <VRow>
                <VCol cols="12">
                  <ImageWithFallback
                    :src="getCover(game.etiGameId)"
                    :alt="game.gameName"
                    contain
                    max-height="230"
                    height="230"
                  />
                  <VDivider class="mt-3 mb-3" />
                  <div>
                    <div class="player-count">
                      <VIcon
                        :icon="mdiAccountMultiple"
                        size="small"
                        class="mr-1"
                      />
                      {{
                        $t('pages.gaming.playing.players', game.playerAmount)
                      }}
                    </div>

                    <div v-if="game.players.length > 0" class="mt-2">
                      <div class="player-chips-container">
                        <!-- the chip would hide itself on its close button; Vuetify keeps a model-value only with an
                             update listener, so only the list removes it and a canceled confirmation or a failed
                             request leaves the player listed -->
                        <VChip
                          v-for="player in game.players"
                          :key="player.hash"
                          :model-value="true"
                          size="small"
                          variant="outlined"
                          color="primary"
                          class="ma-1"
                          :closable="$playing.isAllowedToDeleteMachine.value"
                          :close-label="
                            $t('pages.gaming.playing.removeMachine', {
                              name: player.name,
                            })
                          "
                          @update:model-value="() => {}"
                          @click:close="onDeleteMachine(player)"
                        >
                          {{ player.name }}
                        </VChip>
                      </div>
                    </div>
                  </div>
                </VCol>
              </VRow>
            </template>
          </LayoutWidget>
        </LayoutWidgetGrid>
      </VCol>
      <template v-else>
        <VCol cols="12" class="text-center">
          <VIcon
            :icon="mdiGamepadVariantOutline"
            size="64"
            color="grey-lighten-1"
            class="mb-4"
          />
          <div class="text-h6 text-grey-lighten-1">
            {{ $t('pages.gaming.playing.noGames') }}
          </div>
        </VCol>
      </template>
    </VRow>

    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.gameName"
      @confirm="onConfirmRemove"
    />
    <DialogConfirm
      v-model="isMachineConfirmDialogOpen"
      :data="machineConfirmDialogData"
      :item-name="machineConfirmDialogData?.name"
      @confirm="onConfirmRemoveMachine"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiAccountMultiple, mdiGamepadVariantOutline } from '@mdi/js'
import {
  type GamesListPayloadSchema,
  type GamesListPayloadEntry,
  type GamesListPlayer,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import getGameImage from '~/utils/getGameImage'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

interface Props {
  maxEntries?: number
  showMoreLink?: string
  disableCta?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxEntries: undefined,
  showMoreLink: '',
  disableCta: false,
})

const $playing = usePlaying()
const { data: playing, refresh } = await useAsyncData(
  'playing-list',
  async () => {
    return await $playing.apiList()
  },
  {
    default() {
      return [] as GamesListPayloadSchema
    },
  },
)
useLiveUpdates(LiveUpdateTopic.PLAYING, refresh)

const playingFiltered = computed(() => {
  if (playing.value && props.maxEntries) {
    return playing.value?.slice(0, props.maxEntries)
  }
  return playing.value
})

// Reactive data
const $config = useRuntimeConfig()
const getCover = (etiGameId: string): string => {
  return getGameImage($config.public.imageUrl, etiGameId)
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<GamesListPayloadEntry>()
const onConfirmRemove = async (entry: GamesListPayloadEntry) => {
  const success = await $playing.apiDelete(entry.etiGameId)
  if (success) {
    playing.value = playing.value!.filter((filteredEntry) => {
      return filteredEntry.etiGameId !== entry.etiGameId
    })
  }
}

// a machine that was switched off without the ETI client noticing; it is listed again with its next report
const {
  isConfirmDialogOpen: isMachineConfirmDialogOpen,
  confirmDialogData: machineConfirmDialogData,
  onDelete: onDeleteMachine,
} = useConfirmationDialog<GamesListPlayer>()
const onConfirmRemoveMachine = async (player: GamesListPlayer) => {
  const success = await $playing.apiDeleteMachine(player.hash)
  if (success) {
    playing.value = playing.value!.flatMap((game) => {
      const players = game.players.filter(
        (filteredPlayer) => filteredPlayer.hash !== player.hash,
      )
      if (players.length === game.players.length) {
        return [game]
      }
      // the list leaves out a game nobody plays
      return players.length > 0
        ? [{ ...game, players, playerAmount: players.length }]
        : []
    })
  }
}
</script>

<style scoped>
.player-chips-container {
  max-height: 150px;
  overflow-y: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px;
}
</style>
