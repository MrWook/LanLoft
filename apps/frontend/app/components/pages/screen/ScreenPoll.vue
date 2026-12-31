<template>
  <section class="screen-poll">
    <h2 class="screen-poll__label">
      {{
        $t(isShowingResult ? 'pages.screen.pollResult' : 'pages.screen.poll')
      }}
    </h2>
    <p class="screen-poll__title" data-testid="screen-poll-title">
      {{ poll.title }}
    </p>
    <ul v-if="isShowingResult" class="screen-poll__bars">
      <li
        v-for="item in bars"
        :key="item.id"
        class="screen-poll-bar"
        :class="{ 'screen-poll-bar--winner': item.isWinner }"
        data-testid="screen-poll-result"
        :data-winner="item.isWinner"
      >
        <div class="screen-poll-bar__head">
          <span class="screen-poll-bar__name">{{ item.name }}</span>
          <span
            v-if="item.isWinner"
            class="screen-poll-bar__winner"
            data-testid="screen-poll-winner"
          >
            {{ $t('pages.screen.pollWinner') }}
          </span>
          <span class="screen-poll-bar__votes arena-numerals">
            {{ item.votes }}
          </span>
        </div>
        <div class="screen-poll-bar__track">
          <div
            class="screen-poll-bar__fill"
            :style="{ width: `${item.share}%` }"
          />
        </div>
      </li>
    </ul>
    <template v-else>
      <ul class="screen-poll__options">
        <li
          v-for="item in poll.items"
          :key="item.id"
          class="screen-poll__option"
          data-testid="screen-poll-option"
        >
          {{ item.name }}
        </li>
      </ul>
      <p class="screen-poll__voters" data-testid="screen-poll-voters">
        {{ $t('pages.poll.voters', poll.voters) }}
      </p>
    </template>
  </section>
</template>

<script lang="ts" setup>
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'

interface Props {
  poll: PollEntry
  isClosed: boolean
}

const props = defineProps<Props>()

// A closed poll shows every count. While they are missing (the poll just closed and the list is not refetched yet) the
// turnout view stays, as bars at zero and no winner would be a wrong result.
const isShowingResult = computed(
  () => props.isClosed && props.poll.items.every((item) => item.votes !== null),
)

const bars = computed(() => {
  const counts = props.poll.items.map((item) => item.votes ?? 0)
  const top = Math.max(0, ...counts)
  return props.poll.items.map((item, index) => ({
    id: item.id,
    name: item.name,
    votes: counts[index],
    // a bar is relative to the winner, so the longest always fills the track
    share: top > 0 ? (counts[index] / top) * 100 : 0,
    // every option with the top count wins a tie, but nobody wins a poll without votes
    isWinner: top > 0 && counts[index] === top,
  }))
})
</script>

<style lang="scss" scoped>
.screen-poll {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4vh;
  height: 100%;
  width: 100%;
}

.screen-poll__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: clamp(1rem, 1.8vw, 2.5rem);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-poll__title {
  margin: 0;
  font-size: clamp(2rem, 5vw, 7rem);
  font-weight: 700;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.screen-poll__options,
.screen-poll__bars {
  display: grid;
  gap: 2.5vh;
  padding: 0;
  margin: 0;
  list-style: none;
}

.screen-poll__option {
  padding-bottom: 1.5vh;
  border-bottom: 1px solid rgb(var(--v-theme-seam));
  font-size: clamp(1.5rem, 3.2vw, 5rem);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.screen-poll__voters {
  margin: 0;
  color: rgb(var(--v-theme-primary));
  font-size: clamp(1.5rem, 3vw, 4.5rem);
  font-weight: 700;
}

.screen-poll-bar__head {
  display: flex;
  align-items: baseline;
  gap: 2vw;
  font-size: clamp(1.5rem, 3.2vw, 5rem);
  font-weight: 600;
}

.screen-poll-bar__name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.screen-poll-bar__winner {
  color: rgb(var(--v-theme-primary));
  font-size: 0.55em;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-poll-bar__votes {
  flex: none;
}

.screen-poll-bar__track {
  height: 2vh;
  margin-top: 1vh;
  background: rgb(var(--v-theme-seam));
}

.screen-poll-bar__fill {
  height: 100%;
  background: rgb(var(--v-theme-dim));
}

.screen-poll-bar--winner .screen-poll-bar__fill {
  background: rgb(var(--v-theme-primary));
}
</style>
