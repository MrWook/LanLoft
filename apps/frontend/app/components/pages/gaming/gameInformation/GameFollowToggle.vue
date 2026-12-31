<template>
  <OfflineLock v-if="isAllowed && gameName">
    <VBtn
      :icon="isFollowed ? mdiBellRing : mdiBellOutline"
      variant="text"
      :color="isFollowed ? 'primary' : undefined"
      :aria-pressed="isFollowed"
      :aria-label="
        $t(
          isFollowed ? 'pages.gameFollow.unfollow' : 'pages.gameFollow.follow',
          {
            name: gameName,
          },
        )
      "
      :disabled="isPending(gameName) || isOffline"
      data-testid="game-follow-toggle"
      @click="toggle(gameName)"
    />
  </OfflineLock>
</template>

<script lang="ts" setup>
import { mdiBellOutline, mdiBellRing } from '@mdi/js'
import OfflineLock from '~/components/common/OfflineLock.vue'
import useOnlineState from '~/composables/useOnlineState'
import useGameFollows from '~/composables/useGameFollows'

// The ETI ID of a game guide, which names the game of the games list that a follow belongs to. A guide without a game
// there has nothing to follow.
const props = defineProps<{ etiId: string | null }>()

const { isOffline } = useOnlineState()
const { isAllowed, isFollowing, isPending, gameNameOf, toggle } =
  useGameFollows()
const gameName = computed(() => gameNameOf(props.etiId))
const isFollowed = computed(() => {
  return gameName.value !== null && isFollowing(gameName.value)
})
</script>
