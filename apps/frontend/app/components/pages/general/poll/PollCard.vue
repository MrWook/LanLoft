<template>
  <LayoutWidget
    :title="poll.title"
    :enable-content-actions="canVote"
    wrap-title
    class="poll-card"
    data-testid="poll-card"
  >
    <template #widget-header-action>
      <ButtonEdit
        v-if="$polls.isAllowedToUpdate.value"
        :label="poll.title"
        @click.stop="$emit('edit', poll)"
      />
      <VBtn
        v-if="isOpen && $polls.isAllowedToClose.value"
        :icon="mdiTimerOffOutline"
        :aria-label="$t('pages.poll.close')"
        :title="$t('pages.poll.close')"
        data-testid="button-close-poll"
        density="compact"
        variant="plain"
        @click.stop="$emit('close', poll)"
      />
      <ButtonDelete
        v-if="$polls.isAllowedToDelete.value"
        :label="poll.title"
        @click.stop="$emit('delete', poll)"
      />
    </template>
    <template #widget-content>
      <div class="poll-card__meta text-body-2 text-medium-emphasis">
        <span data-testid="poll-expires">
          {{ $t(isOpen ? 'pages.poll.endsAt' : 'pages.poll.endedAt') }}
          <time :datetime="poll.expires">
            {{ $d(new Date(poll.expires), 'dateDayTime') }}
          </time>
          <template v-if="timeLeft !== null">
            ({{ $t('pages.poll.closesIn', { time: timeLeft }) }})
          </template>
        </span>
        <span data-testid="poll-voters">
          {{ $t('pages.poll.voters', poll.voters) }}
        </span>
      </div>
      <div class="poll-card__chips">
        <VChip
          v-if="poll.multiSelect"
          size="small"
          data-testid="poll-multi-select"
        >
          {{ $t('pages.poll.multiSelect') }}
        </VChip>
        <VChip
          v-if="hasVoted"
          :prepend-icon="mdiCheck"
          color="primary"
          size="small"
          data-testid="poll-voted"
        >
          {{ $t('pages.poll.voted') }}
        </VChip>
      </div>
      <p
        v-if="poll.description"
        class="poll-card__description"
        data-testid="poll-description"
      >
        {{ poll.description }}
      </p>

      <fieldset v-if="canVote" class="poll-card__choices">
        <legend class="d-sr-only">{{ poll.title }}</legend>
        <template v-if="poll.multiSelect">
          <VCheckbox
            v-for="item in poll.items"
            :key="item.id"
            v-model="selectedItemIds"
            :value="item.id"
            :label="item.name"
            density="compact"
            hide-details
            data-testid="poll-option"
          />
        </template>
        <VRadioGroup
          v-else
          v-model="selectedItemId"
          density="compact"
          hide-details
        >
          <VRadio
            v-for="item in poll.items"
            :key="item.id"
            :value="item.id"
            :label="item.name"
            data-testid="poll-option"
          />
        </VRadioGroup>
        <p
          class="text-body-2 text-medium-emphasis mt-2"
          data-testid="poll-results-after-vote"
        >
          {{ $t('pages.poll.resultsAfterVote') }}
        </p>
      </fieldset>
      <p
        v-else-if="voteHint"
        class="text-body-2 text-medium-emphasis mt-4"
        data-testid="poll-vote-hint"
      >
        {{ $t(voteHint) }}
      </p>

      <PollResults
        v-if="hasResults"
        :items="poll.items"
        :own-votes="poll.ownVotes"
        class="mt-4"
      />
    </template>
    <template #widget-content-action>
      <OfflineLock class="flex-grow-1">
        <VBtn
          :disabled="chosenItemIds.length === 0 || isOffline"
          :loading="isVoting"
          color="primary"
          variant="flat"
          class="flex-grow-1"
          data-testid="poll-vote"
          @click="vote"
        >
          {{ $t('pages.poll.vote') }}
        </VBtn>
      </OfflineLock>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiCheck, mdiTimerOffOutline } from '@mdi/js'
import OfflineLock from '~/components/common/OfflineLock.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import PollResults from '~/components/pages/general/poll/PollResults.vue'
import useOnlineState from '~/composables/useOnlineState'
import usePolls from '~/composables/pages/general/usePolls'
import formatTimeLeft from '~/utils/formatTimeLeft'
import useUser from '~/composables/useUser'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'

interface Props {
  poll: PollEntry
  // by the clock of the server, see pages/general/poll.vue
  isOpen: boolean
  // the server's time in milliseconds, for the countdown of an open poll
  now?: number
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  voted: [poll: PollEntry]
  edit: [poll: PollEntry]
  close: [poll: PollEntry]
  delete: [poll: PollEntry]
}>()

const $polls = usePolls()
const { isOffline } = useOnlineState()
const $i18n = useI18n()

const timeLeft = computed(() =>
  props.isOpen && props.now !== undefined
    ? formatTimeLeft(props.poll.expires, new Date(props.now), $i18n.t)
    : null,
)
const { user } = useUser()

// Set once the server took the vote, since the poll's ownVotes arrive only with the page's refresh: until then the
// choices and the button would stay and take a second vote.
const isVoteSent = ref(false)
const hasVoted = computed(
  () => isVoteSent.value || props.poll.ownVotes.length > 0,
)
// a vote is final, so the choices show only until the user voted
const canVote = computed(
  () => props.isOpen && !hasVoted.value && $polls.isAllowedToVote.value,
)
// the server sends the counts once the user voted or the poll closed
const hasResults = computed(() =>
  props.poll.items.every((item) => item.votes !== null),
)

const voteHint = computed(() => {
  if (!props.isOpen || hasVoted.value || $polls.isAllowedToVote.value) {
    return null
  }
  return user.value.isLoggedIn
    ? 'pages.poll.noVotePermission'
    : 'pages.poll.loginToVote'
})

const selectedItemId = ref<number | null>(null)
const selectedItemIds = ref<number[]>([])
const chosenItemIds = computed(() => {
  if (props.poll.multiSelect) {
    return selectedItemIds.value
  }
  return selectedItemId.value === null ? [] : [selectedItemId.value]
})

// The card outlives a logout and the next login on a shared machine, and the vote sent and the choices belonged to the
// user before, whose "You voted" would hide the choices from the next one.
watch(
  () => user.value.userId,
  () => {
    isVoteSent.value = false
    selectedItemId.value = null
    selectedItemIds.value = []
  },
)

const isVoting = ref(false)
const vote = async () => {
  if (isVoting.value || chosenItemIds.value.length === 0) {
    return
  }
  isVoting.value = true
  const success = await $polls.apiVote(props.poll.id, {
    itemIds: chosenItemIds.value,
  })
  isVoting.value = false
  if (success) {
    isVoteSent.value = true
    $emit('voted', props.poll)
  }
}
</script>

<style lang="scss" scoped>
.poll-card {
  // the actions stay at the bottom, so the vote buttons of a row line up
  display: flex;
  flex-direction: column;

  :deep(.v-card-text) {
    flex-grow: 1;
  }
}

.poll-card__meta {
  display: flex;
  flex-wrap: wrap;
  column-gap: 16px;
  row-gap: 4px;
}

.poll-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;

  &:empty {
    display: none;
  }
}

.poll-card__description {
  margin-top: 12px;
  // keeps the line breaks of the description
  white-space: pre-line;
}

.poll-card__choices {
  margin-top: 12px;
  border: 0;
  padding: 0;
  min-width: 0;
}
</style>
