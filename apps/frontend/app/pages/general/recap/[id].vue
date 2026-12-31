<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="recap"
        :title="party?.name ?? $t('pages.recap.header')"
      >
        <template #prepend>
          <VBtn
            to="/general/recap"
            :icon="mdiArrowLeft"
            :aria-label="$t('pages.recap.back')"
            variant="text"
          />
        </template>
      </LayoutWidgetPageHeader>
      <p
        v-if="party"
        class="text-body-2 text-medium-emphasis"
        data-testid="party-days"
      >
        {{ formatPartyDate(party.start, locale) }} –
        {{ formatPartyDate(party.end, locale) }}
      </p>
    </VCol>
    <VCol v-if="party" cols="12">
      <PartyRecap :recap="party.recap" />
    </VCol>
    <VCol v-else-if="loadState === 'notFound'" cols="12">
      <p class="text-medium-emphasis" data-testid="party-not-found">
        {{ $t('pages.recap.notFound') }}
      </p>
    </VCol>
    <VCol v-else-if="loadState === 'failed'" cols="12">
      <LoadFailed :on-retry="load" />
    </VCol>
    <!-- The party loads in the browser, so the server renders this too. -->
    <VCol v-else cols="12" data-testid="party-loading">
      <VProgressCircular
        indeterminate
        :aria-label="$t('pages.recap.loadingParty')"
      />
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiArrowLeft } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import PartyRecap from '~/components/pages/general/PartyRecap.vue'
import useParties from '~/composables/pages/general/useParties'
import formatPartyDate from '~/utils/formatPartyDate'
import type { PartyDetailPayload } from '@repo/shared/src/api/general/parties/partyDetail.schema'

const $i18n = useI18n()
const { locale } = $i18n

const party = ref<PartyDetailPayload | null>(null)
// Tells a party that is still loading from one that does not exist and from a request that failed, which only a retry
// helps.
const loadState = ref<'loading' | 'notFound' | 'failed' | 'loaded'>('loading')

const $parties = useParties()
const id = String(useRoute().params.id)
const load = async (): Promise<void> => {
  // An id that is no number names no party, so the page says so without asking the server for /parties/NaN.
  if (!/^[1-9]\d*$/.test(id)) {
    loadState.value = 'notFound'
    return
  }
  // A retry keeps the failed state on screen until the answer arrives, so the retry button stays where the focus is.
  const answer = await $parties.apiDetail(Number(id))
  switch (answer.status) {
    case 'found':
      party.value = answer.party
      loadState.value = 'loaded'
      break
    case 'notFound':
    case 'failed':
      loadState.value = answer.status
      break
    default: {
      const unhandled: never = answer
      throw new Error(`Unhandled answer ${String(unhandled)}`)
    }
  }
}
// the money of the recap depends on the login, so the browser loads it
onMounted(load)

useHead({
  title: computed(() => party.value?.name ?? $i18n.t('menu.party.recap')),
})
</script>
