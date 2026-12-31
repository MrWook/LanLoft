<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.tournaments.admin.seeds')"
    @save="onSave"
  >
    <template #default>
      <p class="text-body-2 text-medium-emphasis mb-2">
        {{ $t('pages.tournaments.admin.seedsHint') }}
      </p>
      <VBtn
        :prepend-icon="mdiShuffleVariant"
        variant="tonal"
        class="mb-2"
        data-testid="seeds-shuffle"
        @click="shuffle"
      >
        {{ $t('pages.tournaments.admin.shuffle') }}
      </VBtn>
      <ol class="seeds-list">
        <li
          v-for="(team, index) in order"
          :key="team.id"
          class="seeds-list__row"
          data-testid="seed-row"
        >
          <span class="seeds-list__position" data-testid="seed-position">
            {{ index + 1 }}
          </span>
          <span class="seeds-list__name" data-testid="seed-name">
            {{ team.name }}
          </span>
          <VBtn
            :icon="mdiArrowUp"
            :aria-label="$t('pages.tournaments.admin.moveUp')"
            :title="$t('pages.tournaments.admin.moveUp')"
            :disabled="index === 0"
            density="compact"
            variant="plain"
            @click="move(index, -1)"
          />
          <VBtn
            :icon="mdiArrowDown"
            :aria-label="$t('pages.tournaments.admin.moveDown')"
            :title="$t('pages.tournaments.admin.moveDown')"
            :disabled="index === order.length - 1"
            density="compact"
            variant="plain"
            @click="move(index, 1)"
          />
        </li>
      </ol>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiArrowDown, mdiArrowUp, mdiShuffleVariant } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import { sortTeamsBySeed } from '~/components/pages/gaming/tournaments/tournamentTeamOrder'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { type TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

// An admin puts the teams in the order of their seeds: the strongest on top
interface Props {
  modelValue: boolean
  tournamentId: number
  teams: TournamentDetailsTeam[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $tournaments = useTournaments()

// The seeded teams by their seeds, then the others by name
const order = ref<TournamentDetailsTeam[]>(sortTeamsBySeed(props.teams))

watch(isDialogOpen, (isOpen) => {
  // whatever was left in the list when the dialog closed is not what the teams have
  if (isOpen) {
    order.value = sortTeamsBySeed(props.teams)
  }
})
watch(
  () => props.teams,
  (teams) => {
    if (!isDialogOpen.value) {
      order.value = sortTeamsBySeed(teams)
      return
    }
    // The teams of a page that keeps up to date change under an open dialog, which must not undo the moves: the teams
    // that are gone leave the list, the ones that joined are added at its end
    const current = new Map(teams.map((team) => [team.id, team]))
    const kept = order.value
      .filter((team) => current.has(team.id))
      .map((team) => current.get(team.id)!)
    const added = teams.filter(
      (team) => !order.value.some((listed) => listed.id === team.id),
    )
    order.value = [...kept, ...sortTeamsBySeed(added)]
  },
)

const move = (index: number, step: -1 | 1) => {
  const target = index + step
  const moved = [...order.value]
  ;[moved[index], moved[target]] = [moved[target], moved[index]]
  order.value = moved
}

// Fisher-Yates
const shuffle = () => {
  const shuffled = [...order.value]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]]
  }
  order.value = shuffled
}

const onSave = async () => {
  const success = await $tournaments.apiSetSeeds(
    props.tournamentId,
    order.value.map((team) => team.id),
  )
  if (success) {
    $emit('save')
    isDialogOpen.value = false
  }
}
</script>

<style lang="scss" scoped>
.seeds-list {
  max-height: 50vh;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.seeds-list__row {
  display: flex;
  align-items: center;
  column-gap: 8px;
  min-height: 40px;
}

.seeds-list__position {
  flex: 0 0 2em;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.seeds-list__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
