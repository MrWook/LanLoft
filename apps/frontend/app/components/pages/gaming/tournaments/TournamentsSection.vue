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
                    {{ match.teams }}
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
                <!-- Beside the link, as a button inside it would open the tournament as well. -->
                <CopyToClipboard
                  v-if="match.server"
                  :model-value="match.server"
                  :label="$t('pages.tournaments.home.copyServer')"
                  class="tournament-matches__copy"
                />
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
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import {
  matchStatusColors,
  summaryRoundLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import type {
  CurrentTournamentsPayloadSchema,
  TournamentMatchSummary,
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

// a failed reload keeps the matches shown, so that it neither hides the section nor claims that the matches are over
const payload = useLastLoaded<CurrentTournamentsPayloadSchema>(data, {
  ownMatches: [],
  liveMatches: [],
})

// Who plays: everyone in a live match
const TEAM_SEPARATOR = ' – '

const toEntry = (match: TournamentMatchSummary) => {
  return {
    key: `${match.tournamentId}-${match.matchId}`,
    link: `/gaming/tournaments/${match.tournamentId}?tab=matches`,
    tournamentName: match.tournamentName,
    round: summaryRoundLabel(match),
    teams: match.teams.map((team) => team.name).join(TEAM_SEPARATOR),
    status: match.status,
    statusColor: matchStatusColors[match.status],
    server: match.server,
  }
}

// The own next matches are shown in the block of the viewer's weekend, so only the live matches are left
const groups = computed(() =>
  [
    {
      name: 'liveMatches',
      matches: payload.value.liveMatches.map(toEntry),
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

.tournament-matches__entry {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.tournament-matches__entry + .tournament-matches__entry {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.tournament-match {
  display: flex;
  flex: 1;
  min-width: 0;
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
