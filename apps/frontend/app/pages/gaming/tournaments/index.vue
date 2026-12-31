<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="tournaments"
        :allowed="$tournaments.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>

    <VCol
      v-for="section in sections"
      :key="section.name"
      cols="12"
      :data-testid="`tournaments-${section.name}`"
    >
      <h2 class="tournaments-section-title">
        {{ $t(`pages.tournaments.sections.${section.name}`) }}
      </h2>
      <LayoutWidgetGrid>
        <TournamentCard
          v-for="tournament in section.tournaments"
          :key="tournament.id"
          :tournament="tournament"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-if="tournaments.length === 0" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="tournaments-empty">
            <VIcon
              :icon="mdiTournament"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.tournaments.noTournaments') }}
            </div>
            <div
              v-if="$tournaments.isAllowedToAdd.value"
              class="text-body-2 text-grey-lighten-1 mt-2"
            >
              {{ $t('pages.tournaments.noTournamentsHint') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <VCol
      v-if="templates.length > 0 && $tournaments.isAllowedToListTemplates.value"
      cols="12"
    >
      <TournamentTemplates
        :templates="templates"
        @changed="refreshTemplates()"
      />
    </VCol>

    <DialogTournament
      v-if="$tournaments.isAllowedToAdd.value"
      v-model="isDialogAddOpen"
      @save="refresh()"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiTournament } from '@mdi/js'
import DialogTournament from '~/components/dialogs/pages/DialogTournament.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import TournamentCard from '~/components/pages/gaming/tournaments/TournamentCard.vue'
import TournamentTemplates from '~/components/pages/gaming/tournaments/TournamentTemplates.vue'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import type { TournamentListEntry } from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.gaming.tournaments')),
})

const $tournaments = useTournaments()

const { data, refresh } = await useAsyncData('tournament-list', async () => {
  return await $tournaments.apiList()
})
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, refresh)
// the drafts come with the list for those who may edit them, they change with the login
const { user } = useUser()
watch(
  () => user.value.userId,
  () => {
    void refresh()
  },
)

// The templates are for the admins, who change them here and in the dialog of the tournament only, so no live update
const { data: templateData, refresh: refreshTemplates } = await useAsyncData(
  'tournament-templates',
  async () => {
    if (!$tournaments.isAllowedToListTemplates.value) {
      return null
    }
    return await $tournaments.apiTemplateList()
  },
)
const templates = useLastLoaded<TournamentTemplate[]>(templateData, [])

const tournaments = useLastLoaded<TournamentListEntry[]>(data, [])

const byStart = (first: TournamentListEntry, second: TournamentListEntry) =>
  Date.parse(first.startsAt) - Date.parse(second.startsAt) ||
  first.id - second.id

// The ones open for the sign-up first, the only section to act on, which a phone would otherwise reach only past every
// running one. Within a section the next one to start first, the ones that are over the latest first. The sections
// without a tournament are left out, the drafts are only there for the users the API sends them to.
const sections = computed(() => {
  const withStatus = (...statuses: TournamentStatus[]) =>
    tournaments.value.filter((tournament) =>
      statuses.includes(tournament.status),
    )
  return [
    {
      name: 'open',
      tournaments: withStatus(
        TournamentStatus.REGISTRATION,
        TournamentStatus.CHECK_IN,
      ).sort(byStart),
    },
    {
      name: 'running',
      tournaments: withStatus(TournamentStatus.RUNNING).sort(byStart),
    },
    {
      name: 'drafts',
      tournaments: withStatus(TournamentStatus.DRAFT).sort(byStart),
    },
    {
      name: 'done',
      tournaments: withStatus(TournamentStatus.DONE).sort((first, second) =>
        byStart(second, first),
      ),
    },
  ].filter((section) => section.tournaments.length > 0)
})

const isDialogAddOpen = ref(false)
const openAdd = () => {
  isDialogAddOpen.value = true
}
</script>

<style lang="scss" scoped>
.tournaments-section-title {
  margin: 0 0 12px;
  font-size: 1.125rem;
  font-weight: 600;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}
</style>
