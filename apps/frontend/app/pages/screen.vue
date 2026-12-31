<template>
  <!-- a click anywhere unlocks the sound, a browser plays none before -->
  <div class="screen-page" @click="onUnlock">
    <v-fade-transition mode="out-in">
      <div
        :key="current ?? 'idle'"
        class="screen-page__panel"
        :class="{ 'screen-page__panel--corner': isCornerShown }"
      >
        <template v-if="current === null">
          <h1 class="screen-page__name">{{ settings.config.name }}</h1>
          <ScreenClock :now="serverNow" large />
        </template>
        <ScreenNowNext
          v-else-if="current === 'nowNext'"
          :running="running"
          :next="next"
          :now="serverNow"
        />
        <ScreenAnnouncement
          v-else-if="current === 'announcement'"
          :announcement="announcement"
          :now="serverNow"
        />
        <ScreenTournaments
          v-else-if="current === 'tournaments'"
          :matches="liveMatches"
        />
        <ScreenPlaying v-else-if="current === 'playing'" :games="playing" />
        <ScreenDuty
          v-else-if="current === 'duty'"
          :running="dutyRunning"
          :next="dutyNext"
          :open-tickets="duty?.openTickets ?? 0"
          :now="serverNow"
        />
        <ScreenPoll
          v-else-if="current === 'poll' && shownPoll"
          :poll="shownPoll.poll"
          :is-closed="shownPoll.isClosed"
        />
        <ScreenSeating
          v-else-if="current === 'seating' && seatingPlan"
          :plan="seatingPlan"
        />
        <ScreenSponsors
          v-else-if="current === 'sponsors'"
          :last-shown-index="sponsorIndex"
          :sponsors="sponsors"
          :screen-interval="settings.config.screenInterval"
          @shown="sponsorIndex = $event"
        />
        <ScreenCustomPanel v-else-if="customPanel" :panel="customPanel" />
        <ScreenQrCode v-else-if="current === 'qrCode'" size="panel" />
        <!-- the livestream's slot stays empty, the player below is kept between its slots -->
      </div>
    </v-fade-transition>
    <!-- Kept mounted while the stream is in the rotation, so its slot shows the running stream at once instead of a
    new player that connects and buffers every time. Unmounted while it is offline, which makes the next try a new
    player. -->
    <v-fade-transition>
      <ScreenLivestream
        v-if="isLivestreamKept"
        v-show="current === 'livestream'"
        class="screen-page__livestream"
        :url="settings.config.livestreamUrl"
        @offline="onLivestreamOffline"
      />
    </v-fade-transition>
    <!-- on its own layer above the panels and below a takeover -->
    <ScreenQrCode
      v-if="isCornerShown"
      class="screen-page__qr"
      size="corner"
      data-testid="screen-qr-corner"
    />
    <v-fade-transition>
      <ScreenAnnouncementTakeover
        v-if="takeover && isHeld"
        :key="takeover.id"
        :announcement="takeover"
        :now="serverNow"
      />
    </v-fade-transition>
    <div class="screen-page__corner">
      <!-- dim like the offline note, asks for the click that lets a takeover chime -->
      <button
        v-if="!isUnlocked"
        type="button"
        class="screen-page__sound"
        data-testid="screen-enable-sound"
      >
        <v-icon :icon="mdiVolumeOff" size="0.9em" />
        {{ $t('pages.screen.enableSound') }}
      </button>
      <span
        v-if="offlineSince"
        class="screen-page__offline"
        data-testid="screen-offline"
      >
        <v-icon :icon="mdiCloudOffOutline" size="0.9em" />
        {{
          $t('pages.screen.offline', {
            time: format(offlineSince, 'HH:mm', { in: inTimeZone }),
          })
        }}
      </span>
      <!-- the idle screen shows the large clock, and the corner one would cover the stream -->
      <ScreenClock
        v-if="current !== null && current !== 'livestream'"
        :now="serverNow"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { mdiCloudOffOutline, mdiVolumeOff } from '@mdi/js'
import { format } from 'date-fns'
import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type {
  AnnouncementEntry,
  ListAnnouncementsPayloadSchema,
} from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  customPanelId,
  isCustomPanel,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import ScreenAnnouncement from '~/components/pages/screen/ScreenAnnouncement.vue'
import ScreenAnnouncementTakeover from '~/components/pages/screen/ScreenAnnouncementTakeover.vue'
import ScreenClock from '~/components/pages/screen/ScreenClock.vue'
import ScreenCustomPanel from '~/components/pages/screen/ScreenCustomPanel.vue'
import ScreenDuty from '~/components/pages/screen/ScreenDuty.vue'
import ScreenLivestream from '~/components/pages/screen/ScreenLivestream.vue'
import ScreenNowNext from '~/components/pages/screen/ScreenNowNext.vue'
import ScreenPlaying from '~/components/pages/screen/ScreenPlaying.vue'
import ScreenPoll from '~/components/pages/screen/ScreenPoll.vue'
import ScreenQrCode from '~/components/pages/screen/ScreenQrCode.vue'
import ScreenSeating from '~/components/pages/screen/ScreenSeating.vue'
import ScreenSponsors from '~/components/pages/screen/ScreenSponsors.vue'
import ScreenTournaments from '~/components/pages/screen/ScreenTournaments.vue'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useDuty from '~/composables/pages/general/useDuty'
import usePolls from '~/composables/pages/general/usePolls'
import useSeating from '~/composables/pages/general/useSeating'
import useScreenChime from '~/composables/pages/general/useScreenChime'
import useSponsors from '~/composables/pages/general/useSponsors'
import useScreenPanels from '~/composables/pages/general/useScreenPanels'
import useRefreshWhenPassed from '~/composables/utils/useRefreshWhenPassed'
import {
  isCustomPanelEmpty,
  useScreenRotation,
  type ScreenPanelEntry,
} from '~/composables/pages/general/useScreenRotation'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useTimetableLiveUpdates from '~/composables/pages/gaming/useTimetableLiveUpdates'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useSettings from '~/composables/useSettings'
import useTimeZone from '~/composables/useTimeZone'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useOfflineSince from '~/composables/utils/useOfflineSince'
import useServerClock from '~/composables/utils/useServerClock'
import pickScreenPoll from '~/utils/pickScreenPoll'
import { getTimetableNowNext } from '~/utils/timetableNowNext'

definePageMeta({ layout: 'screen' })

const { t } = useI18n()
const { settings } = useSettings()

useHead({
  title: computed(
    () => `${settings.value.config.name} – ${t('pages.screen.title')}`,
  ),
})

// all nine requests start before the first is awaited, so they run side by side
const timetableLoading = useAsyncData('screen-timetable', () =>
  useTimetable().apiList(),
)
// an admin may be logged in on the kiosk, the hall must not see what is meant for them, and the newest public ones must
// not be crowded out of the list by personal ones
const announcementsLoading = useAsyncData('screen-announcements', () =>
  useAnnouncements().apiList({ publicOnly: true }),
)
const tournamentsLoading = useAsyncData('screen-tournaments', () =>
  useTournaments().apiCurrent(),
)
const playingLoading = useAsyncData('screen-playing', () =>
  usePlaying().apiList(),
)
const dutyLoading = useAsyncData('screen-duty', () => useDuty().apiNow())
const pollsLoading = useAsyncData('screen-poll', () => usePolls().apiList())
const seatingLoading = useAsyncData('screen-seating', () =>
  useSeating().apiList(),
)
// follows its own topic, the composable is the one place that knows how
const sponsorsLoading = useSponsors()
const screenPanelsLoading = useScreenPanels()
const timetable = await timetableLoading
const announcements = await announcementsLoading
const tournaments = await tournamentsLoading
const playingGames = await playingLoading
const dutyNow = await dutyLoading
const pollList = await pollsLoading
const seatingList = await seatingLoading
const { sponsors } = await sponsorsLoading
const {
  panels: customPanels,
  nextShowFrom: nextPanelShowFrom,
  refresh: refreshScreenPanels,
} = await screenPanelsLoading

const entries = useLastLoaded(timetable.data, [])
const announcementList = useLastLoaded(announcements.data, null)
const currentTournaments = useLastLoaded(tournaments.data, null)
const playing = useLastLoaded(playingGames.data, [])
const duty = useLastLoaded(dutyNow.data, null)
const polls = useLastLoaded(pollList.data, null)
const seating = useLastLoaded(seatingList.data, null)

// follows the starts of the tournaments and the setting that lists them as well
useTimetableLiveUpdates(timetable.refresh)
useLiveUpdates(LiveUpdateTopic.ANNOUNCEMENTS, announcements.refresh)
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, tournaments.refresh)
useLiveUpdates(LiveUpdateTopic.PLAYING, playingGames.refresh)
useLiveUpdates(
  [LiveUpdateTopic.DUTY, LiveUpdateTopic.HELP_DESK],
  dutyNow.refresh,
)
useLiveUpdates(LiveUpdateTopic.POLLS, pollList.refresh)
useLiveUpdates(LiveUpdateTopic.SEATING, seatingList.refresh)
// the panels, their interval and the livestream url follow the settings through plugins/settingsAndPermissions

// The panels keep their last data, so a kiosk that lost the network would show ended entries as if they were current.
// The timetable is asked for on every poll, so its answer tells whether the screen still reaches the server.
const offlineSince = useOfflineSince(timetable.data)
const { inTimeZone } = useTimeZone()

// A clock, not a refetch: what is running changes without any data changing. The beamer PC's own clock may be minutes
// or, without NTP on the LAN, hours off, so everything compared with a time of the server (the timetable, the duty
// shifts, the polls, the custom panels' windows, an announcement's age, the takeover) and the clock on show use the
// server's time, which every announcement list carries. The livestream's retry only counts from now and keeps the
// screen's own clock, so a new offset does not move it.
const {
  now: serverNow,
  deviceNow,
  offset: clockOffset,
  sync: syncClock,
} = useServerClock()

// The server works out which shift runs and which is next when the route is called, so no DUTY push arrives when one
// ends. The clock therefore refetches once the end of a running shift or the start of the next one has passed.
// the wait before a refetch that brought no change is tried again, for the duty, the custom panels and the poll
const refreshRetryDelay = 60_000
const dutyChangeAt = computed(() => {
  const times = [
    ...(duty.value?.running ?? []).map((shift) => shift.end),
    ...(duty.value?.next ? [duty.value.next.start] : []),
  ].map((time) => new Date(time).getTime())
  return times.length ? Math.min(...times) : null
})
useRefreshWhenPassed(
  dutyChangeAt,
  serverNow,
  dutyNow.refresh,
  refreshRetryDelay,
)
// The public list holds back a custom panel until its window begins and names the next start instead, so the screen
// fetches the panels again then and shows the panel without a reload.
useRefreshWhenPassed(
  () => (nextPanelShowFrom.value ? Date.parse(nextPanelShowFrom.value) : null),
  serverNow,
  refreshScreenPanels,
  refreshRetryDelay,
)

// the entries and the starts of the tournaments, several of which may run side by side
const nowNext = computed(() =>
  getTimetableNowNext(entries.value, serverNow.value),
)
const running = computed(() => nowNext.value.running)
const next = computed(() => nowNext.value.next)

const SCREEN_ANNOUNCEMENT_MAX_AGE = 6 * 60 * 60_000
// The newest first, and only public ones were asked for. An old one leaves the panel, so the hall does not read
// yesterday's news all night.
const announcement = computed(() => {
  const newest = announcementList.value?.announcements[0] ?? null
  if (
    !newest ||
    serverNow.value.getTime() - new Date(newest.createdAt).getTime() >
      SCREEN_ANNOUNCEMENT_MAX_AGE
  ) {
    return null
  }
  return newest
})
// picked with the server's clock, so a result turns empty at the hour and an open poll turns into its result when it
// ends, without a reload
const shownPoll = computed(() =>
  pickScreenPoll(polls.value?.polls ?? [], serverNow.value),
)
// An open poll arrives without counts, and nothing is pushed when it expires, so the clock refetches once the shown
// poll is closed but still lacks them. Should the answer still lack them, it tries again after a while.
let pollRefreshedAt: number | null = null
watch(shownPoll, (picked) => {
  const lacksCounts =
    picked?.isClosed && picked.poll.items.some((item) => item.votes === null)
  if (!lacksCounts) {
    return
  }
  const current = serverNow.value.getTime()
  if (
    pollRefreshedAt !== null &&
    current - pollRefreshedAt < refreshRetryDelay
  ) {
    return
  }
  pollRefreshedAt = current
  void pollList.refresh()
})
// kept here as the panel is remounted every slot
const sponsorIndex = ref(-1)
// null without an active plan
const seatingPlan = computed(() => seating.value?.plan ?? null)
const dutyRunning = computed(() => duty.value?.running ?? [])
const dutyNext = computed(() => duty.value?.next ?? null)
// The home page lists the reported and disputed matches as well, with their status. The hall needs only what is being
// played, so the screen keeps the ready matches whose teams are known.
const liveMatches = computed(() =>
  (currentTournaments.value?.liveMatches ?? []).filter(
    (match) =>
      match.status === TournamentMatchStatus.READY && match.teams.length > 0,
  ),
)

// An offline stream leaves the rotation for a while instead of showing its message to the hall. Once the time is up it
// is shown again, which mounts a new player that tries the stream again.
const livestreamRetryDelay = 2 * 60_000
const livestreamOfflineUntil = ref<number | null>(null)
const onLivestreamOffline = () => {
  livestreamOfflineUntil.value =
    deviceNow.value.getTime() + livestreamRetryDelay
}
// a new url may well be online
watch(
  () => settings.value.config.livestreamUrl,
  () => {
    livestreamOfflineUntil.value = null
  },
)
const isLivestreamOffline = computed(
  () =>
    livestreamOfflineUntil.value !== null &&
    deviceNow.value.getTime() < livestreamOfflineUntil.value,
)
const isLivestreamKept = computed(
  () =>
    settings.value.config.screenPanels.includes('livestream') &&
    Boolean(settings.value.config.livestreamUrl) &&
    !isLivestreamOffline.value,
)

const customPanelsById = computed(
  () => new Map(customPanels.value.map((panel) => [panel.id, panel])),
)
// The setting may name a panel the public list leaves out (a draft, one not started yet or ended, or one this screen's
// list doesn't know yet). isEmpty skips it like an empty panel, so a setting with only such panels shows the idle
// screen instead of falling back to the default panels, which the orga did not pick.
const rotationPanels = computed(() => settings.value.config.screenPanels)

const isEmpty = (panel: ScreenPanelEntry) => {
  if (isCustomPanel(panel)) {
    return isCustomPanelEmpty(
      customPanelsById.value.get(customPanelId(panel)),
      serverNow.value,
    )
  }
  switch (panel) {
    case 'nowNext':
      return running.value.length === 0 && next.value === null
    case 'announcement':
      return announcement.value === null
    case 'tournaments':
      return liveMatches.value.length === 0
    case 'playing':
      return playing.value.length === 0
    case 'duty':
      return (
        dutyRunning.value.length === 0 &&
        dutyNext.value === null &&
        !(duty.value?.openTickets ?? 0)
      )
    case 'poll':
      return shownPoll.value === null
    case 'seating':
      return !seatingPlan.value
    case 'sponsors':
      return sponsors.value.length === 0
    case 'qrCode':
      // the address of the screen is always there to encode
      return false
    case 'livestream':
      return !settings.value.config.livestreamUrl || isLivestreamOffline.value
  }
}

const { current, isHeld, show, hold, release } = useScreenRotation(
  rotationPanels,
  computed(() => settings.value.config.screenInterval),
  isEmpty,
)

const customPanel = computed(() =>
  current.value !== null && isCustomPanel(current.value)
    ? (customPanelsById.value.get(customPanelId(current.value)) ?? null)
    : null,
)

// The qrCode panel shows the same code large, and the corner would cover the livestream's layer, like the clock, so
// the corner leaves both out.
const isCornerShown = computed(
  () =>
    settings.value.config.screenQrCorner &&
    current.value !== 'qrCode' &&
    current.value !== 'livestream',
)

const { isUnlocked, unlock, play: playChime } = useScreenChime()
const onUnlock = () => {
  if (!isUnlocked.value) {
    void unlock()
  }
}

type RunningTakeover = AnnouncementEntry & { takeoverUntil: string }

const takeover = ref<RunningTakeover | null>(null)
// The newest announcement whose takeover has not ended holds the screen, also one that began before this load, which
// then holds for the remaining time only. A newer one replaces a running one at once. When the held one runs out,
// ends early or is deleted, the screen picks again, so an older one that still runs takes over, as on a screen that
// loads now.
// The id of the newest takeover that chimed. Takeovers are only made by sending an announcement, so a higher id is a
// newer one, and an older one that comes back (the newer ran out, ended early or was deleted) stays silent whichever
// path picks it.
let newestChimedId: number | null = null
// A restore (the command line's too, which sends the screen no reload) can bring back lower ids, so the next takeover
// could get an id the screen already chimed for. The mark therefore never stays above the newest loaded id: a deleted
// newest one lowers it as well, which is harmless, as every older one that could come back is at most that id.
const lowerChimedMark = (list: ListAnnouncementsPayloadSchema) => {
  if (newestChimedId === null) {
    return
  }
  const newestLoadedId = Math.max(0, ...list.announcements.map(({ id }) => id))
  newestChimedId = Math.min(newestChimedId, newestLoadedId)
}
const selectTakeover = (list: ListAnnouncementsPayloadSchema) => {
  const ongoing =
    list.announcements.find(
      (entry): entry is RunningTakeover =>
        entry.takeoverUntil !== null &&
        Date.parse(entry.takeoverUntil) - clockOffset.value > Date.now(),
    ) ?? null
  if (ongoing === null) {
    if (takeover.value !== null) {
      takeover.value = null
      release()
    }
    return
  }
  if (
    takeover.value?.id === ongoing.id &&
    takeover.value.takeoverUntil === ongoing.takeoverUntil
  ) {
    return
  }
  takeover.value = ongoing
  hold(
    'announcement',
    new Date(Date.parse(ongoing.takeoverUntil) - clockOffset.value),
    onTakeoverExpired,
  )
  // an older one that comes back is no news, so it has no chime
  if (newestChimedId === null || ongoing.id > newestChimedId) {
    newestChimedId = ongoing.id
    playChime()
  }
}
function onTakeoverExpired() {
  takeover.value = null
  if (announcementList.value) {
    selectTakeover(announcementList.value)
  }
}
watch(
  announcementList,
  (list) => {
    if (!list) {
      return
    }
    syncClock(list.serverTime)
    lowerChimedMark(list)
    selectTakeover(list)
  },
  { immediate: true },
)

// A new announcement does not wait for its turn. What the first load brings is no news and rotates as usual, and
// an older one that comes back on show (the newest was deleted) is no news either.
let newestSeenAt: number | null = null
watch(
  () => announcementList.value?.announcements[0]?.createdAt,
  (createdAt) => {
    if (createdAt === undefined) {
      return
    }
    const time = new Date(createdAt).getTime()
    const isNews = newestSeenAt !== null && time > newestSeenAt
    newestSeenAt = Math.max(newestSeenAt ?? time, time)
    if (isNews) {
      show('announcement')
    }
  },
  { immediate: true },
)
</script>

<style lang="scss" scoped>
.screen-page {
  // a portrait screen gets a smaller tile, so the panel keeps its width
  --qr-corner: min(20vh, 28vw);

  position: relative;
  height: 100%;
  padding: 3vh 3vw;
}

.screen-page__panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  // The layout hides what does not fit. Safe keeps an overflowing panel at the top, so the bottom is cut and not the
  // label at the top, the panels count what they leave out to fit.
  justify-content: safe center;
  height: 100%;
}

// The corner code sits on its own layer, so the panel leaves its room at the right and the content is not hidden by it.
.screen-page__panel--corner {
  padding-right: calc(var(--qr-corner) + 2vw);
}

.screen-page__qr {
  position: absolute;
  right: 3vw;
  bottom: 3vh;
  z-index: 5;
}

.screen-page__name {
  // Every size on the screen grows with the width up to the same share of the height (vh = vw * 16 / 9), so a 4K kiosk
  // gets large text, an ultrawide one does not run out of height, and a portrait one keeps following its width. The
  // rem is a floor for a phone, and there is no cap, which made the text small on a large kiosk.
  font-size: max(2rem, min(6vw, 10.7vh));
  text-align: center;
}

.screen-page__sound {
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.6vw, 2.8vh));
}

.screen-page__livestream {
  position: absolute;
  inset: 3vh 3vw;
}

.screen-page__corner {
  position: absolute;
  top: 3vh;
  right: 3vw;
  display: flex;
  align-items: baseline;
  gap: 1.5vw;
}

// dim, it tells the hall the data may be old without taking over the screen
.screen-page__offline {
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.6vw, 2.8vh));
}
</style>
