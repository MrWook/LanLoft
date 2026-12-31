<template>
  <div
    class="tournament-bracket"
    :class="{ 'tournament-bracket--compact': compact }"
    data-testid="tournament-bracket"
  >
    <h3
      v-if="title"
      class="tournament-bracket__title"
      data-testid="tournament-bracket-title"
    >
      {{ title }}
    </h3>
    <div
      ref="scroll"
      class="tournament-bracket__scroll"
      :class="{
        'tournament-bracket__scroll--cut-start': cut.isAtStart,
        'tournament-bracket__scroll--cut-end': cut.isAtEnd,
      }"
      data-testid="tournament-bracket-scroll"
      @scroll.passive="updateCut"
    >
      <div class="tournament-bracket__rounds">
        <div
          v-for="column in columns"
          :key="column.round"
          class="tournament-bracket__round"
          data-testid="tournament-bracket-round"
        >
          <component
            :is="columnHeading"
            v-if="showRoundLabels"
            class="tournament-bracket__round-label"
            data-testid="tournament-bracket-round-label"
          >
            {{ $t(column.label.key, column.label.params ?? {}) }}
          </component>
          <div class="tournament-bracket__slots">
            <div
              v-for="slot in column.slots"
              :key="slot.match.id"
              class="tournament-bracket__slot"
              :data-match-id="slot.match.id"
              data-testid="tournament-bracket-slot"
            >
              <template v-if="!slot.isEmpty">
                <span
                  v-if="slot.hasLineIn"
                  class="tournament-bracket__line tournament-bracket__line--in"
                  aria-hidden="true"
                  data-testid="tournament-bracket-in"
                />
                <TournamentMatchCard
                  :match="slot.match"
                  :teams="teams"
                  :advance-count="advanceCount"
                  :own-team-id="ownTeamId"
                  :match-size="matchSize"
                  @select="$emit('select', $event)"
                />
                <span
                  v-if="slot.hasLineOut"
                  class="tournament-bracket__line tournament-bracket__line--out"
                  aria-hidden="true"
                  data-testid="tournament-bracket-out"
                />
                <span
                  v-if="slot.join !== null"
                  class="tournament-bracket__join"
                  :class="`tournament-bracket__join--${slot.join}`"
                  aria-hidden="true"
                  data-testid="tournament-bracket-join"
                />
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useResizeObserver } from '@vueuse/core'
import TournamentMatchCard from '~/components/pages/gaming/tournaments/TournamentMatchCard.vue'
import { bracketColumnLabel } from '~/components/pages/gaming/tournaments/tournamentLabels'
import type {
  TournamentDetailsMatch,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

type Join = 'first' | 'middle' | 'last'

interface BracketSlot {
  match: TournamentDetailsMatch
  // a bye without any team only keeps the place of its row
  isEmpty: boolean
  hasLineIn: boolean
  hasLineOut: boolean
  join: Join | null
}

interface Props {
  // the matches of one bracket: the same stage and group
  matches: TournamentDetailsMatch[]
  teams: TournamentDetailsTeam[]
  advanceCount: number
  ownTeamId: number | null
  // the places the bracket plays for, a placement bracket's rounds don't repeat them
  title?: string
  // how many teams a match of the bracket has
  matchSize?: number
  // The heading of a column, e.g. "Final". A bracket of a single match under a heading of the same name leaves it out.
  showRoundLabels?: boolean
  // a grand final follows the bracket, so its last round is the winners final
  hasGrandFinal?: boolean
  // for the stream: no scrolling and tighter spacing, the bracket is as wide as its rounds
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: undefined,
  matchSize: 2,
  showRoundLabels: true,
  hasGrandFinal: false,
  compact: false,
})
defineEmits<{
  select: [match: TournamentDetailsMatch]
}>()

// On a phone the bracket is wider than the screen. A fade at a cut edge tells that it scrolls sideways, and the bracket
// starts at the own team's match instead of the first round.
const scrollElement = useTemplateRef<HTMLElement>('scroll')
const cut = reactive({ isAtStart: false, isAtEnd: false })
const updateCut = () => {
  const element = scrollElement.value
  if (!element) {
    return
  }
  // a pixel of rounding is no cut
  cut.isAtStart = element.scrollLeft > 1
  cut.isAtEnd =
    element.scrollLeft + element.clientWidth < element.scrollWidth - 1
}
useResizeObserver(scrollElement, updateCut)
watch(() => props.matches, updateCut, { flush: 'post' })

// The match of the own team that concerns it now: the earliest one still to play, else the last one it played
const ownMatchId = computed(() => {
  const ownMatches = props.matches
    .filter(
      (match) =>
        !match.isBye &&
        match.teams.some(({ teamId }) => teamId === props.ownTeamId),
    )
    .sort((a, b) => a.round - b.round)
  const open = ownMatches.find(
    ({ status }) => status !== TournamentMatchStatus.DONE,
  )
  return (open ?? ownMatches.at(-1))?.id ?? null
})

// Only once, a live update does not move the bracket away from where the attendee scrolled it to. Only sideways, the
// page keeps its place.
onMounted(() => {
  const element = scrollElement.value
  const slot =
    ownMatchId.value === null
      ? null
      : element?.querySelector(`[data-match-id="${ownMatchId.value}"]`)
  if (element && slot instanceof HTMLElement) {
    const isCut = slot.offsetLeft + slot.offsetWidth > element.clientWidth
    if (isCut) {
      element.scrollLeft = slot.offsetLeft
    }
  }
  updateCut()
})

// The title is an h3, the columns come below it. Without a title they are the h3s themselves.
const columnHeading = computed(() => (props.title ? 'h4' : 'h3'))

const joinOf = (index: number, count: number): Join | null => {
  if (count === 1) {
    return null
  }
  if (index === 0) {
    return 'first'
  }
  return index === count - 1 ? 'last' : 'middle'
}

// A column holds its matches top to bottom. The matches that feed the same next match sit next to each other and are
// joined by a vertical line from the middle of the first to the middle of the last one. A match that is alone in feeding
// its next match gets a straight line. Matches that lead out of the bracket (to a grand final, a third place match or
// the losers bracket) have no line.
const columns = computed(() => {
  const ids = new Set(props.matches.map(({ id }) => id))
  const rounds = [...new Set(props.matches.map(({ round }) => round))].sort(
    (a, b) => a - b,
  )
  const roundCount = rounds.at(-1) ?? 0

  const isLinked = (match: TournamentDetailsMatch) =>
    match.nextMatchId !== null && ids.has(match.nextMatchId)

  const columnsWithoutLineIn = rounds.map((round) => {
    const matches = props.matches
      .filter((match) => match.round === round)
      .sort((a, b) => a.position - b.position)

    const feedingTheSame: TournamentDetailsMatch[][] = []
    matches.forEach((match) => {
      const previous = feedingTheSame.at(-1)
      if (
        previous &&
        isLinked(match) &&
        previous[0].nextMatchId === match.nextMatchId
      ) {
        previous.push(match)
      } else {
        feedingTheSame.push([match])
      }
    })

    return {
      round,
      label: bracketColumnLabel(matches[0], roundCount, props.hasGrandFinal),
      slots: feedingTheSame.flatMap((group) =>
        group.map((match, index): BracketSlot => {
          const isEmpty = match.isBye && match.teams.length === 0
          const hasLineOut = isLinked(match) && !isEmpty
          return {
            match,
            isEmpty,
            hasLineIn: false,
            hasLineOut,
            join: hasLineOut ? joinOf(index, group.length) : null,
          }
        }),
      ),
    }
  })

  // A match has a line in where a line leads to it
  const reached = new Set(
    columnsWithoutLineIn.flatMap(({ slots }) =>
      slots
        .filter(({ hasLineOut }) => hasLineOut)
        .map(({ match }) => match.nextMatchId),
    ),
  )

  return columnsWithoutLineIn.map((column) => ({
    ...column,
    slots: column.slots.map((slot) => ({
      ...slot,
      hasLineIn: reached.has(slot.match.id),
    })),
  }))
})
</script>

<style lang="scss" scoped>
// The width of a TournamentMatchCard, a slot adds the space for the lines to both sides
$card-width: 220px;
$line-gap: 16px;
$line-width: 2px;
$line-color: rgba(var(--v-theme-on-surface), 0.38);

.tournament-bracket {
  min-width: 0;
  max-width: 100%;
}

.tournament-bracket__title {
  margin: 0 0 8px;
  font-size: 1.125rem;
  font-weight: 600;
}

// Only the bracket scrolls sideways, not the page. It is the offset parent of its slots, so their offsetLeft is the
// place to scroll to.
.tournament-bracket__scroll {
  --fade-start: 0px;
  --fade-end: 0px;

  position: relative;
  padding-bottom: 8px;
  overflow-x: auto;
}

.tournament-bracket__scroll--cut-start {
  --fade-start: 32px;
}

.tournament-bracket__scroll--cut-end {
  --fade-end: 32px;
}

.tournament-bracket__scroll--cut-start,
.tournament-bracket__scroll--cut-end {
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 var(--fade-start),
    #000 calc(100% - var(--fade-end)),
    transparent
  );
}

// The columns are as high as the highest one, their slots split that height equally
.tournament-bracket__rounds {
  display: flex;
  align-items: stretch;
  width: max-content;
}

.tournament-bracket__round {
  display: flex;
  flex: none;
  flex-direction: column;
  width: $card-width + 2 * $line-gap;
}

.tournament-bracket__round-label {
  flex: none;
  margin: 0;
  padding: 0 $line-gap 8px;
  overflow: hidden;
  font-size: 0.875rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// The rows are equally high, so the card of a match is centred at the same height whatever its size, and the
// next column's slots, which span the same height in fewer rows, are centred between the ones that feed them
.tournament-bracket__slots {
  display: grid;
  flex: 1 1 auto;
  grid-auto-rows: 1fr;
}

.tournament-bracket__slot {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px $line-gap;
}

// An overlay has no pointer to scroll with, so the rounds are all in view and the cards sit closer
.tournament-bracket--compact {
  .tournament-bracket__scroll {
    padding-bottom: 0;
    overflow: visible;
  }

  .tournament-bracket__slot {
    padding-block: 3px;
  }

  .tournament-bracket__round-label {
    padding-bottom: 4px;
    font-size: 0.75rem;
  }
}

.tournament-bracket__line {
  position: absolute;
  top: calc(50% - #{$line-width * 0.5});
  width: $line-gap;
  height: $line-width;
  background: $line-color;
}

.tournament-bracket__line--in {
  left: 0;
}

.tournament-bracket__line--out {
  right: 0;
}

// A part of the vertical line to the right of the card, it overlaps the next part to leave no gap
.tournament-bracket__join {
  position: absolute;
  right: 0;
  width: $line-width;
  background: $line-color;
}

.tournament-bracket__join--first {
  top: calc(50% - #{$line-width * 0.5});
  bottom: -1px;
}

.tournament-bracket__join--middle {
  top: -1px;
  bottom: -1px;
}

.tournament-bracket__join--last {
  top: -1px;
  bottom: calc(50% - #{$line-width * 0.5});
}
</style>
