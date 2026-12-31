<template>
  <section class="screen-tournaments">
    <h2 class="screen-tournaments__label">
      {{ $t('pages.screen.tournaments') }}
    </h2>
    <ul class="screen-tournaments__list">
      <li
        v-for="match in shown"
        :key="match.key"
        class="screen-match"
        data-testid="screen-tournaments-match"
      >
        <p class="screen-match__title">
          <span class="screen-match__tournament">
            {{ match.tournamentName }}
          </span>
          <span class="screen-match__round">
            {{ $t(match.round.key, match.round.params ?? {}) }}
          </span>
        </p>
        <!-- a heat of more than two teams is a list, not a pairing, and smaller so it fits -->
        <p
          v-if="match.teams.length > 2"
          class="screen-match__teams screen-match__teams--heat"
          data-testid="screen-tournaments-heat"
        >
          {{ match.teams.join(', ') }}
        </p>
        <p v-else-if="match.teams.length" class="screen-match__teams">
          <template v-for="(name, index) in match.teams" :key="index">
            <span v-if="index > 0" class="screen-match__versus">–</span>
            <span>{{ name }}</span>
          </template>
        </p>
        <p v-if="match.server" class="screen-match__server">
          {{ $t('pages.screen.server', { address: match.server }) }}
        </p>
      </li>
      <li
        v-if="hidden > 0"
        class="screen-tournaments__more"
        data-testid="screen-tournaments-more"
      >
        {{ $t('pages.screen.more', { n: hidden }) }}
      </li>
    </ul>
  </section>
</template>

<script lang="ts" setup>
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import { summaryRoundLabel } from '~/components/pages/gaming/tournaments/tournamentLabels'

interface Props {
  // the matches that are being played in the running tournaments
  matches: TournamentMatchSummary[]
}

const props = defineProps<Props>()

const entries = computed(() =>
  props.matches.map((match) => ({
    key: `${match.tournamentId}-${match.matchId}`,
    tournamentName: match.tournamentName,
    round: summaryRoundLabel(match),
    // empty while the opponents of a match that waits for an earlier one are not known yet
    teams: match.teams.map((team) => team.name),
    server: match.server,
  })),
)

// more than this would run off the screen, the hall learns how many more there are instead
const maxMatches = 4
const shown = computed(() => entries.value.slice(0, maxMatches))
const hidden = computed(() => entries.value.length - shown.value.length)
</script>

<style lang="scss" scoped>
.screen-tournaments {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 4vh;
  height: 100%;
}

.screen-tournaments__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-tournaments__list {
  display: grid;
  gap: 3vh;
  padding: 0;
  margin: 0;
  list-style: none;
}

.screen-match {
  padding-left: 1.5vw;
  border-left: 0.4vw solid rgb(var(--v-theme-success));

  p {
    margin: 0;
  }
}

.screen-match__title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 1em;
  font-size: max(1rem, min(2vw, 3.6vh));
}

.screen-match__tournament {
  font-weight: 600;
}

.screen-match__round,
.screen-match__server {
  color: rgb(var(--v-theme-dim));
}

.screen-match__teams {
  font-size: max(1.5rem, min(3.6vw, 6.4vh));
  font-weight: 700;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.screen-match__teams--heat {
  font-size: max(1.25rem, min(2.6vw, 4.6vh));
}

.screen-tournaments__more {
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
}

.screen-match__versus {
  margin: 0 0.4em;
  color: rgb(var(--v-theme-primary));
}

.screen-match__server {
  font-size: max(0.9rem, min(1.6vw, 2.8vh));
}
</style>
