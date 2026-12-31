<template>
  <div class="playing-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader name="playing" :allowed="false" />
      </VCol>

      <VCol
        v-for="game in playing"
        :key="game.gamedigId"
        cols="12"
        sm="6"
        md="4"
        class="game-card-col"
      >
        <VCard class="game-card" elevation="2">
          <VCardTitle class="card-header">
            <span class="game-name">{{ game.gameName }}</span>
            <VBtn
              icon
              size="small"
              color="error"
              class="delete-btn"
              @click="onDelete(game)"
            >
              <VIcon>mdi-delete</VIcon>
            </VBtn>
          </VCardTitle>

          <VCardText class="pa-0">
            <div class="image-container">
              <img
                :src="getGameImage(game.gamedigId)"
                :alt="game.gameName"
                class="game-image"
                @error="handleImageError"
              />
            </div>
          </VCardText>

          <VCardText>
            <div class="player-info">
              <div class="player-count">
                <VIcon size="small" class="mr-1">mdi-account-multiple</VIcon>
                {{ game.playerAmount }}
                {{ game.playerAmount === 1 ? 'player' : 'players' }}
              </div>

              <div v-if="game.players.length > 0" class="player-list">
                <VChip
                  v-for="player in game.players"
                  :key="player"
                  size="small"
                  class="ma-1"
                  color="primary"
                  variant="outlined"
                >
                  {{ player }}
                </VChip>
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol v-if="!playing || playing.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon size="64" color="grey-lighten-1" class="mb-4">
                  mdi-gamepad-variant-outline
                </VIcon>
                <div class="text-h6 text-grey-lighten-1">
                  {{ $t('pages.gaming.playing.noGames') }}
                </div>
              </VCol>
            </VRow>
          </template>
        </LayoutWidget>
      </VCol>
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
import {
  type GamesListPayloadSchema,
  type GamesListResponseDataType,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.playing'),
})

// Reactive data
const playing = ref<GamesListPayloadSchema>([])
const pollingInterval = ref<NodeJS.Timeout | null>(null)
const $playing = usePlaying()

const startPolling = () => {
  if (pollingInterval.value) return

  const fetchPlaying = async () => {
    playing.value = await $playing.apiList()
  }

  // Initial fetch
  fetchPlaying()

  // Poll every 5 seconds
  pollingInterval.value = setInterval(fetchPlaying, 5000)
}

const stopPolling = () => {
  if (pollingInterval.value) {
    clearInterval(pollingInterval.value)
    pollingInterval.value = null
  }
}

// Image handling
const getGameImage = (gamedigId: string): string => {
  return `/api/public/images/${gamedigId}.png`
}

const handleImageError = (event: Event) => {
  const img = event.target as HTMLImageElement
  img.src = '/api/public/images/image-not-found.png'
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<GamesListResponseDataType>()
const onConfirmRemove = async (entry: GamesListResponseDataType) => {
  const success = await $playing.apiDelete(entry.gamedigId)
  if (success) {
    playing.value = playing.value.filter((entry) => {
      return entry.gamedigId !== entry.gamedigId
    })
  }
}

onMounted(() => {
  startPolling()
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style lang="scss" scoped>
.playing-page {
  .game-card-col {
    display: flex;
  }

  .game-card {
    width: 100%;
    display: flex;
    flex-direction: column;

    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px;

      .game-name {
        font-weight: 600;
        flex: 1;
      }

      .delete-btn {
        margin-left: 8px;
      }
    }

    .image-container {
      width: 100%;
      height: 200px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgb(var(--v-theme-surface-variant));

      .game-image {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.2s ease;

        &:hover {
          transform: scale(1.05);
        }
      }
    }

    .player-info {
      .player-count {
        display: flex;
        align-items: center;
        margin-bottom: 12px;
        font-weight: 500;
        color: rgb(var(--v-theme-on-surface-variant));
      }

      .player-list {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
    }
  }
}

// Responsive adjustments
@media (max-width: 960px) {
  .playing-page .game-card .image-container {
    height: 150px;
  }
}

@media (max-width: 600px) {
  .playing-page .game-card .image-container {
    height: 120px;
  }
}
</style>
