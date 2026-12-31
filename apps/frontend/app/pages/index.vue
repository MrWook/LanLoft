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
import { defineAsyncComponent, type Component } from 'vue'
import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'
import useHomeLayout from '~/composables/pages/general/useHomeLayout'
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

interface HomeElement {
  component: Component
  // the page behind the section, which switches it off; a section without one is always active
  path?: string
  props: Record<string, unknown>
}

// the viewer's order only moves these, the announcements and the sponsors keep their places
const movableElements: Record<HomeSection, HomeElement> = {
  // what is happening right now, the question the home page answers
  nowNext: {
    component: TimetableNowNext,
    path: '/gaming/timetable',
    props: {
      showMoreLink: '/gaming/timetable',
      maxEntries: 3,
    },
  },
  // the viewer's own part of the weekend, which hides itself without any
  weekend: {
    component: MyWeekendSection,
    props: {},
  },
  // where to start for a guest who just arrived, until they hide it
  firstSteps: {
    component: FirstStepsSection,
    props: {},
  },
  gameSearch: {
    component: GameSearchSection,
    path: '/gaming/gameSearch',
    props: {
      showMoreLink: '/gaming/gameSearch',
      maxEntries: 4,
    },
  },
  tournaments: {
    component: TournamentsSection,
    path: '/gaming/tournaments',
    props: {
      showMoreLink: '/gaming/tournaments',
    },
  },
  playing: {
    component: PlayingStats,
    path: '/gaming/playing',
    props: {
      showMoreLink: '/gaming/playing',
      maxEntries: 4,
    },
  },
  faq: {
    component: PageFaq,
    path: '/general/faq',
    props: {
      showMoreLink: '/general/faq',
      isPreview: true,
      maxEntries: 5,
    },
  },
  server: {
    component: PageServer,
    path: '/gaming/server',
    props: {
      showMoreLink: '/gaming/server',
      isPreview: true,
      maxEntries: 4,
    },
  },
  gameInformation: {
    component: PageGameInformation,
    path: '/gaming/gameInformation',
    props: {
      showMoreLink: '/gaming/gameInformation',
      isPreview: true,
      maxEntries: 4,
    },
  },
  rules: {
    component: PageRules,
    path: '/general/rules',
    props: {
      showMoreLink: '/general/rules',
      isPreview: true,
      maxEntries: 3,
    },
  },
}

// Awaited so that the server renders the page in the viewer's layout.
const { sections } = await useHomeLayout()

// The announcements first and the thank-you for the sponsors last, which hides itself without any.
const activeElements = computed(() => [
  {
    name: 'announcements',
    component: AnnouncementsSection,
    props: { maxEntries: 5 },
  },
  ...sections.value
    .map((name) => ({ name, ...movableElements[name] }))
    // a section whose page is switched off stays away whatever the layout says
    .filter((element) => !element.path || checkIsPageActive(element.path)),
  { name: 'sponsors', component: SponsorsSection, props: {} },
])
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
