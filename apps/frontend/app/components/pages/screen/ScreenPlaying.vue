<template>
  <section class="screen-playing">
    <h2 class="screen-playing__label">{{ $t('pages.screen.playing') }}</h2>
    <ol class="screen-playing__list">
      <li
        v-for="game in topGames"
        :key="game.etiGameId"
        class="screen-game"
        data-testid="screen-playing-game"
      >
        <span class="screen-game__name">{{ game.gameName }}</span>
        <span class="screen-game__players arena-numerals">
          {{ $t('pages.screen.players', game.playerAmount) }}
        </span>
      </li>
    </ol>
  </section>
</template>

<script lang="ts" setup>
import type { GamesListPayloadEntry } from '@repo/shared/src/api/gaming/playing/gamesList.schema'

interface Props {
  games: GamesListPayloadEntry[]
}

const props = defineProps<Props>()

const TOP_GAMES = 5

// sorted here as well, the panel must not depend on the order the api happens to send
const topGames = computed(() =>
  [...props.games]
    .sort((gameA, gameB) => gameB.playerAmount - gameA.playerAmount)
    .slice(0, TOP_GAMES),
)
</script>

<style lang="scss" scoped>
.screen-playing {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 4vh;
  height: 100%;
}

.screen-playing__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-playing__list {
  display: grid;
  gap: 2.5vh;
  padding: 0;
  margin: 0;
  list-style: none;
}

.screen-game {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 2vw;
  padding-bottom: 1.5vh;
  border-bottom: 1px solid rgb(var(--v-theme-seam));
  font-size: max(1.5rem, min(3.6vw, 6.4vh));
  font-weight: 700;
}

.screen-game__name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.screen-game__players {
  flex: none;
  color: rgb(var(--v-theme-primary));
  font-size: 0.7em;
}
</style>
