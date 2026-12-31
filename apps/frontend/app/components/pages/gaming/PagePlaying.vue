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

      <!-- the claim hides in the chip's menu, so a user who may claim and has no player yet is told where it is -->
      <VCol v-if="isClaimHintShown" cols="12">
        <VAlert
          type="info"
          variant="tonal"
          density="compact"
          data-testid="playing-claim-hint"
        >
          {{ $t('pages.gaming.playing.claimHint') }}
        </VAlert>
      </VCol>

      <VCol v-if="playingFiltered.length > 0" cols="12">
        <LayoutWidgetGrid>
          <LayoutWidget
            v-for="game in playingFiltered"
            :key="game.etiGameId"
            :title="game?.gameName"
          >
            <!-- a stop, not a trash can: only the sessions end, the game stays and a running launcher reports it again -->
            <template #widget-header-action>
              <VBtn
                v-if="$playing.isAllowedToDelete.value"
                :icon="mdiStopCircleOutline"
                :aria-label="
                  $t('pages.gaming.playing.endSessionsOf', {
                    game: shortName(game.gameName),
                  })
                "
                data-testid="playing-end-sessions"
                density="compact"
                variant="plain"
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
                        <!-- the viewer's own player is filled, so they find themselves among the others -->
                        <VChip
                          v-for="player in game.players"
                          :key="player.id"
                          :model-value="true"
                          size="small"
                          :variant="isOwn(player) ? 'flat' : 'outlined'"
                          color="primary"
                          class="ma-1"
                          :data-own="isOwn(player) || undefined"
                          data-testid="playing-player"
                          :closable="$playing.isAllowedToDeleteMachine.value"
                          :close-icon="mdiStopCircleOutline"
                          :close-label="
                            $t('pages.gaming.playing.endSessionOf', {
                              name: player.name,
                            })
                          "
                          @update:model-value="() => {}"
                          @click:close="onDeleteMachine(player)"
                        >
                          <span>{{ player.name }}</span>
                          <!-- the start, so an entry a crashed PC left hours ago doesn't look current -->
                          <time
                            :datetime="player.startedAt"
                            class="playing-since"
                            data-testid="playing-since"
                          >
                            {{
                              $t('pages.gaming.playing.since', {
                                time: startedAt(player),
                              })
                            }}
                          </time>
                          <!-- a chip with a menu shows that it opens one, a plain tag doesn't say so -->
                          <VIcon
                            v-if="hasPlayerMenu(player)"
                            :icon="mdiMenuDown"
                            end
                            size="small"
                            data-testid="playing-player-menu-icon"
                          />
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
      <VCol v-else-if="isLoadFailed" cols="12">
        <LoadFailed :on-retry="refresh" />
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

    <!-- ending a session deletes nothing and a running launcher brings it back, so the dialogs neither speak of
         deleting nor warn that it can't be undone -->
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="$t('pages.gaming.playing.endSessions')"
      :text="endSessionsText"
      :confirm-text="$t('pages.gaming.playing.endSessions')"
      confirm-color="warning"
      @confirm="onConfirmRemove"
    >
      <p class="text-medium-emphasis mt-2">
        {{ $t('pages.gaming.playing.endHint') }}
      </p>
    </DialogConfirm>
    <DialogConfirm
      v-model="isMachineConfirmDialogOpen"
      :data="machineConfirmDialogData"
      :title="$t('pages.gaming.playing.endSession')"
      :text="endSessionText"
      :confirm-text="$t('pages.gaming.playing.endSession')"
      confirm-color="warning"
      @confirm="onConfirmRemoveMachine"
    >
      <p class="text-medium-emphasis mt-2">
        {{ $t('pages.gaming.playing.endHint') }}
      </p>
    </DialogConfirm>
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
  mdiMenuDown,
  mdiStopCircleOutline,
} from '@mdi/js'
import type {
  GamesListPayloadSchema,
  GamesListPayloadEntry,
  GamesListPlayer,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import LoadFailed from '~/components/common/LoadFailed.vue'
import getGameImage from '~/utils/getGameImage'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useTimeZone from '~/composables/useTimeZone'
import formatDayTime from '~/utils/formatDayTime'
import pollInterval from '~/utils/pollInterval'
import shortName from '~/utils/shortName'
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
// a first load that failed is no empty party
const isLoadFailed = useLoadFailed(data)
useLiveUpdates(LiveUpdateTopic.PLAYING, refresh)

// A start of another day gets its weekday, and the clock moves it there after midnight without a reload
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const { inTimeZone } = useTimeZone()
const $i18n = useI18n()
const startedAt = (player: GamesListPlayer) =>
  formatDayTime({
    date: player.startedAt,
    now: now.value,
    inTimeZone: inTimeZone.value,
    weekday: (date) => $i18n.d(date, 'weekDayShort'),
  })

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
const endSessionsText = computed(() => {
  const game = confirmDialogData.value
  if (!game) {
    return ''
  }
  return $i18n.t(
    'pages.gaming.playing.endSessionsText',
    { game: shortName(game.gameName), n: game.playerAmount },
    game.playerAmount,
  )
})
const onConfirmRemove = async (entry: GamesListPayloadEntry) => {
  const success = await $playing.apiDelete(entry.etiGameId)
  if (success) {
    playing.value = playing.value.filter((filteredEntry) => {
      return filteredEntry.etiGameId !== entry.etiGameId
    })
  }
}

// The session of a player whose PC was switched off without its launcher noticing. An ETI player is listed again with
// its next report, a lan-server player only with a newer session on the lan-server.
const {
  isConfirmDialogOpen: isMachineConfirmDialogOpen,
  confirmDialogData: machineConfirmDialogData,
  onDelete: onDeleteMachine,
} = useConfirmationDialog<GamesListPlayer>()
const endSessionText = computed(() => {
  const player = machineConfirmDialogData.value
  if (!player) {
    return ''
  }
  return $i18n.t('pages.gaming.playing.endSessionText', {
    name: shortName(player.name),
  })
})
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
const isOwn = (player: GamesListPlayer) => {
  return player.userId !== null && player.userId === user.value.userId
}
// Not in the preview of the home page, and gone once the user has a player of their own
const isClaimHintShown = computed(() => {
  if (props.maxEntries) {
    return false
  }
  const players = playing.value.flatMap((game) => game.players)
  return !players.some(isOwn) && players.some(canClaim)
})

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
.playing-since {
  margin-inline-start: 6px;
  opacity: 0.7;
}

.player-chips-container {
  max-height: 150px;
  overflow-y: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px;
}
</style>
