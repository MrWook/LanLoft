<template>
  <LayoutWidget class="tournament-card" data-testid="tournament-card">
    <template #widget-header-text>
      <VToolbarTitle data-testid="widget-header-text">
        <h2 class="widget-title">
          <!-- a link, so the keyboard reaches it, its click area covers the whole card -->
          <NuxtLink
            :to="`/gaming/tournaments/${tournament.id}`"
            class="tournament-card__link"
          >
            {{ tournament.name }}
          </NuxtLink>
        </h2>
      </VToolbarTitle>
    </template>
    <template #widget-header-action>
      <VChip
        :color="statusColor"
        size="small"
        variant="tonal"
        class="mr-4"
        data-testid="tournament-status"
      >
        {{ $t(`pages.tournaments.statuses.${tournament.status}`) }}
      </VChip>
    </template>
    <template #widget-content>
      <!-- the name next to it describes the box art -->
      <ImageWithFallback
        v-if="tournament.gameEtiId"
        :src="getGameImage($config.public.imageUrl, tournament.gameEtiId)"
        alt=""
        cover
        height="140"
        class="mb-3"
        data-testid="tournament-cover"
      />
      <div
        v-if="tournament.gameName"
        class="tournament-card__line"
        data-testid="tournament-game"
      >
        <VIcon :icon="mdiGamepadVariantOutline" size="small" />
        <span>{{ tournament.gameName }}</span>
      </div>
      <div
        class="tournament-card__line text-medium-emphasis"
        data-testid="tournament-mode"
      >
        <VIcon :icon="mdiTournament" size="small" />
        <span>{{ $t(`pages.tournaments.modes.${tournament.mode}`) }}</span>
      </div>
      <div
        class="tournament-card__line text-medium-emphasis"
        data-testid="tournament-starts-at"
      >
        <VIcon :icon="mdiClockOutline" size="small" />
        <time :datetime="tournament.startsAt">
          {{ $d(new Date(tournament.startsAt), 'dateDayTime') }}
        </time>
      </div>
      <div class="tournament-card__line text-medium-emphasis">
        <VIcon :icon="mdiAccountGroupOutline" size="small" />
        <!-- the count of the teams and, when the tournament has a limit, how many fit -->
        <span data-testid="tournament-teams">
          <template v-if="tournament.maxTeams === null">
            {{ $t('pages.tournaments.teamCount', { n: tournament.teamCount }) }}
          </template>
          <template v-else>
            {{
              $t('pages.tournaments.teamCountMax', {
                n: tournament.teamCount,
                max: tournament.maxTeams,
              })
            }}
          </template>
        </span>
        <span
          class="tournament-card__team-size"
          data-testid="tournament-team-size"
        >
          {{ $t(teamSizeLabel.key, teamSizeLabel.params ?? {}) }}
        </span>
      </div>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import {
  mdiAccountGroupOutline,
  mdiClockOutline,
  mdiGamepadVariantOutline,
  mdiTournament,
} from '@mdi/js'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import getGameImage from '~/utils/getGameImage'
import {
  tournamentStatusColors,
  type TournamentLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import { type TournamentListEntry } from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'

interface Props {
  tournament: TournamentListEntry
}

const props = defineProps<Props>()

const $config = useRuntimeConfig()

const statusColor = computed(
  () => tournamentStatusColors[props.tournament.status],
)

// One team against the other, e.g. 5v5. With more teams in a match, e.g. a race, the players of a team.
const teamSizeLabel = computed<TournamentLabel>(() => {
  const { teamSize, matchSize } = props.tournament
  if (matchSize === 2) {
    return { key: 'pages.tournaments.teamSize', params: { size: teamSize } }
  }
  return teamSize === 1
    ? { key: 'pages.tournaments.solo' }
    : { key: 'pages.tournaments.perTeam', params: { size: teamSize } }
})
</script>

<style lang="scss" scoped>
.tournament-card {
  position: relative;

  // Long names wrap onto a second line instead of being cut off. VToolbar sets the height
  // of its content inline, so it only grows with the name through !important.
  :deep(.v-toolbar__content) {
    height: auto !important;
    min-height: 56px;
  }

  :deep(.v-toolbar-title__placeholder) {
    white-space: normal;
  }

  :deep(.widget-title) {
    margin-block: 12px;
  }
}

.tournament-card__link {
  color: inherit;
  text-decoration: none;

  // stretched over the card, so a click anywhere on it opens the tournament
  &::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  &:hover {
    text-decoration: underline;
  }
}

.tournament-card__line {
  display: flex;
  align-items: center;
  column-gap: 8px;
  margin-top: 4px;
}

.tournament-card__team-size {
  margin-left: auto;
}
</style>
