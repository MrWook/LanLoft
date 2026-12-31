<template>
  <LayoutWidget
    v-if="isAllowed"
    :title="$t('pages.profile.gameFollows.title')"
    :enable-header="true"
    :enable-content="true"
    data-testid="profile-game-follows"
  >
    <template #widget-content>
      <p class="mb-2">{{ $t('pages.profile.gameFollows.hint') }}</p>
      <p v-if="isLoadFailed" class="text-medium-emphasis">
        {{ $t('fetch.loadFailed') }}
      </p>
      <p
        v-else-if="follows.length === 0"
        class="text-medium-emphasis"
        data-testid="profile-game-follows-none"
      >
        {{ $t('pages.profile.gameFollows.none') }}
      </p>
      <VList v-else density="compact">
        <VListItem v-for="name in follows" :key="name" :title="name">
          <template #append>
            <VBtn
              variant="text"
              :disabled="isPending(name)"
              :aria-label="$t('pages.gameFollow.unfollow', { name })"
              data-testid="profile-game-follows-remove"
              @click="toggle(name)"
            >
              {{ $t('pages.profile.gameFollows.unfollow') }}
            </VBtn>
          </template>
        </VListItem>
      </VList>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import useGameFollows from '~/composables/useGameFollows'

const { follows, isAllowed, isLoadFailed, isPending, load, toggle } =
  useGameFollows()

// The profile page does not follow the games live, so the list is read once when the card opens and then changed here.
onMounted(() => {
  load().catch((error: unknown) => {
    console.error(error)
  })
})
</script>
