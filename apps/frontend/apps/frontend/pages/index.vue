<template>
  <div>
    <VCard
      v-for="(element, index) in activeElements"
      :key="element.props.showMoreLink"
      variant="text"
      :data-testid="`home-${element.name}`"
    >
      <component :is="element.component" v-bind="element.props" class="mb-2" />
      <VDivider
        v-if="index !== activeElements.length - 1"
        thickness="5"
        class="mb-2"
      />
    </VCard>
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

const $settings = useSettings()

const checkIsPageActive = (path: string) => {
  return $settings.isPageActive(path, $settings.settings.value.menu)
}

const elements = [
  {
    name: 'playing',
    component: PlayingStats,
    props: {
      showMoreLink: '/gaming/playing',
    },
  },
  {
    name: 'faq',
    component: PageFaq,
    path: '/general/faq',
    props: {
      showMoreLink: '/general/faq',
      disableCta: true,
      isPreview: true,
    },
  },
  {
    name: 'server',
    component: PageServer,
    path: '/gaming/server',
    props: {
      showMoreLink: '/gaming/server',
      disableCta: true,
      maxEntries: 4,
    },
  },
  {
    name: 'gameInformation',
    component: PageGameInformation,
    path: '/gaming/gameInformation',
    props: {
      showMoreLink: '/gaming/gameInformation',
      disableCta: true,
      maxEntries: 4,
    },
  },
  {
    name: 'rules',
    component: PageRules,
    path: '/general/rules',
    props: {
      showMoreLink: '/general/rules',
      disableCta: true,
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
