<template>
  <div class="overlay-standings" data-testid="overlay-standings">
    <TournamentStandings :details="details" compact />
  </div>
</template>

<script lang="ts" setup>
import TournamentStandings from '~/components/pages/gaming/tournaments/TournamentStandings.vue'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

interface Props {
  details: TournamentDetails
}

defineProps<Props>()
</script>

<style lang="scss" scoped>
.overlay-standings {
  display: inline-block;
  min-width: 420px;
}
</style>
