<template>
  <div class="playing-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader name="playing" :allowed="false" />
      </VCol>

      <template v-if="playing && playing.length > 0">
        <VCol
          v-for="game in playing"
          :key="game.gamedigId"
          cols="12"
          sm="6"
          md="4"
        >
          <LayoutWidget :title="game?.gameName">
            <template #widget-header-action>
              <ButtonDelete
                v-if="$playing.isAllowedToDelete.value"
                @click.stop="onDelete(playing)"
              />
            </template>

            <template #widget-content>
              <VRow>
                <VCol cols="12">
                  <ImageWithFallback
                    :src="getGameImage(game.gamedigId)"
                    :alt="game.gameName"
                    contain
                    max-height="230"
                    height="230"
                  />
                  <div>
                    <div class="player-count">
                      <VIcon size="small" class="mr-1">
                        mdi-account-multiple
                      </VIcon>
                      {{ game.playerAmount }}
                      {{ game.playerAmount === 1 ? 'player' : 'players' }}
                    </div>

                    <div v-if="game.players.length > 0" class="mt-2">
                      <div class="player-chips-container">
                        <VChip
                          v-for="player in game.players"
                          :key="player"
                          size="small"
                          variant="outlined"
                          color="primary"
                          class="ma-1"
                        >
                          {{ player }}
                        </VChip>
                      </div>
                    </div>
                  </div>
                </VCol>
              </VRow>
            </template>
          </LayoutWidget>
        </VCol>
      </template>
      <template v-else>
        <VCol cols="12" class="text-center">
          <VIcon size="64" color="grey-lighten-1" class="mb-4">
            mdi-gamepad-variant-outline
          </VIcon>
          <div class="text-h6 text-grey-lighten-1">
            {{ $t('pages.gaming.playing.noGames') }}
          </div>
        </VCol>
      </template>
    </VRow>

    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { type GamesListResponseDataType } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.playing'),
})
const $playing = usePlaying()
const { data: playing, refresh } = await useAsyncData('user-list', async () => {
  return await $playing.apiList()
})

const pollingInterval = ref<NodeJS.Timeout | null>(null)
onMounted(() => {
  pollingInterval.value = setInterval(refresh, 5000)
})

onUnmounted(() => {
  if (pollingInterval.value) {
    clearInterval(pollingInterval.value)
    pollingInterval.value = null
  }
})

// Reactive data
const $config = useRuntimeConfig()
const getGameImage = (gamedigId: string): string => {
  return `${$config.public.imageUrl}/${gamedigId}.png`
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<GamesListResponseDataType>()
const onConfirmRemove = async (entry: GamesListResponseDataType) => {
  const success = await $playing.apiDelete(entry.gamedigId)
  if (success) {
    playing.value = playing.value!.filter((entry) => {
      return entry.gamedigId !== entry.gamedigId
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
