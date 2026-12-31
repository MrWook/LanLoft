<template>
  <!-- separated by space only, each section starts with its own header -->
  <div class="home-sections">
    <!-- the sections head themselves, the page needs its own title for screen readers -->
    <h1 class="d-sr-only" data-testid="home-title">
      {{ $settings.settings.value.config.name }}
    </h1>
    <section
      v-for="element in activeElements"
      :key="element.props.showMoreLink"
      :data-testid="`home-${element.name}`"
    >
      <component :is="element.component" v-bind="element.props" />
    </section>
  </div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import useSettings from '~/composables/useSettings'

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

const $settings = useSettings()

const checkIsPageActive = (path: string) => {
  return $settings.isPageActive(path, $settings.settings.value.menu)
}

// what is happening right now first, the question the home page answers
const elements = [
  {
    name: 'nowNext',
    component: TimetableNowNext,
    props: {
      showMoreLink: '/gaming/timetable',
      maxEntries: 3,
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
]

const activeElements = computed(() => {
  return elements.filter((element) =>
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
}
</style>
