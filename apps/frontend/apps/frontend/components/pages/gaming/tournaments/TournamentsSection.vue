<template>
  <!-- nothing while no running tournament has a match to show, so the home page doesn't head an empty section -->
  <VRow v-if="groups.length" data-testid="tournaments-section">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="tournaments"
        :title="$t('pages.tournaments.home.header')"
        :show-more-link="showMoreLink"
        is-section
      />
    </VCol>
    <VCol cols="12">
      <LayoutWidgetGrid class="tournaments-grid">
        <LayoutWidget
          v-for="group in groups"
          :key="group.name"
          :data-testid="`tournaments-${group.name}`"
          class="tournaments-grid__card"
        >
          <template #widget-header-text>
            <VToolbarTitle data-testid="widget-header-text">
              <!-- one level below the heading of the section -->
              <h3 class="widget-title">
                {{ $t(`pages.tournaments.home.${group.name}`) }}
              </h3>
            </VToolbarTitle>
          </template>
          <template #widget-content>
            <ul class="tournament-matches">
              <li
                v-for="match in group.matches"
                :key="match.key"
                class="tournament-matches__entry"
              >
                <!-- a link as a whole, so the keyboard reaches the match and one click opens its tournament -->
                <NuxtLink
                  :to="match.link"
                  class="tournament-match"
                  data-testid="tournaments-match"
                >
                  <span class="tournament-match__title">
                    <span class="tournament-match__tournament">
                      {{ match.tournamentName }}
                    </span>
                    <span class="text-medium-emphasis">
                      {{ $t(match.round.key, match.round.params ?? {}) }}
                    </span>
                  </span>
                  <span
                    v-if="match.teams"
                    class="tournament-match__teams"
                    data-testid="tournaments-match-teams"
                  >
                    {{
                      group.isOwn
                        ? $t('pages.tournaments.home.against', {
                            names: match.teams,
                          })
                        : match.teams
                    }}
                  </span>
                  <span class="tournament-match__footer">
                    <VChip
                      :color="match.statusColor"
                      size="x-small"
                      variant="tonal"
                      data-testid="tournaments-match-status"
                    >
                      {{
                        $t(`pages.tournaments.matchStatuses.${match.status}`)
                      }}
                    </VChip>
                    <span
                      v-if="match.server"
                      class="tournament-match__server"
                      data-testid="tournaments-match-server"
                    >
                      {{
                        $t('pages.tournaments.home.server', {
                          address: match.server,
                        })
                      }}
                    </span>
                  </span>
                </NuxtLink>
              </li>
            </ul>
          </template>
        </LayoutWidget>
      </LayoutWidgetGrid>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import {
  matchStatusColors,
  summaryRoundLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'
import {
  type CurrentTournamentsPayloadSchema,
  type TournamentMatchSummary,
} from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface Props {
  showMoreLink?: string
}

withDefaults(defineProps<Props>(), {
  showMoreLink: '',
})

const $tournaments = useTournaments()
const { data, refresh } = await useAsyncData('tournaments-current', () => {
  return $tournaments.apiCurrent()
})
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, refresh)

// useApiCall resolves null when a request fails, e.g. while the backend restarts. Only the first load shows nothing
// then: keep the matches shown when a reload fails, so that one failed request neither hides the section nor claims
// that the matches are over. Watching the data covers the ones the server delivered as well, which the browser does
// not load itself while hydrating.
const payload = ref<CurrentTournamentsPayloadSchema>({
  ownMatches: [],
  liveMatches: [],
})
watch(
  data,
  (newData) => {
    if (!newData) {
      return
    }
    payload.value = newData
  },
  { immediate: true },
)

// the own matches come with the login
const { user } = useUser()
watch(
  () => user.value.userId,
  () => {
    // the next match is the one of the user who was logged in, a failed reload must not keep showing it
    payload.value = { ...payload.value, ownMatches: [] }
    void refresh()
  },
)

// Who plays: the opponents of the user in their own matches, everyone in a live match
const OPPONENT_SEPARATOR = ', '
const TEAM_SEPARATOR = ' – '

const toEntry = (match: TournamentMatchSummary, isOwn: boolean) => {
  const names = match.teams
    .filter((team) => !isOwn || !team.isOwn)
    .map((team) => team.name)
  return {
    key: `${match.tournamentId}-${match.matchId}`,
    link: `/gaming/tournaments/${match.tournamentId}?tab=matches`,
    tournamentName: match.tournamentName,
    round: summaryRoundLabel(match),
    // empty while the opponent of a match that waits for an earlier one is not known yet
    teams: names.join(isOwn ? OPPONENT_SEPARATOR : TEAM_SEPARATOR),
    status: match.status,
    statusColor: matchStatusColors[match.status],
    server: match.server,
  }
}

// The groups without a match are left out
const groups = computed(() =>
  [
    {
      name: 'ownMatches',
      isOwn: true,
      matches: payload.value.ownMatches.map((match) => toEntry(match, true)),
    },
    {
      name: 'liveMatches',
      isOwn: false,
      matches: payload.value.liveMatches.map((match) => toEntry(match, false)),
    },
  ].filter((group) => group.matches.length > 0),
)
</script>

<style lang="scss" scoped>
// a card is as tall as its matches, not as the card next to it: the grid doesn't stretch it, and the scoped class
// outweighs the height of 100% that LayoutWidget gives every widget
.tournaments-grid {
  align-items: start;
}

.tournaments-grid__card {
  height: auto;
}

.tournament-matches {
  padding: 0;
  margin: 0;
  list-style: none;
}

.tournament-matches__entry + .tournament-matches__entry {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.tournament-match {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: inherit;
  text-decoration: none;

  &:hover .tournament-match__tournament {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 4px;
    border-radius: 4px;
  }
}

.tournament-match__title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 8px;
}

.tournament-match__tournament {
  font-weight: 600;
}

.tournament-match__teams {
  overflow-wrap: anywhere;
}

.tournament-match__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.tournament-match__server {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  overflow-wrap: anywhere;
}
</style>
