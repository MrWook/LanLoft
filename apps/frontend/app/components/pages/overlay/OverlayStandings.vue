<template>
  <div class="overlay-standings" data-testid="overlay-standings">
    <TournamentStandings :details="broadcastDetails" compact />
  </div>
</template>

<script lang="ts" setup>
import TournamentStandings from '~/components/pages/gaming/tournaments/TournamentStandings.vue'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()

// The stream shows every team alike, whoever is logged in on the streaming PC, the same as the bracket overlay
const broadcastDetails = computed(() => ({ ...props.details, ownTeamId: null }))
</script>

<style lang="scss" scoped>
.overlay-standings {
  display: inline-block;
  min-width: 420px;
}
</style>
