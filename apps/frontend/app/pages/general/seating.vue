<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="seating" />
    </VCol>

    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>

    <VCol v-else-if="!draft" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="seating-no-plan">
            <VIcon
              :icon="mdiSeat"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.seating.noPlan') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <template v-else>
      <VCol cols="12" class="seating-page__find">
        <SeatingSearch
          class="seating-page__search"
          :seats="seats"
          @select="onSearch"
          @clear="highlightedSeatKey = null"
        />
        <VBtn
          v-if="ownSeat"
          variant="tonal"
          :prepend-icon="mdiAccountCircle"
          data-testid="seating-my-seat"
          @click="onSearch(ownSeat.key)"
        >
          {{ $t('pages.seating.mySeat') }}
        </VBtn>
      </VCol>
      <VCol cols="12">
        <VCard class="seating-page__plan" variant="flat">
          <SeatingViewport
            ref="viewport"
            :bounds="planBounds(draft)"
            @zoom="scale = $event"
          >
            <template #default="{ viewBox }">
              <SeatingPlanDrawing
                :plan="draft"
                :view-box="viewBox"
                :highlighted-seat-key="highlightedSeatKey"
                :own-user-id="user.userId"
                :show-names="scale >= NAME_MIN_SCALE"
                :marks="shownMarks"
                @seat-click="openPopover"
              />
            </template>
          </SeatingViewport>
        </VCard>
        <SeatingLegend
          v-model:show-requests="areRequestsShown"
          class="mt-2"
          :has-own-seat="!!ownSeat"
          :can-show-requests="canSeeRequests"
        />
      </VCol>
    </template>

    <VMenu
      v-model="isPopoverOpen"
      :target="popoverTarget ?? undefined"
      :close-on-content-click="false"
      location="bottom center"
    >
      <SeatingSeatPopover
        v-if="popoverSeat"
        :seat="popoverSeat"
        :own-user-id="user.userId"
        :own-seat-label="ownSeat?.label ?? null"
        :is-allowed-to-check-in="$seating.isAllowedToCheckIn.value"
        :is-allowed-to-assign="$seating.isAllowedToAssign.value"
        :users="attendees"
        :requests="popoverRequests"
        :can-claim="canSeeRequests"
        @claim-request="onClaimRequest"
        @check-in="onCheckIn"
        @leave="onLeave"
        @assign="onAssign"
        @clear="onClear"
      />
    </VMenu>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiAccountCircle, mdiSeat } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import SeatingLegend from '~/components/pages/general/seating/SeatingLegend.vue'
import SeatingPlanDrawing from '~/components/pages/general/seating/SeatingPlanDrawing.vue'
import SeatingSearch from '~/components/pages/general/seating/SeatingSearch.vue'
import SeatingSeatPopover from '~/components/pages/general/seating/SeatingSeatPopover.vue'
import SeatingViewport from '~/components/pages/general/seating/SeatingViewport.vue'
import useHelpDesk from '~/composables/pages/general/useHelpDesk'
import useSeating from '~/composables/pages/general/useSeating'
import useUsers from '~/composables/pages/admin/useUsers'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'
import { findStorage } from '~/utils/soundClaim'
import { helpDeskSeatMarks } from '~/utils/helpDeskSeatMarks'
import { seatingAttendees } from '~/utils/seating/attendees'
import { toDraft } from '~/utils/seating/draft'
import {
  planBounds,
  seatCenter,
  seatCountsBySide,
} from '~/utils/seating/geometry'
import type { ListUserPayloadSchema } from '@repo/shared/src/api/admin/users/listUser.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

// pixels per cm below which the names would be too small to read
const NAME_MIN_SCALE = 0.4

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.general.seating')),
})

const $seating = useSeating()
const { user } = useUser()

const { data, refresh } = await useAsyncData('seating', async () => {
  return await $seating.apiList()
})
useLiveUpdates(LiveUpdateTopic.SEATING, refresh)

// Those who handle help requests see them on the plan. Everyone else doesn't load the queue at all, as its route
// would refuse them.
const $helpDesk = useHelpDesk()
// loadQueue does nothing without helpDeskQueue, so both are needed for a mark to come
const canSeeRequests = computed(
  () => $helpDesk.isAllowedToClaim.value && $helpDesk.isAllowedToSeeQueue.value,
)
const loadRequests = async () => {
  if (canSeeRequests.value) {
    await $helpDesk.loadQueue()
  }
}
// the queue sits behind the login, so the browser loads it and the server renders none; a permission that arrives later
// loads it then
watch(canSeeRequests, loadRequests, { immediate: true })
// a seat the asker took or left moves the mark, a ticket that was claimed or closed changes or drops it; attendees
// have nothing to reload
useLiveUpdates(
  [LiveUpdateTopic.HELP_DESK, LiveUpdateTopic.SEATING],
  loadRequests,
)

// The switch is remembered per browser. Without the storage (blocked, or on the server) it stays on.
const SWITCH_STORAGE_KEY = 'seating.showHelpRequests'
const areRequestsShown = ref(true)
onMounted(() => {
  try {
    areRequestsShown.value =
      findStorage()?.getItem(SWITCH_STORAGE_KEY) !== 'false'
  } catch {
    // the switch stays on
  }
  watch(areRequestsShown, (isShown) => {
    try {
      findStorage()?.setItem(SWITCH_STORAGE_KEY, String(isShown))
    } catch {
      // the choice then holds for this visit only
    }
  })
})
const isShowingRequests = computed(
  () => canSeeRequests.value && areRequestsShown.value,
)
const shownMarks = computed(() =>
  isShowingRequests.value
    ? helpDeskSeatMarks($helpDesk.queue.value)
    : undefined,
)

// a failed reload keeps the plan shown
const list = useLastLoaded(data, null)
// a first load that failed says so instead of claiming that there is no plan
const isLoadFailed = useLoadFailed(data)
const plan = computed(() => list.value?.plan ?? null)
const draft = computed(() => (plan.value ? toDraft(plan.value) : null))
const seats = computed(() =>
  (draft.value?.elements ?? []).flatMap((element) => element.seats),
)

// the viewer's own seat, for the button that brings it into view
const ownSeat = computed(() =>
  user.value.userId === null
    ? undefined
    : seats.value.find((seat) => seat.occupant?.id === user.value.userId),
)

const scale = ref(1)
// what SeatingViewport exposes
const viewport = ref<{
  focus: (point: { x: number; y: number }) => void
} | null>(null)
const highlightedSeatKey = ref<string | null>(null)
// highlights the person's seat and brings it into view
const onSearch = (seatKey: string) => {
  highlightedSeatKey.value = seatKey
  const element = draft.value?.elements.find((entry) =>
    entry.seats.some((seat) => seat.key === seatKey),
  )
  const seat = element?.seats.find((entry) => entry.key === seatKey)
  if (element && seat) {
    viewport.value?.focus(
      seatCenter(
        element,
        seat.side,
        seat.position,
        seatCountsBySide(element.seats)[seat.side],
      ),
    )
  }
}

// the attendee list links to a seat with ?seat=<id of the seat>, which the plan draws under the key `s<id>`
const $route = useRoute()
const highlightQuerySeat = () => {
  const queryValue = $route.query.seat
  const seatId = Number(Array.isArray(queryValue) ? queryValue[0] : queryValue)
  const seat = seats.value.find((entry) => entry.id === seatId)
  if (seat) {
    onSearch(seat.key)
  }
}
// The viewport exists only once mounted. The back button or a link to another seat while the plan is open keeps the
// page and changes only the query, so the highlight follows it.
onMounted(() => {
  highlightQuerySeat()
  watch(() => $route.query.seat, highlightQuerySeat)
})

const isPopoverOpen = ref(false)
const popoverTarget = ref<SVGElement | null>(null)
const popoverSeatKey = ref<string | null>(null)
// the seat as the latest list has it, gone when the plan changed under the popover
const popoverSeat = computed(() =>
  seats.value.find((seat) => seat.key === popoverSeatKey.value),
)
watch(popoverSeat, (seat) => {
  if (!seat) {
    isPopoverOpen.value = false
  }
})

// the unclosed requests of the popover's seat, by the seat their asker has now
const popoverRequests = computed(() => {
  const marked = shownMarks.value?.[popoverSeatKey.value ?? '']
  return $helpDesk.queue.value.filter((ticket) =>
    marked?.ticketIds.includes(ticket.id),
  )
})
const onClaimRequest = async (ticketId: number) => {
  await $helpDesk.claim(ticketId)
}

const closePopover = () => {
  isPopoverOpen.value = false
}

// The desk picks from the attendees who can log in, loaded on every opening so someone added meanwhile is there
const $users = useUsers()
const users = ref<ListUserPayloadSchema>([])
const attendees = computed(() => seatingAttendees(users.value, seats.value))
const loadUsers = async () => {
  if ($seating.isAllowedToAssign.value && $users.isAllowedToList.value) {
    // a failed load keeps the attendees of the last opening, its error toast says what went wrong
    users.value = (await $users.apiList()) ?? users.value
  }
}

const openPopover = (seatKey: string, anchor: SVGElement) => {
  popoverSeatKey.value = seatKey
  popoverTarget.value = anchor
  isPopoverOpen.value = true
  void loadUsers()
}

// The plan refreshes after every change, also a refused one: the seat may have been taken meanwhile
const onCheckIn = async (seatId: number) => {
  await $seating.apiCheckIn(seatId)
  await refresh()
  closePopover()
}

const onLeave = async () => {
  await $seating.apiCheckIn(null)
  await refresh()
  closePopover()
}

const onAssign = async (seatId: number, userId: number) => {
  await $seating.apiAssign(seatId, userId)
  await refresh()
  closePopover()
}

// stays open on the cleared seat, so the desk can seat someone else there
const onClear = async (seatId: number, occupantUserId: number) => {
  const response = await $seating.apiClear(seatId, occupantUserId)
  await refresh()
  if (!response) {
    closePopover()
  }
}
</script>

<style lang="scss" scoped>
.seating-page__find {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.seating-page__search {
  flex: 1 1 240px;
}

.seating-page__plan {
  height: max(420px, calc(100dvh - 260px));
  overflow: hidden;
}
</style>
