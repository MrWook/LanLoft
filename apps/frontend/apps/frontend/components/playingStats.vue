<template>
  <div class="playing-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="playing"
          :allowed="false"
          :show-more-link="showMoreLink"
        />
      </VCol>

      <template v-if="playing && playing.length > 0">
        <VCol
          v-for="game in playingShown"
          :key="game.etiGameId"
          cols="12"
          sm="6"
          md="4"
          lg="3"
          xl="2"
        >
          <VRow class="game-row">
            <VCol>
              <ImageWithFallback
                :src="getGameImage(game.etiGameId)"
                :alt="game.gameName"
                contain
                max-height="60"
                height="60"
              />
            </VCol>
            <VCol>
              <!-- always two lines high, see .game-title -->
              <div class="game-title" :title="game.gameName">
                {{ game.gameName }}
              </div>
              <!-- above the bar instead of on it, where the edge of its fill cut through the text -->
              <div class="text-body-2 text-medium-emphasis mb-1">
                {{ $t('pages.gaming.playing.players', game.playerAmount) }}
              </div>
              <!-- the share of all players, named next to the bar so it doesn't stand alone -->
              <div
                class="player-share"
                :title="
                  $t('pages.gaming.playing.share', {
                    percent: calculatePercentage(game.playerAmount),
                  })
                "
              >
                <VProgressLinear
                  :model-value="calculatePercentage(game.playerAmount)"
                  :aria-label="
                    $t('pages.gaming.playing.share', {
                      percent: calculatePercentage(game.playerAmount),
                    })
                  "
                  height="6"
                  rounded
                  color="primary"
                />
                <span
                  class="text-caption text-medium-emphasis"
                  aria-hidden="true"
                  data-testid="player-share"
                >
                  {{
                    $t('pages.gaming.playing.sharePercent', {
                      percent: calculatePercentage(game.playerAmount),
                    })
                  }}
                </span>
              </div>
            </VCol>
          </VRow>
        </VCol>
      </template>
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
  </div>
</template>

<script lang="ts" setup>
import { mdiGamepadVariantOutline } from '@mdi/js'
import { type GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

interface Props {
  showMoreLink?: string
  maxEntries?: number
}

const props = withDefaults(defineProps<Props>(), {
  showMoreLink: '',
  maxEntries: undefined,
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

// the most played games, the list is sorted by the player amount
const playingShown = computed(() => {
  if (props.maxEntries) {
    return playing.value?.slice(0, props.maxEntries)
  }
  return playing.value
})

// Reactive data
const $config = useRuntimeConfig()
const getGameImage = (etiGameId: string): string => {
  return `${$config.public.imageUrl}/eti/${etiGameId}.webp`
}

const totalPlayers = computed(() => {
  return (
    playing.value?.reduce((total, game) => total + game.playerAmount, 0) ?? 0
  )
})

const calculatePercentage = (playerAmount: number): number => {
  return Math.round((playerAmount / totalPlayers.value) * 100)
}
</script>

<style lang="scss" scoped>
// Barlow is narrower than the system font that stands in for it until it is loaded, so a name like "Unreal Tournament
// 2004" takes two lines first and one line after. Two lines kept free for every name, and none more, give the card
// the same height in either font, so the cards below it do not jump once the font arrives.
.game-title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  line-height: 1.5rem;
  min-height: 3rem;
}

.player-share {
  display: flex;
  align-items: center;
  gap: 8px;
}

.player-share > span {
  flex: none;
}
</style>
