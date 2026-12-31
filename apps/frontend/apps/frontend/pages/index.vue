<template>
  <div>
    <template
      v-for="(element, index) in elements"
      :key="element.props.showMoreLink"
    >
      <VCard
        v-if="checkIsPageActive(element.props.showMoreLink)"
        variant="text"
        :data-testid="`home-${element.name}`"
      >
        <component
          :is="element.component"
          v-bind="element.props"
          class="mb-2"
        />
        <VDivider
          v-if="index !== elements.length - 1"
          thickness="5"
          class="mb-2"
        />
      </VCard>
    </template>
  </div>
</template>

<script lang="ts" setup>
import useSettings from '@lan-loft/frontend/apps/frontend/composables/useSettings'
import PageServer from '~/components/pages/gaming/PageServer.vue'
import PageGameInformation from '~/components/pages/gaming/gameInformation/PageGameInformation.vue'
import PageFaq from '~/components/pages/general/PageFaq.vue'
import PageRules from '~/components/pages/general/PageRules.vue'
import PlayingStats from '~/components/playingStats.vue'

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
</script>
