<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="board"
        :allowed="$board.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>

    <VCol cols="12">
      <!-- The fill shows the chosen chip, aria-pressed says it to a screen reader. -->
      <div
        class="board-filter"
        role="group"
        :aria-label="$t('pages.board.filter')"
      >
        <VChip
          :variant="$board.kindFilter.value === null ? 'flat' : 'outlined'"
          color="primary"
          :aria-pressed="$board.kindFilter.value === null"
          data-testid="board-filter-all"
          @click="$board.kindFilter.value = null"
        >
          {{ $t('pages.board.allKinds') }}
        </VChip>
        <VChip
          v-for="kind in BOARD_KIND_LIST"
          :key="kind"
          :variant="$board.kindFilter.value === kind ? 'flat' : 'outlined'"
          :color="BOARD_KINDS[kind].color"
          :prepend-icon="BOARD_KINDS[kind].icon"
          :aria-pressed="$board.kindFilter.value === kind"
          :data-testid="`board-filter-${kind}`"
          @click="$board.kindFilter.value = kind"
        >
          {{ $t(`pages.board.kinds.${kind}`) }}
        </VChip>
      </div>
    </VCol>

    <VCol v-if="hasLoans" cols="12">
      <LayoutWidget
        :title="$t('pages.board.myLoans')"
        wrap-title
        data-testid="board-loans"
      >
        <template #widget-content>
          <section v-if="$board.myLoans.value.lent.length">
            <h3 class="text-subtitle-2">{{ $t('pages.board.loansLent') }}</h3>
            <ul class="board-loans" data-testid="board-loans-lent">
              <li v-for="post in $board.myLoans.value.lent" :key="post.id">
                {{
                  $t('pages.board.loanLent', {
                    title: post.title,
                    name: post.borrower?.displayName ?? '',
                  })
                }}
              </li>
            </ul>
          </section>
          <section v-if="$board.myLoans.value.borrowed.length">
            <h3 class="text-subtitle-2">
              {{ $t('pages.board.loansBorrowed') }}
            </h3>
            <ul class="board-loans" data-testid="board-loans-borrowed">
              <li v-for="post in $board.myLoans.value.borrowed" :key="post.id">
                {{
                  $t('pages.board.loanBorrowed', {
                    title: post.title,
                    name: post.author.displayName,
                  })
                }}
              </li>
            </ul>
          </section>
        </template>
      </LayoutWidget>
    </VCol>

    <VCol v-if="$board.posts.value.length" cols="12">
      <LayoutWidgetGrid>
        <LayoutWidget
          v-for="post in $board.posts.value"
          :key="post.id"
          :title="post.title"
          :enable-content-actions="hasActions(post)"
          wrap-title
          :data-highlight-id="post.id"
          :class="{
            'board-post--resolved': post.resolvedAt !== null,
            'is-highlighted': highlightedId === String(post.id),
          }"
          class="board-post"
          data-testid="board-post"
        >
          <template #widget-title-prepend>
            <VIcon
              :icon="BOARD_KINDS[post.kind].icon"
              :color="BOARD_KINDS[post.kind].color"
              size="small"
            />
          </template>
          <template #widget-header-action>
            <ButtonEdit
              v-if="$board.canEdit(post)"
              :label="post.title"
              @click.stop="openEdit(post)"
            />
            <ButtonDelete
              v-if="$board.canDelete(post)"
              :label="post.title"
              @click.stop="onDelete(post)"
            />
          </template>
          <template #widget-content>
            <div class="board-post__chips">
              <VChip
                :color="BOARD_KINDS[post.kind].color"
                size="small"
                data-testid="board-kind-chip"
              >
                {{ $t(`pages.board.kinds.${post.kind}`) }}
              </VChip>
              <VChip
                v-if="post.resolvedAt !== null"
                :prepend-icon="mdiCheck"
                size="small"
                data-testid="board-resolved-chip"
              >
                {{ $t('pages.board.resolved') }}
              </VChip>
            </div>
            <p
              v-if="post.body"
              class="board-post__body"
              data-testid="board-post-body"
            >
              {{ post.body }}
            </p>
            <p
              v-if="post.borrower && post.lentAt"
              class="board-post__lent text-body-2"
              data-testid="board-lent"
            >
              {{
                $t('pages.board.lentTo', {
                  name: post.borrower.displayName,
                  since: $d(new Date(post.lentAt), 'dateDayTime'),
                })
              }}
            </p>
            <p
              v-if="$board.isDeleteLockedByLoan(post)"
              class="text-caption text-medium-emphasis mt-1 mb-0"
              data-testid="board-delete-locked"
            >
              {{ $t('pages.board.deleteLocked') }}
            </p>
            <p class="text-caption text-medium-emphasis mt-3 mb-0">
              {{
                $t('pages.board.postedBy', {
                  name: post.author.displayName,
                  date: $d(new Date(post.createdAt), 'dateDayTime'),
                })
              }}
            </p>
          </template>
          <template #widget-content-action>
            <VBtn
              v-if="canLendOut(post)"
              :prepend-icon="mdiAccountArrowRight"
              variant="text"
              data-testid="board-lend"
              @click="openLend(post)"
            >
              {{ $t('pages.board.lend') }}
            </VBtn>
            <VBtn
              v-if="canTakeBack(post)"
              :prepend-icon="mdiKeyboardReturn"
              variant="text"
              :loading="$board.isLendPending(post.id)"
              :disabled="$board.isLendPending(post.id)"
              data-testid="board-return"
              @click="askReturn(post)"
            >
              {{ $t('pages.board.returned') }}
            </VBtn>
            <VBtn
              v-if="
                $board.canRequestBorrow(post) &&
                $board.isBorrowRequested(post.id)
              "
              :prepend-icon="mdiCheck"
              variant="text"
              disabled
              data-testid="board-borrow-requested"
            >
              {{ $t('pages.board.askedToBorrow') }}
            </VBtn>
            <VBtn
              v-else-if="$board.canRequestBorrow(post)"
              :prepend-icon="mdiMessageQuestion"
              variant="text"
              data-testid="board-borrow-request"
              :disabled="$board.isBorrowRequestPending(post.id)"
              @click="$board.requestBorrow(post.id)"
            >
              {{ $t('pages.board.askToBorrow') }}
            </VBtn>
          </template>
        </LayoutWidget>
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else-if="$board.isLoadFailed.value" cols="12">
      <LoadFailed :on-retry="$board.load" />
    </VCol>

    <VCol v-else-if="$board.isLoaded.value" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="board-empty">
            <VIcon
              :icon="mdiBulletinBoard"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <template v-if="isFilteredEmpty">
              <div
                class="text-h6 text-grey-lighten-1"
                data-testid="board-no-match"
              >
                {{ $t('pages.board.noMatch') }}
              </div>
              <VBtn
                variant="text"
                color="primary"
                class="mt-2"
                data-testid="board-show-all"
                @click="$board.kindFilter.value = null"
              >
                {{ $t('pages.board.showAll') }}
              </VBtn>
            </template>
            <div v-else class="text-h6 text-grey-lighten-1">
              {{ $t('pages.board.noPosts') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <DialogBoardPost
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="$board.load"
      @edit="$board.load"
    />
    <DialogBoardLend
      v-model="isLendDialogOpen"
      :data="lendData"
      @lend="$board.load"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
    <!-- The return resolves the post and ends the loan, which only a new loan would undo. -->
    <DialogConfirm
      v-model="isReturnDialogOpen"
      :data="returnDialogData"
      :title="$t('pages.board.returnDialog.header')"
      :text="
        returnDialogData &&
        $t('pages.board.returnDialog.text', {
          title: returnDialogData.title,
          name: returnDialogData.borrower?.displayName ?? '',
        })
      "
      :confirm-text="$t('pages.board.returned')"
      confirm-color="primary"
      @confirm="onReturn"
    />
  </VRow>
</template>

<script lang="ts" setup>
import {
  mdiAccountArrowRight,
  mdiBulletinBoard,
  mdiCheck,
  mdiKeyboardReturn,
  mdiMessageQuestion,
} from '@mdi/js'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogBoardLend from '~/components/dialogs/pages/DialogBoardLend.vue'
import DialogBoardPost from '~/components/dialogs/pages/DialogBoardPost.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LoadFailed from '~/components/common/LoadFailed.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import useBoard from '~/composables/pages/general/useBoard'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useHighlight from '~/composables/utils/useHighlight'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { BOARD_KIND_LIST, BOARD_KINDS } from '~/utils/boardKinds'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.board')),
})

const $board = useBoard()

// the list sits behind the login, so the browser loads it and the server renders no list
onMounted($board.load)
useLiveUpdates(LiveUpdateTopic.BOARD, $board.load)

// a post of another kind than the filter's would not be on the page to scroll to
const route = useRoute()
watch(
  () => route.query.highlight,
  (highlight) => {
    if (highlight) {
      $board.kindFilter.value = null
    }
  },
  { immediate: true },
)
const { highlightedId } = useHighlight($board.isLoaded)

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<BoardPostEntry>()
const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<BoardPostEntry>()
const {
  isConfirmDialogOpen: isReturnDialogOpen,
  confirmDialogData: returnDialogData,
  onDelete: askReturn,
} = useConfirmationDialog<BoardPostEntry>()

const isLendDialogOpen = ref(false)
const lendData = ref<BoardPostEntry>()
const openLend = (post: BoardPostEntry) => {
  lendData.value = post
  isLendDialogOpen.value = true
}

// The board has posts, only none of the chosen kind, so the way out is the filter, not a first post
const isFilteredEmpty = computed(
  () => $board.kindFilter.value !== null && $board.allPosts.value.length > 0,
)

const hasLoans = computed(
  () =>
    $board.myLoans.value.lent.length > 0 ||
    $board.myLoans.value.borrowed.length > 0,
)

// a lent post offers the way back, a free one offers to lend it
const canLendOut = (post: BoardPostEntry) =>
  $board.canLend(post) && post.borrower === null
const canTakeBack = (post: BoardPostEntry) =>
  $board.canLend(post) && post.borrower !== null
const hasActions = (post: BoardPostEntry) =>
  canLendOut(post) || canTakeBack(post) || $board.canRequestBorrow(post)

const onReturn = async (post: BoardPostEntry) => {
  await $board.lend(post.id, null)
}

const onConfirmRemove = async (post: BoardPostEntry) => {
  await $board.remove(post.id)
}
</script>

<style lang="scss" scoped>
.board-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.board-post--resolved {
  // The "Resolved" chip says it and a dashed border without a shadow sets the post apart, while the text keeps its full
  // contrast as a record of what happened.
  border: thin dashed rgba(var(--v-border-color), var(--v-border-opacity));
  box-shadow: none;
}

.board-post__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.board-post__body {
  margin: 12px 0 0;
  // keeps the line breaks of the text and breaks long words instead of widening the card
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.board-post__lent {
  margin: 12px 0 0;
}

.board-loans {
  padding-left: 20px;
  margin-bottom: 8px;
}
</style>
