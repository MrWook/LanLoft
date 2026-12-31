<template>
  <div class="chat-search">
    <VTextField
      v-model="query"
      :label="$t('pages.chat.search')"
      :prepend-inner-icon="mdiMagnify"
      :maxlength="CHAT_SEARCH_MAX_LENGTH"
      clearable
      hide-details
      density="compact"
      variant="outlined"
      data-testid="chat-search-input"
    />

    <div v-if="isSearching" class="chat-search-results">
      <p
        v-if="!hasAnswer"
        class="chat-search-note text-medium-emphasis"
        data-testid="chat-search-loading"
      >
        {{ $t('pages.chat.searching') }}
      </p>
      <template v-else>
        <section v-if="users.length > 0" data-testid="chat-search-users">
          <h2 class="chat-search-title">{{ $t('pages.chat.searchPeople') }}</h2>
          <ul class="chat-search-list">
            <li v-for="found in users" :key="found.id">
              <button
                type="button"
                class="chat-search-row"
                data-testid="chat-search-user"
                @click="pickUser(found.id)"
              >
                <ChatMarkedText
                  :parts="splitByTerm(found.nickname, searchedTerm)"
                />
              </button>
            </li>
          </ul>
        </section>

        <section v-if="groups.length > 0" data-testid="chat-search-groups">
          <h2 class="chat-search-title">
            {{ $t('pages.chat.sectionGroups') }}
          </h2>
          <ul class="chat-search-list">
            <li v-for="found in groups" :key="found.id">
              <button
                type="button"
                class="chat-search-row"
                data-testid="chat-search-group"
                @click="pickGroup(found.id)"
              >
                <ChatMarkedText
                  :parts="splitByTerm(found.name, searchedTerm)"
                />
              </button>
            </li>
          </ul>
        </section>

        <section v-if="messages.length > 0" data-testid="chat-search-messages">
          <h2 class="chat-search-title">
            {{ $t('pages.chat.searchMessages') }}
          </h2>
          <ul class="chat-search-list">
            <li v-for="hit in messages" :key="hit.id">
              <button
                type="button"
                class="chat-search-row chat-search-hit"
                data-testid="chat-search-message"
                @click="emit('pickMessage', hit.conversationId, hit.id)"
              >
                <span class="chat-search-meta text-caption">
                  {{ conversationLabel(hit) }} · {{ hit.authorName }} ·
                  {{ $d(new Date(hit.createdAt), 'dateDayTime') }}
                </span>
                <span class="chat-search-excerpt">
                  <ChatMarkedText :parts="partsOf(hit)" />
                </span>
              </button>
            </li>
          </ul>
          <VBtn
            v-if="hasMore"
            size="small"
            variant="text"
            block
            :loading="isLoadingMore"
            data-testid="chat-search-more"
            @click="loadMore"
          >
            {{ $t('pages.chat.searchMore') }}
          </VBtn>
        </section>

        <p
          v-if="isEmpty"
          class="chat-search-note text-medium-emphasis"
          data-testid="chat-search-empty"
        >
          {{ $t('pages.chat.searchEmpty') }}
        </p>
      </template>
    </div>
    <p
      v-else-if="term.length > 0"
      class="chat-search-note text-medium-emphasis"
      data-testid="chat-search-hint"
    >
      {{ $t('pages.chat.searchHint', { count: CHAT_SEARCH_MIN_LENGTH }) }}
    </p>
  </div>
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import { useDebounceFn } from '@vueuse/core'
import {
  CHAT_SEARCH_MAX_LENGTH,
  CHAT_SEARCH_MIN_LENGTH,
  CHAT_SEARCH_PAGE_LIMIT,
  type ChatSearchMessage,
  type ChatSearchPayload,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMarkedText from '~/components/pages/general/chat/ChatMarkedText.vue'
import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import {
  excerptAround,
  plainChatText,
  splitByTerm,
} from '~/utils/chatPlainText'

// The wait after the last keystroke, so typing a word costs one request
const SEARCH_DEBOUNCE_MS = 300

interface Props {
  nicknameOf: (userId: number) => string | undefined
}

const props = defineProps<Props>()

interface Emits {
  pickUser: [userId: number]
  pickGroup: [id: number]
  pickMessage: [conversationId: number, messageId: number]
}

const emit = defineEmits<Emits>()
// the sidebar hides its conversations while the results are shown
const isSearching = defineModel<boolean>('isSearching', { default: false })
const $i18n = useI18n()

// the clear button of the field sets null
const query = ref<string | null>('')
const searchedTerm = ref('')
const users = ref<ChatSearchPayload['users']>([])
const groups = ref<ChatSearchPayload['groups']>([])
const messages = ref<ChatSearchMessage[]>([])
const hasAnswer = ref(false)
const hasMore = ref(false)
const isLoadingMore = ref(false)

const term = computed(() => (query.value ?? '').trim())
const isEmpty = computed(
  () =>
    users.value.length === 0 &&
    groups.value.length === 0 &&
    messages.value.length === 0,
)

const newestSearch = useNewestRequest()
const search = async (text: string) => {
  const payload = await newestSearch(() =>
    useApiCall<ChatSearchPayload>('/general/chat/search', {
      query: { q: text },
    }),
  )
  // a superseded search answers nothing, and a failed one ends the loading line with an empty answer
  if (payload === undefined) {
    return
  }
  if (!payload) {
    searchedTerm.value = text
    users.value = []
    groups.value = []
    messages.value = []
    hasMore.value = false
    hasAnswer.value = true
    return
  }
  searchedTerm.value = text
  users.value = payload.users
  groups.value = payload.groups
  messages.value = payload.messages
  hasMore.value = payload.messages.length >= CHAT_SEARCH_PAGE_LIMIT
  hasAnswer.value = true
}

const searchDebounced = useDebounceFn(search, SEARCH_DEBOUNCE_MS)

watch(term, (text) => {
  isSearching.value = text.length >= CHAT_SEARCH_MIN_LENGTH
  if (!isSearching.value) {
    hasAnswer.value = false
    return
  }
  // a new term shows the loading line instead of the hits of the old one
  if (text !== searchedTerm.value) {
    hasAnswer.value = false
  }
  void searchDebounced(text)
})

const loadMore = async () => {
  const last = messages.value.at(-1)
  if (last === undefined || isLoadingMore.value) {
    return
  }
  const text = searchedTerm.value
  isLoadingMore.value = true
  try {
    const payload = await useApiCall<ChatSearchPayload>(
      '/general/chat/search',
      {
        query: { q: text, before: last.id },
      },
    )
    // the term changed while the page loaded
    if (!payload || text !== searchedTerm.value) {
      return
    }
    messages.value = [...messages.value, ...payload.messages]
    hasMore.value = payload.messages.length >= CHAT_SEARCH_PAGE_LIMIT
  } finally {
    isLoadingMore.value = false
  }
}

const clear = () => {
  query.value = ''
}
const pickUser = (userId: number) => {
  emit('pickUser', userId)
  clear()
}
const pickGroup = (id: number) => {
  emit('pickGroup', id)
  clear()
}

const partsOf = (hit: ChatSearchMessage) =>
  splitByTerm(
    excerptAround(
      plainChatText(
        hit.body,
        props.nicknameOf,
        $i18n.t('pages.chat.unknownUser'),
      ),
      searchedTerm.value,
    ),
    searchedTerm.value,
  )

const conversationLabel = (hit: ChatSearchMessage) => {
  const name = hit.conversationName ?? $i18n.t('pages.chat.unknownUser')
  return hit.conversationKind === ChatConversationKind.ROOM ? `# ${name}` : name
}
</script>

<style scoped>
.chat-search {
  padding: 12px 8px 4px;
}

.chat-search-title {
  padding: 12px 8px 4px;
  color: rgb(var(--v-theme-dim));
  font-family: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  line-height: 1.5;
  text-transform: uppercase;
}

.chat-search-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.chat-search-note {
  padding: 8px;
}

/* a plain button, so the browser's grey button face and border have to go */
.chat-search-row {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 36px;
  padding: 6px 8px;
  border: 0;
  background: none;
  text-align: left;
}

.chat-search-row:hover {
  background: rgb(var(--v-theme-surface-bright));
}

.chat-search-meta {
  color: rgb(var(--v-theme-dim));
}

.chat-search-excerpt {
  overflow-wrap: anywhere;
}
</style>
