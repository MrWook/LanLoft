<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.tournaments.admin.seeds')"
    :is-loading="isSaving"
    @save="onSave"
  >
    <template #default>
      <p class="text-body-2 text-medium-emphasis mb-2">
        {{ $t('pages.tournaments.admin.seedsHint') }}
      </p>
      <VBtn
        :prepend-icon="mdiShuffleVariant"
        variant="tonal"
        class="mb-4"
        data-testid="seeds-shuffle"
        @click="shuffle"
      >
        {{ $t('pages.tournaments.admin.shuffle') }}
      </VBtn>
      <section class="mb-4" data-testid="seeds-seeded">
        <h3 class="text-subtitle-2 mb-1">
          {{ $t('pages.tournaments.admin.seeded') }}
        </h3>
        <ol v-if="seeded.length" class="seeds-list">
          <li
            v-for="(team, index) in seeded"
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
              :disabled="index === seeded.length - 1"
              density="compact"
              variant="plain"
              @click="move(index, 1)"
            />
            <VBtn
              :icon="mdiMinus"
              :aria-label="$t('pages.tournaments.admin.removeSeed')"
              :title="$t('pages.tournaments.admin.removeSeed')"
              density="compact"
              variant="plain"
              @click="removeSeed(team.id)"
            />
          </li>
        </ol>
        <p v-else class="text-body-2 text-medium-emphasis">
          {{ $t('pages.tournaments.admin.noSeeded') }}
        </p>
      </section>
      <section data-testid="seeds-unseeded">
        <h3 class="text-subtitle-2 mb-1">
          {{ $t('pages.tournaments.admin.unseeded') }}
        </h3>
        <ul v-if="unseeded.length" class="seeds-list">
          <li
            v-for="team in unseeded"
            :key="team.id"
            class="seeds-list__row"
            data-testid="seed-row"
          >
            <span class="seeds-list__position" />
            <span class="seeds-list__name" data-testid="seed-name">
              {{ team.name }}
            </span>
            <VBtn
              :icon="mdiPlus"
              :aria-label="$t('pages.tournaments.admin.addSeed')"
              :title="$t('pages.tournaments.admin.addSeed')"
              density="compact"
              variant="plain"
              @click="addSeed(team.id)"
            />
          </li>
        </ul>
        <p v-else class="text-body-2 text-medium-emphasis">
          {{ $t('pages.tournaments.admin.noUnseeded') }}
        </p>
      </section>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiMinus,
  mdiPlus,
  mdiShuffleVariant,
} from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import { sortTeamsBySeed } from '~/components/pages/gaming/tournaments/tournamentTeamOrder'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

// An admin puts the teams that get a seed in order, the strongest on top. The start draws the others at random.
interface Props {
  modelValue: boolean
  tournamentId: number
  teams: TournamentDetailsTeam[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $tournaments = useTournaments()

// The ids of the seeded teams by their seeds
const seededIdsOf = (teams: TournamentDetailsTeam[]) =>
  sortTeamsBySeed(teams.filter((team) => team.seed !== null)).map(
    (team) => team.id,
  )

const seededIds = ref<number[]>(seededIdsOf(props.teams))

const seeded = computed(() => {
  const teamsById = new Map(props.teams.map((team) => [team.id, team]))
  return seededIds.value.flatMap((id) => teamsById.get(id) ?? [])
})
// Every team without a seed in the dialog, by name
const unseeded = computed(() =>
  props.teams
    .filter((team) => !seededIds.value.includes(team.id))
    .sort(
      (first, second) =>
        first.name.localeCompare(second.name) || first.id - second.id,
    ),
)

watch(isDialogOpen, (isOpen) => {
  // whatever was left in the lists when the dialog closed is not what the teams have
  if (isOpen) {
    seededIds.value = seededIdsOf(props.teams)
  }
})
watch(
  () => props.teams,
  (teams) => {
    if (!isDialogOpen.value) {
      seededIds.value = seededIdsOf(teams)
      return
    }
    // The teams of a page that keeps up to date change under an open dialog, which must not undo the changes: the
    // teams that are gone leave the seeded ones, the ones that joined are among the unseeded ones
    seededIds.value = seededIds.value.filter((id) =>
      teams.some((team) => team.id === id),
    )
  },
)

const move = (index: number, step: -1 | 1) => {
  const target = index + step
  const moved = [...seededIds.value]
  ;[moved[index], moved[target]] = [moved[target], moved[index]]
  seededIds.value = moved
}

const addSeed = (id: number) => {
  seededIds.value = [...seededIds.value, id]
}

const removeSeed = (id: number) => {
  seededIds.value = seededIds.value.filter((seededId) => seededId !== id)
}

// A random seed for every team, Fisher-Yates over the seeded ones and then the others
const shuffle = () => {
  const shuffled = [...seeded.value, ...unseeded.value].map((team) => team.id)
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]]
  }
  seededIds.value = shuffled
}

// a second click while the call runs would send the seeds again
const isSaving = ref(false)
const onSave = async () => {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  let success: unknown
  try {
    success = await $tournaments.apiSetSeeds(
      props.tournamentId,
      seeded.value.map((team) => team.id),
    )
  } finally {
    isSaving.value = false
  }
  if (success) {
    $emit('save')
    isDialogOpen.value = false
  }
}
</script>

<style lang="scss" scoped>
// the dialog scrolls a long list between its title and its buttons
.seeds-list {
  margin: 0;
  padding: 0;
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
