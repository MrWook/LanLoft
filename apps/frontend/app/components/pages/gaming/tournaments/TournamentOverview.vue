<template>
  <VRow>
    <VCol
      v-if="tournament.description"
      cols="12"
      data-testid="tournament-description"
    >
      <LayoutWidget :title="$t('pages.tournaments.overview.description')">
        <template #widget-content>
          <MarkdownView :model-value="tournament.description" />
        </template>
      </LayoutWidget>
    </VCol>

    <VCol cols="12" lg="4" data-testid="tournament-settings">
      <LayoutWidget :title="$t('pages.tournaments.overview.settings')">
        <template #widget-content>
          <ul class="tournament-settings">
            <li v-for="setting in settings" :key="setting.key">
              {{ $t(setting.key, setting.params ?? {}) }}
            </li>
          </ul>
        </template>
      </LayoutWidget>
    </VCol>

    <VCol cols="12" lg="8" data-testid="tournament-rules">
      <LayoutWidget :title="$t('pages.tournaments.overview.rules')">
        <template #widget-content>
          <MarkdownView
            v-if="tournament.rules"
            :model-value="tournament.rules"
          />
          <p v-else class="text-medium-emphasis">
            {{ $t('pages.tournaments.overview.noRules') }}
          </p>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import MarkdownView from '~/components/common/MarkdownView.vue'
import {
  settingsSummary,
  type TournamentLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()

const tournament = computed(() => props.details.tournament)

const settingsKey = 'pages.tournaments.settings'

// What the mode makes of the settings, then the sizes of the teams and of the field. A minimum that is the team size
// is not worth a line, the team size says it already.
const settings = computed<TournamentLabel[]>(() => {
  const {
    mode,
    settings: modeSettings,
    teamSize,
    minTeamSize,
    maxTeams,
  } = tournament.value
  const [teamSizeLabel, ...modeLabels] = settingsSummary(
    mode,
    modeSettings,
    teamSize,
  )
  const minTeamSizeLabels: TournamentLabel[] =
    minTeamSize < teamSize
      ? [{ key: `${settingsKey}.minTeamSize`, params: { n: minTeamSize } }]
      : []
  const maxTeamsLabel: TournamentLabel =
    maxTeams === null
      ? { key: `${settingsKey}.unlimitedTeams` }
      : { key: `${settingsKey}.maxTeams`, params: { n: maxTeams } }
  return [teamSizeLabel, ...minTeamSizeLabels, ...modeLabels, maxTeamsLabel]
})
</script>

<style lang="scss" scoped>
.tournament-settings {
  margin: 0;
  padding-inline-start: 20px;

  li + li {
    margin-top: 4px;
  }
}
</style>
