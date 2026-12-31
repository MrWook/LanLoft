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
        v-for="item in shownBars"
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
      <li
        v-if="hiddenBars > 0"
        class="screen-poll__more"
        data-testid="screen-poll-more"
      >
        {{ $t('pages.screen.more', { n: hiddenBars }) }}
      </li>
    </ul>
    <template v-else>
      <ul class="screen-poll__options">
        <li
          v-for="item in shownItems"
          :key="item.id"
          class="screen-poll__option"
          data-testid="screen-poll-option"
        >
          {{ item.name }}
        </li>
        <li
          v-if="hiddenItems > 0"
          class="screen-poll__more"
          data-testid="screen-poll-more"
        >
          {{ $t('pages.screen.more', { n: hiddenItems }) }}
        </li>
      </ul>
      <p class="screen-poll__voters" data-testid="screen-poll-voters">
        {{ $t('pages.poll.voters', poll.voters) }}
      </p>
      <p
        v-if="address"
        class="screen-poll__where"
        data-testid="screen-poll-where"
      >
        {{ $t('pages.screen.pollWhere', { address }) }}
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

// A poll takes up to POLL_MAX_ITEMS items, more than these run off the screen. The hall learns how many more there
// are instead, like on the other panels.
const maxItems = 7
const maxBars = 6

const shownItems = computed(() => props.poll.items.slice(0, maxItems))
const hiddenItems = computed(
  () => props.poll.items.length - shownItems.value.length,
)

const bars = computed(() => {
  const counts = props.poll.items.map((item) => item.votes ?? 0)
  const top = Math.max(0, ...counts)
  return (
    props.poll.items
      .map((item, index) => ({
        id: item.id,
        name: item.name,
        votes: counts[index],
        // a bar is relative to the winner, so the longest always fills the track
        share: top > 0 ? (counts[index] / top) * 100 : 0,
        // every option with the top count wins a tie, but nobody wins a poll without votes
        isWinner: top > 0 && counts[index] === top,
      }))
      // The most votes first, so the bars left out are the ones with the fewest. The sort is stable, a tie keeps the
      // order of the poll.
      .sort((first, second) => second.votes - first.votes)
  )
})
const shownBars = computed(() => bars.value.slice(0, maxBars))
const hiddenBars = computed(() => bars.value.length - shownBars.value.length)

// Nobody can tap the screen, so it names the page to vote on. The host is known in the browser only, so the server
// renders no address that the hydrated page would replace.
const address = ref('')
onMounted(() => {
  address.value = `${window.location.host}/general/poll`
})
</script>

<style lang="scss" scoped>
.screen-poll {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 4vh;
  height: 100%;
  width: 100%;
}

.screen-poll__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-poll__title {
  margin: 0;
  font-size: max(2rem, min(5vw, 8.9vh));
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
  font-size: max(1.5rem, min(3.2vw, 5.7vh));
  font-weight: 600;
  overflow-wrap: anywhere;
}

.screen-poll__more {
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
}

.screen-poll__where {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
}

.screen-poll__voters {
  margin: 0;
  color: rgb(var(--v-theme-primary));
  font-size: max(1.5rem, min(3vw, 5.3vh));
  font-weight: 700;
}

.screen-poll-bar__head {
  display: flex;
  align-items: baseline;
  gap: 2vw;
  font-size: max(1.5rem, min(3.2vw, 5.7vh));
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
