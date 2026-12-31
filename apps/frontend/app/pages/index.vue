<template>
  <!-- separated by space only, each section starts with its own header -->
  <div class="home-sections">
    <!-- the sections head themselves, the page needs its own title for screen readers -->
    <h1 class="d-sr-only" data-testid="home-title">
      {{ $settings.settings.value.config.name }}
    </h1>
    <section
      v-for="element in activeElements"
      :key="element.name"
      :data-testid="`home-${element.name}`"
    >
      <component :is="element.component" v-bind="element.props" />
    </section>
  </div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import useSettings from '~/composables/useSettings'
import AnnouncementsSection from '~/components/pages/general/AnnouncementsSection.vue'
import FirstStepsSection from '~/components/pages/general/FirstStepsSection.vue'
import MyWeekendSection from '~/components/pages/general/weekend/MyWeekendSection.vue'
import SponsorsSection from '~/components/pages/general/SponsorsSection.vue'

// Async so that only the sections of active pages are loaded
const PageServer = defineAsyncComponent(
  () => import('~/components/pages/gaming/PageServer.vue'),
)
const PageGameInformation = defineAsyncComponent(
  () =>
    import('~/components/pages/gaming/gameInformation/PageGameInformation.vue'),
)
const PageFaq = defineAsyncComponent(
  () => import('~/components/pages/general/PageFaq.vue'),
)
const PageRules = defineAsyncComponent(
  () => import('~/components/pages/general/PageRules.vue'),
)
const PlayingStats = defineAsyncComponent(
  () => import('~/components/playingStats.vue'),
)
const TimetableNowNext = defineAsyncComponent(
  () => import('~/components/pages/gaming/timetable/TimetableNowNext.vue'),
)

const GameSearchSection = defineAsyncComponent(
  () => import('~/components/pages/gaming/gameSearch/GameSearchSection.vue'),
)
const TournamentsSection = defineAsyncComponent(
  () => import('~/components/pages/gaming/tournaments/TournamentsSection.vue'),
)

const $settings = useSettings()

const checkIsPageActive = (path: string) => {
  return $settings.isPageActive(path, $settings.menu.value)
}

// the announcements first, then what is happening right now, the question the home page answers
const elements = [
  {
    name: 'announcements',
    component: AnnouncementsSection,
    props: {
      maxEntries: 5,
    },
  },
  // before the viewer's own sections, which would push it down by a screen and more on a phone
  {
    name: 'nowNext',
    component: TimetableNowNext,
    props: {
      showMoreLink: '/gaming/timetable',
      maxEntries: 3,
    },
  },
  // the viewer's own part of the weekend, which hides itself without any, before the first steps as
  // a match to play is more urgent
  {
    name: 'weekend',
    component: MyWeekendSection,
    props: {},
  },
  // where to start for a guest who just arrived, until they hide it
  {
    name: 'firstSteps',
    component: FirstStepsSection,
    props: {},
  },
  {
    name: 'gameSearch',
    component: GameSearchSection,
    props: {
      showMoreLink: '/gaming/gameSearch',
      maxEntries: 4,
    },
  },
  {
    name: 'tournaments',
    component: TournamentsSection,
    props: {
      showMoreLink: '/gaming/tournaments',
    },
  },
  {
    name: 'playing',
    component: PlayingStats,
    props: {
      showMoreLink: '/gaming/playing',
      maxEntries: 4,
    },
  },
  {
    name: 'faq',
    component: PageFaq,
    path: '/general/faq',
    props: {
      showMoreLink: '/general/faq',
      isPreview: true,
      maxEntries: 5,
    },
  },
  {
    name: 'server',
    component: PageServer,
    path: '/gaming/server',
    props: {
      showMoreLink: '/gaming/server',
      isPreview: true,
      maxEntries: 4,
    },
  },
  {
    name: 'gameInformation',
    component: PageGameInformation,
    path: '/gaming/gameInformation',
    props: {
      showMoreLink: '/gaming/gameInformation',
      isPreview: true,
      maxEntries: 4,
    },
  },
  {
    name: 'rules',
    component: PageRules,
    path: '/general/rules',
    props: {
      showMoreLink: '/general/rules',
      isPreview: true,
      maxEntries: 3,
    },
  },
  // the thank-you for the sponsors comes last, and hides itself without any
  {
    name: 'sponsors',
    component: SponsorsSection,
    props: {},
  },
]

// a section without a page behind it, the announcements, the weekend and the sponsors, is always active
const activeElements = computed(() => {
  return elements.filter(
    (element) =>
      !element.props.showMoreLink ||
      checkIsPageActive(element.props.showMoreLink),
  )
})
</script>

<style lang="scss" scoped>
// a gap instead of margins, which would collapse with the negative margins of the rows in the sections
.home-sections {
  display: flex;
  flex-direction: column;
  gap: 32px;

  // a section that renders nothing, e.g. the announcements without any, leaves no gap
  > section:empty {
    display: none;
  }
}
</style>
