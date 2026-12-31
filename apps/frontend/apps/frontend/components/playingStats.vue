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
          v-for="game in playing"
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
              <div class="game-title">
                {{ game.gameName }}
              </div>
              <!-- above the bar instead of on it, where the edge of its fill cut through the text -->
              <div class="text-body-2 text-medium-emphasis mb-1">
                {{ $t('pages.gaming.playing.players', game.playerAmount) }}
              </div>
              <VProgressLinear
                :model-value="calculatePercentage(game.playerAmount)"
                height="6"
                rounded
                color="primary"
              />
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
import pollInterval from '~/utils/pollInterval'

interface Props {
  showMoreLink?: string
}

const props = withDefaults(defineProps<Props>(), {
  showMoreLink: '',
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
useTimeoutPoll(refresh, pollInterval)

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
  return (playerAmount / totalPlayers.value) * 100
}
</script>
