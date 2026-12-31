<template>
  <!-- nothing without sponsors, so a party without any shows no empty heading -->
  <VRow v-if="sponsors.length" data-testid="sponsors-section">
    <VCol cols="12">
      <LayoutWidgetPageHeader name="sponsors" is-section />
    </VCol>
    <VCol cols="12">
      <ul class="sponsors-list">
        <li
          v-for="sponsor in sponsors"
          :key="sponsor.id"
          class="sponsors-list__entry"
          data-testid="sponsor-entry"
        >
          <component
            :is="sponsor.link ? 'a' : 'span'"
            :href="sponsor.link ? clickUrl(sponsor.id) : undefined"
            :target="sponsor.link ? '_blank' : undefined"
            :rel="sponsor.link ? 'noopener' : undefined"
            class="sponsors-list__item"
          >
            <img
              v-if="sponsor.logoUrl"
              :src="sponsorLogoUrl(sponsor.logoUrl)"
              :alt="sponsor.name"
              class="sponsors-list__logo"
            />
            <span v-else class="sponsors-list__name">{{ sponsor.name }}</span>
          </component>
        </li>
      </ul>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import useSponsors from '~/composables/pages/general/useSponsors'
import sponsorLogoUrl from '~/utils/sponsorLogoUrl'

const { sponsors } = await useSponsors()

// The click goes through the backend, which counts it and redirects to the sponsor's link.
const $config = useRuntimeConfig()
const clickUrl = (id: number): string => {
  return `${$config.public.apiUrl}/api/general/sponsors/${id}/go`
}
</script>

<style lang="scss" scoped>
.sponsors-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 24px 40px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.sponsors-list__item {
  display: block;
  color: inherit;
  text-decoration: none;
}

a.sponsors-list__item:hover,
a.sponsors-list__item:focus-visible {
  text-decoration: underline;
}

.sponsors-list__logo {
  display: block;
  max-width: 200px;
  max-height: 80px;
  object-fit: contain;
}

.sponsors-list__name {
  font-size: 1.25rem;
  font-weight: 600;
  // a long name does not widen the page
  overflow-wrap: anywhere;
}
</style>
