<template>
  <section data-testid="tournament-templates">
    <h2 class="tournament-templates__title">
      {{ $t('pages.tournaments.templates.header') }}
    </h2>
    <p class="text-body-2 text-medium-emphasis mb-2">
      {{ $t('pages.tournaments.templates.hint') }}
    </p>
    <VList lines="two" data-testid="tournament-templates-list">
      <VListItem
        v-for="template in templates"
        :key="template.id"
        :title="template.name"
        :subtitle="subtitle(template)"
        data-testid="tournament-template"
      >
        <template #append>
          <VBtn
            v-if="$tournaments.isAllowedToEditTemplate.value"
            :icon="mdiPencil"
            :aria-label="$t('pages.tournaments.templates.rename')"
            variant="text"
            data-testid="tournament-template-rename"
            @click="openRename(template)"
          />
          <VBtn
            v-if="$tournaments.isAllowedToRemoveTemplate.value"
            :icon="mdiDeleteOutline"
            :aria-label="$t('form.delete')"
            color="error"
            variant="text"
            data-testid="tournament-template-delete"
            @click="askDelete(template)"
          />
        </template>
      </VListItem>
    </VList>

    <DialogTournamentTemplateName
      v-model="isRenameDialogOpen"
      :title="$t('pages.tournaments.templates.renameHeader')"
      :initial-name="renamed?.name ?? ''"
      :submit="rename"
      @save="$emit('changed')"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="confirmDialogData?.title"
      :text="confirmDialogData?.text"
      :confirm-text="confirmDialogData?.confirmText"
      @confirm="onConfirm"
    />
  </section>
</template>

<script lang="ts" setup>
import { mdiDeleteOutline, mdiPencil } from '@mdi/js'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogTournamentTemplateName from '~/components/dialogs/pages/DialogTournamentTemplateName.vue'
import { toRenamedBody } from '~/components/pages/gaming/tournaments/tournamentTemplate'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'

interface Confirmation {
  title: string
  text: string
  confirmText: string
  // what happens once the user confirms
  action: () => Promise<unknown>
}

interface Props {
  templates: readonly TournamentTemplate[]
}

defineProps<Props>()
const $emit = defineEmits<{ changed: [] }>()
const $i18n = useI18n()
const $tournaments = useTournaments()

const subtitle = (template: TournamentTemplate) => {
  const parts = [$i18n.t(`pages.tournaments.modes.${template.mode}`)]
  if (template.gameName) {
    parts.unshift(template.gameName)
  }
  return parts.join(' · ')
}

const isRenameDialogOpen = ref(false)
const renamed = ref<TournamentTemplate>()
const openRename = (template: TournamentTemplate) => {
  renamed.value = template
  isRenameDialogOpen.value = true
}
const rename = async (name: string) => {
  const template = renamed.value
  if (!template) {
    return 'failed'
  }
  return await $tournaments.apiTemplateEdit(
    template.id,
    toRenamedBody(template, name),
  )
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Confirmation>()
const onConfirm = async (confirmation: Confirmation) => {
  await confirmation.action()
}
const askDelete = (template: TournamentTemplate) => {
  onDelete({
    title: $i18n.t('pages.tournaments.templates.deleteDialog.header'),
    text: $i18n.t('pages.tournaments.templates.deleteDialog.text', {
      name: template.name,
    }),
    confirmText: $i18n.t('pages.tournaments.templates.deleteDialog.confirm'),
    action: async () => {
      const isRemoved = await $tournaments.apiTemplateRemove(template.id)
      if (isRemoved) {
        $emit('changed')
      }
    },
  })
}
</script>

<style lang="scss" scoped>
.tournament-templates__title {
  margin: 0 0 4px;
  font-size: 1.125rem;
  font-weight: 600;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}
</style>
