<template>
  <div class="playing-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="playing"
          :allowed="false"
          :disable-cta="disableCta"
          :show-more-link="showMoreLink"
        />
      </VCol>

      <!-- the preview of the home page shows a few games, the filter belongs to the whole list -->
      <VCol v-if="!maxEntries && playing.length > 0" cols="12" sm="6" md="4">
        <VTextField
          v-model="filter"
          :label="$t('pages.gaming.playing.filter')"
          :prepend-inner-icon="mdiMagnify"
          clearable
          hide-details
          data-testid="playing-filter"
        />
      </VCol>

      <VCol v-if="playingFiltered.length > 0" cols="12">
        <LayoutWidgetGrid>
          <LayoutWidget
            v-for="game in playingFiltered"
            :key="game.etiGameId"
            :title="game?.gameName"
          >
            <template #widget-header-action>
              <ButtonDelete
                v-if="$playing.isAllowedToDelete.value"
                :label="game.gameName"
                @click.stop="onDelete(game)"
              />
            </template>

            <template #widget-content>
              <VRow>
                <VCol cols="12">
                  <ImageWithFallback
                    :src="getCover(game.etiGameId)"
                    :alt="game.gameName"
                    contain
                    max-height="230"
                    height="230"
                  />
                  <VDivider class="mt-3 mb-3" />
                  <div>
                    <div class="player-count">
                      <VIcon
                        :icon="mdiAccountMultiple"
                        size="small"
                        class="mr-1"
                      />
                      {{
                        $t('pages.gaming.playing.players', game.playerAmount)
                      }}
                    </div>

                    <div v-if="game.players.length > 0" class="mt-2">
                      <div class="player-chips-container">
                        <!-- the chip would hide itself on its close button; Vuetify keeps a model-value only with an
                             update listener, so only the list removes it and a canceled confirmation or a failed
                             request leaves the player listed -->
                        <VChip
                          v-for="player in game.players"
                          :key="player.id"
                          :model-value="true"
                          size="small"
                          variant="outlined"
                          color="primary"
                          class="ma-1"
                          :closable="$playing.isAllowedToDeleteMachine.value"
                          :close-label="
                            $t('pages.gaming.playing.removeMachine', {
                              name: player.name,
                            })
                          "
                          @update:model-value="() => {}"
                          @click:close="onDeleteMachine(player)"
                        >
                          {{ player.name }}
                          <!-- the chip opens its menu only when the viewer can act on that machine, so a user without
                               a permission, or one looking at a machine someone else claimed, sees a plain chip -->
                          <VMenu
                            v-if="hasPlayerMenu(player)"
                            :model-value="openMenuPlayerId === player.id"
                            activator="parent"
                            :close-on-content-click="false"
                            @update:model-value="
                              (isOpen: boolean) => onToggleMenu(player, isOpen)
                            "
                          >
                            <VList
                              data-testid="playing-player-menu"
                              density="compact"
                              min-width="260"
                            >
                              <VListItem
                                v-if="canClaim(player)"
                                data-testid="playing-claim"
                                :prepend-icon="mdiAccountCheck"
                                :title="$t('pages.gaming.playing.claim')"
                                @click="onClaim(player)"
                              />
                              <VListItem
                                v-if="canUnclaim(player)"
                                data-testid="playing-unclaim"
                                :prepend-icon="mdiAccountRemove"
                                :title="$t('pages.gaming.playing.unclaim')"
                                @click="onUnclaim(player)"
                              />
                              <template
                                v-if="$playing.isAllowedToEditLink.value"
                              >
                                <!-- no VListItem: its content clips what overflows it, and the field floats its
                                     label above its own top once a user is picked -->
                                <div class="px-4 pt-3 pb-1">
                                  <VAutocomplete
                                    data-testid="playing-link-picker"
                                    :model-value="player.userId"
                                    :items="linkCandidates"
                                    item-title="name"
                                    item-value="id"
                                    :label="$t('pages.gaming.playing.linkUser')"
                                    density="compact"
                                    hide-details
                                    @update:model-value="
                                      (userId: number | null) =>
                                        onSetLink(player, userId)
                                    "
                                  />
                                </div>
                                <VListItem
                                  v-if="player.isLinked"
                                  data-testid="playing-link-clear"
                                  :prepend-icon="mdiLinkOff"
                                  :title="$t('pages.gaming.playing.clearLink')"
                                  @click="onSetLink(player, null)"
                                />
                              </template>
                            </VList>
                          </VMenu>
                        </VChip>
                      </div>
                    </div>
                  </div>
                </VCol>
              </VRow>
            </template>
          </LayoutWidget>
        </LayoutWidgetGrid>
      </VCol>
      <VCol v-else cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <div class="text-center" data-testid="playing-empty">
              <VIcon
                :icon="mdiGamepadVariantOutline"
                size="64"
                color="grey-lighten-1"
                class="mb-4"
              />
              <div class="text-h6 text-grey-lighten-1">
                {{
                  playing.length > 0
                    ? $t('pages.gaming.playing.noMatch')
                    : $t('pages.gaming.playing.noGames')
                }}
              </div>
            </div>
          </template>
        </LayoutWidget>
      </VCol>
    </VRow>

    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.gameName"
      @confirm="onConfirmRemove"
    />
    <DialogConfirm
      v-model="isMachineConfirmDialogOpen"
      :data="machineConfirmDialogData"
      :item-name="machineConfirmDialogData?.name"
      @confirm="onConfirmRemoveMachine"
    />
  </div>
</template>

<script lang="ts" setup>
import {
  mdiAccountCheck,
  mdiAccountMultiple,
  mdiAccountRemove,
  mdiGamepadVariantOutline,
  mdiLinkOff,
  mdiMagnify,
} from '@mdi/js'
import type {
  GamesListPayloadSchema,
  GamesListPayloadEntry,
  GamesListPlayer,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import getGameImage from '~/utils/getGameImage'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useUser from '~/composables/useUser'
import type { LinkCandidatesPayloadSchema } from '@repo/shared/src/api/gaming/playing/playerLink.schema'

interface Props {
  maxEntries?: number
  showMoreLink?: string
  disableCta?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxEntries: undefined,
  showMoreLink: '',
  disableCta: false,
})

const $playing = usePlaying()
const { data, refresh } = await useAsyncData('playing-list', async () => {
  return await $playing.apiList()
})
// a failed reload keeps the games shown, and a remove takes its entry out of them
const playing = useLastLoaded(data, [] as GamesListPayloadSchema)
useLiveUpdates(LiveUpdateTopic.PLAYING, refresh)

// matches the game or one of its players, as someone looks either for a game to join or for a friend
const filter = ref<string | null>('')
const playingFiltered = computed(() => {
  if (props.maxEntries) {
    return playing.value.slice(0, props.maxEntries)
  }
  const query = filter.value?.trim().toLowerCase() ?? ''
  if (!query) {
    return playing.value
  }
  return playing.value.filter(
    (game) =>
      game.gameName.toLowerCase().includes(query) ||
      game.players.some(({ name }) => name.toLowerCase().includes(query)),
  )
})

// Reactive data
const $config = useRuntimeConfig()
const getCover = (etiGameId: string): string => {
  return getGameImage($config.public.imageUrl, etiGameId)
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<GamesListPayloadEntry>()
const onConfirmRemove = async (entry: GamesListPayloadEntry) => {
  const success = await $playing.apiDelete(entry.etiGameId)
  if (success) {
    playing.value = playing.value.filter((filteredEntry) => {
      return filteredEntry.etiGameId !== entry.etiGameId
    })
  }
}

// A machine that was switched off without its client noticing. An ETI machine is listed again with its next report, a
// lan-server player only with a newer session on the lan-server.
const {
  isConfirmDialogOpen: isMachineConfirmDialogOpen,
  confirmDialogData: machineConfirmDialogData,
  onDelete: onDeleteMachine,
} = useConfirmationDialog<GamesListPlayer>()
const onConfirmRemoveMachine = async (player: GamesListPlayer) => {
  const success = await $playing.apiDeleteMachine(player.id)
  if (success) {
    playing.value = playing.value.flatMap((game) => {
      const players = game.players.filter(
        (filteredPlayer) => filteredPlayer.id !== player.id,
      )
      if (players.length === game.players.length) {
        return [game]
      }
      // the list leaves out a game nobody plays
      return players.length > 0
        ? [{ ...game, players, playerAmount: players.length }]
        : []
    })
  }
}

// A link ties a machine to a user, so the attendee list knows what they play. A user claims an unlinked machine or
// gives up their own; staff set or clear the link of any machine.
const { user } = useUser()
const canClaim = (player: GamesListPlayer) => {
  return (
    $playing.isAllowedToClaim.value &&
    user.value.userId !== null &&
    player.userId === null
  )
}
const canUnclaim = (player: GamesListPlayer) => {
  return (
    $playing.isAllowedToClaim.value &&
    player.userId !== null &&
    player.userId === user.value.userId
  )
}
const hasPlayerMenu = (player: GamesListPlayer) => {
  return (
    canClaim(player) || canUnclaim(player) || $playing.isAllowedToEditLink.value
  )
}

// one menu is open at a time, and a write closes it
const openMenuPlayerId = ref<number | null>(null)
const linkCandidates = ref<LinkCandidatesPayloadSchema>([])
// the candidates load when a staff member opens a menu, so a user who joined since shows up
const onToggleMenu = async (player: GamesListPlayer, isOpen: boolean) => {
  openMenuPlayerId.value = isOpen ? player.id : null
  if (!isOpen || !$playing.isAllowedToEditLink.value) {
    return
  }
  const candidates = await $playing.apiLinkCandidates()
  linkCandidates.value = candidates ?? []
}

// the list reloads after a write, because the link changes the name a chip shows
const afterLinkWrite = async (success: unknown) => {
  if (!success) {
    return
  }
  openMenuPlayerId.value = null
  await refresh()
}
const onClaim = async (player: GamesListPlayer) => {
  await afterLinkWrite(await $playing.apiClaim(player.id))
}
const onUnclaim = async (player: GamesListPlayer) => {
  await afterLinkWrite(await $playing.apiUnclaim(player.id))
}
const onSetLink = async (player: GamesListPlayer, userId: number | null) => {
  await afterLinkWrite(await $playing.apiSetLink(player.id, userId))
}
</script>

<style scoped>
.player-chips-container {
  max-height: 150px;
  overflow-y: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px;
}
</style>
