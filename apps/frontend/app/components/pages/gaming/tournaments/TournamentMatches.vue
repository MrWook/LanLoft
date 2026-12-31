<template>
  <div class="tournament-matches" data-testid="tournament-matches">
    <section
      v-for="section in sections"
      :key="section.key"
      class="tournament-matches__section"
      data-testid="tournament-matches-section"
    >
      <h2 class="tournament-matches__title">
        {{ $t(section.heading.key, section.heading.params ?? {}) }}
      </h2>
      <TournamentBracket
        v-for="bracket in section.brackets"
        :key="bracket.key"
        :matches="bracket.matches"
        :teams="details.teams"
        :advance-count="bracket.advanceCount"
        :own-team-id="details.ownTeamId"
        :title="
          bracket.title
            ? $t(bracket.title.key, bracket.title.params ?? {})
            : undefined
        "
        :match-size="bracket.matchSize"
        :show-round-labels="bracket.showRoundLabels"
        :has-grand-final="bracket.hasGrandFinal"
        @select="$emit('select', $event)"
      />
      <TournamentLeagueTable
        v-if="section.leagueTable"
        :rows="section.leagueTable.rows"
        :teams="details.teams"
        :own-team-id="details.ownTeamId"
        :advance-count="section.leagueTable.advanceCount"
      />
      <TournamentSwissTable
        v-if="section.swissTable"
        :rows="section.swissTable.rows"
        :teams="details.teams"
        :own-team-id="details.ownTeamId"
        :advance-count="section.swissTable.advanceCount"
      />
      <TournamentSwissRounds
        v-if="section.swissRounds"
        :matches="section.swissRounds.matches"
        :teams="details.teams"
        :own-team-id="details.ownTeamId"
        @select="$emit('select', $event)"
      />
      <TournamentLeaderboard
        v-if="section.leaderboard"
        :rows="section.leaderboard.rows"
        :teams="details.teams"
        :rounds="section.leaderboard.rounds"
        :own-team-id="details.ownTeamId"
      />
      <TournamentMatchList
        v-if="section.list"
        :matches="section.list.matches"
        :teams="details.teams"
        :own-team-id="details.ownTeamId"
        :round-key="section.list.roundKey"
        :match-size="section.list.matchSize"
        @select="$emit('select', $event)"
      />
    </section>
  </div>
</template>

<script lang="ts" setup>
import TournamentBracket from '~/components/pages/gaming/tournaments/TournamentBracket.vue'
import TournamentLeaderboard from '~/components/pages/gaming/tournaments/TournamentLeaderboard.vue'
import TournamentLeagueTable from '~/components/pages/gaming/tournaments/TournamentLeagueTable.vue'
import TournamentMatchList from '~/components/pages/gaming/tournaments/TournamentMatchList.vue'
import TournamentSwissRounds from '~/components/pages/gaming/tournaments/TournamentSwissRounds.vue'
import TournamentSwissTable from '~/components/pages/gaming/tournaments/TournamentSwissTable.vue'
import {
  groupName,
  hasGrandFinal,
  placementPlaces,
  roundLabel,
  type TournamentLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import {
  TournamentMatchStage,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// One bracket as TournamentBracket draws it
interface BracketView {
  key: string
  matches: TournamentDetailsMatch[]
  advanceCount: number
  matchSize: number
  title?: TournamentLabel
  // false for a single match, whose column heading would repeat the heading of its section; a grand final followed
  // by its reset names both
  showRoundLabels: boolean
  // the winners bracket of a double elimination, whose last round is the winners final
  hasGrandFinal: boolean
}

// A part of the tab under a level 2 heading: brackets, a table and the matches that go with it
interface MatchSection {
  key: string
  heading: TournamentLabel
  brackets: BracketView[]
  leagueTable?: { rows: TournamentStandingRow[]; advanceCount: number }
  leaderboard?: { rows: TournamentStandingRow[]; rounds: number }
  swissTable?: { rows: TournamentStandingRow[]; advanceCount: number }
  swissRounds?: { matches: TournamentDetailsMatch[] }
  list?: {
    matches: TournamentDetailsMatch[]
    roundKey?: string
    matchSize: number | null
  }
}

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()
defineEmits<{
  select: [match: TournamentDetailsMatch]
}>()

const {
  BRACKET,
  LOSERS,
  GRAND_FINAL,
  THIRD_PLACE,
  PLACEMENT,
  GROUP,
  PLAYOFFS,
  ROUND,
} = TournamentMatchStage

// The stages of a single match, named by the heading of their section
const SINGLE_MATCH_STAGES = [GRAND_FINAL, THIRD_PLACE]

const stageKey = 'pages.tournaments.stages'
const bracketKey = 'pages.tournaments.brackets'

const settings = computed(() => props.details.tournament.settings)

const matchesOf = (stage: TournamentMatchStage) =>
  props.details.matches.filter((match) => match.stage === stage)

const sectionOf = (
  key: string,
  heading: TournamentLabel,
  parts: Partial<Omit<MatchSection, 'key' | 'heading'>> = {},
): MatchSection => ({ key, heading, brackets: [], ...parts })

// The matches of a bracket have as many teams as the settings say and move on as many as they say, which only holds
// for the brackets and the placement brackets: the other stages are 1v1 and one team moves on, as in the engine.
const bracketOf = (
  key: string,
  stage: TournamentMatchStage,
  matches: TournamentDetailsMatch[],
  title?: TournamentLabel,
): BracketView => {
  const isSettingsBracket = stage === BRACKET || stage === PLACEMENT
  return {
    key,
    matches,
    title,
    advanceCount: isSettingsBracket ? settings.value.advancePerMatch : 1,
    matchSize: isSettingsBracket ? (settings.value.matchSize ?? 2) : 2,
    showRoundLabels:
      !SINGLE_MATCH_STAGES.includes(stage) ||
      new Set(matches.map(({ round }) => round)).size > 1,
    hasGrandFinal: stage === BRACKET && hasGrandFinal(props.details.matches),
  }
}

// The section of a stage, none while the stage has no matches
const stageSection = (
  stage: TournamentMatchStage,
  heading: TournamentLabel,
): MatchSection[] => {
  const matches = matchesOf(stage)
  return matches.length === 0
    ? []
    : [
        sectionOf(stage, heading, {
          brackets: [bracketOf(stage, stage, matches)],
        }),
      ]
}

// A placement bracket stores the first place it decides as the group of its matches. It plays for the places up to
// that one plus its teams, less one. The brackets of the better places come first.
const placementBrackets = (): BracketView[] => {
  const byFirstPlace = new Map<number, TournamentDetailsMatch[]>()
  matchesOf(PLACEMENT).forEach((match) => {
    if (match.group !== null) {
      byFirstPlace.set(match.group, [
        ...(byFirstPlace.get(match.group) ?? []),
        match,
      ])
    }
  })

  return [...byFirstPlace.entries()]
    .sort(([first], [second]) => first - second)
    .map(([firstPlace, matches]) => {
      const { from, to } = placementPlaces(firstPlace, matches)
      return bracketOf(
        `${PLACEMENT}-${firstPlace}`,
        PLACEMENT,
        matches,
        roundLabel(PLACEMENT, 1, 1, from, to),
      )
    })
}

const placementSections = (): MatchSection[] => {
  const brackets = placementBrackets()
  return brackets.length === 0
    ? []
    : [sectionOf(PLACEMENT, { key: `${bracketKey}.placement` }, { brackets })]
}

// A table and the matches of every group, the group stage is all there is until the playoffs are drawn
const groupSections = (): MatchSection[] =>
  [...props.details.groups]
    .sort((first, second) => first.group - second.group)
    .map(({ group, standings }) =>
      sectionOf(
        `${GROUP}-${group}`,
        { key: `${stageKey}.group`, params: { name: groupName(group) } },
        {
          // Before the first result the table is in the order of the seeds, which says nothing about who goes through
          leagueTable: {
            rows: standings,
            advanceCount: standings.some(({ played }) => played > 0)
              ? settings.value.advancePerGroup
              : 0,
          },
          list: {
            matches: props.details.matches.filter(
              (match) => match.stage === GROUP && match.group === group,
            ),
            matchSize: 2,
          },
        },
      ),
    )

const roundRobinSections = (): MatchSection[] => [
  sectionOf(
    'table',
    { key: 'pages.tournaments.table.header' },
    { leagueTable: { rows: props.details.standings, advanceCount: 0 } },
  ),
  sectionOf(
    ROUND,
    { key: 'pages.tournaments.tabs.matches' },
    { list: { matches: matchesOf(ROUND), matchSize: 2 } },
  ),
]

// The Swiss table and its rounds, and once the rounds are over the top cut as a bracket of its own. The table marks
// the teams of the top cut from the first result on, before it the order is the seeds'.
const swissSections = (): MatchSection[] => [
  sectionOf(
    'table',
    { key: 'pages.tournaments.table.header' },
    {
      swissTable: {
        rows: props.details.standings,
        advanceCount: props.details.standings.some(({ played }) => played > 0)
          ? settings.value.topCut
          : 0,
      },
    },
  ),
  sectionOf(
    ROUND,
    { key: 'pages.tournaments.tabs.matches' },
    { swissRounds: { matches: matchesOf(ROUND) } },
  ),
  ...stageSection(PLAYOFFS, { key: `${stageKey}.topCut` }),
]

// The teams of a heat are all known when the tournament starts, so a card has a row for each, whatever the setting for
// the size of a heat says: a heat is smaller than that when the teams don't divide evenly.
const ffaSections = (): MatchSection[] => [
  sectionOf(
    'leaderboard',
    { key: 'pages.tournaments.leaderboard.header' },
    {
      leaderboard: {
        rows: props.details.standings,
        // only a Swiss tournament leaves its rounds out
        rounds: settings.value.rounds ?? 0,
      },
    },
  ),
  sectionOf(
    ROUND,
    { key: 'pages.tournaments.tabs.matches' },
    {
      list: {
        matches: matchesOf(ROUND),
        roundKey: `${stageKey}.ffaRound`,
        matchSize: null,
      },
    },
  ),
]

const sections = computed<MatchSection[]>(() => {
  if (props.details.matches.length === 0) {
    return []
  }

  switch (props.details.tournament.mode) {
    case TournamentMode.SINGLE_ELIMINATION:
      return [
        ...stageSection(BRACKET, { key: `${bracketKey}.main` }),
        ...stageSection(THIRD_PLACE, { key: `${stageKey}.thirdPlace` }),
      ]
    case TournamentMode.PLACEMENT_ELIMINATION:
      return [
        ...stageSection(BRACKET, { key: `${bracketKey}.main` }),
        ...placementSections(),
      ]
    case TournamentMode.DOUBLE_ELIMINATION:
      return [
        ...stageSection(BRACKET, { key: `${bracketKey}.winners` }),
        ...stageSection(LOSERS, { key: `${bracketKey}.losers` }),
        ...stageSection(GRAND_FINAL, { key: `${stageKey}.grandFinal` }),
      ]
    case TournamentMode.GROUPS_PLAYOFFS:
      return [
        ...groupSections(),
        ...stageSection(PLAYOFFS, { key: `${stageKey}.playoffs` }),
        ...stageSection(THIRD_PLACE, { key: `${stageKey}.thirdPlace` }),
      ]
    case TournamentMode.ROUND_ROBIN:
      return roundRobinSections()
    case TournamentMode.SWISS:
      return swissSections()
    case TournamentMode.FFA_RANK_POINTS:
    case TournamentMode.FFA_SCORE:
      return ffaSections()
    default:
      return []
  }
})
</script>

<style lang="scss" scoped>
// Every part can shrink below the width of its content, so that only a bracket or a table scrolls sideways and the page
// never does
.tournament-matches {
  display: flex;
  flex-direction: column;
  gap: 32px;
  min-width: 0;
}

.tournament-matches__section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.tournament-matches__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
}
</style>
