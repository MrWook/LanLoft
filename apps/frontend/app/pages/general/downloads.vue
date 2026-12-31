<template>
  <div class="downloads-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="downloads"
          :allowed="$downloads.isAllowedToAdd.value"
          @add="openAddUpload"
        >
          <!-- only for the editors, an attendee neither sees nor loads the categories -->
          <template v-if="$categories.isAllowedToEdit.value" #actions>
            <VBtn
              :prepend-icon="mdiShape"
              data-testid="download-categories-open"
              @click="isCategoriesOpen = true"
            >
              {{ $t('pages.downloads.categories.open') }}
            </VBtn>
          </template>
        </LayoutWidgetPageHeader>
      </VCol>

      <!-- only for the editors, the agent's folder and its disk are theirs to look after -->
      <VCol v-if="agentStatus" cols="12" data-testid="agent-card">
        <LayoutWidget :title="$t('pages.downloads.agent.title')">
          <template #widget-content>
            <VChip
              size="small"
              :color="agentStatus.online ? 'success' : 'warning'"
              data-testid="agent-online"
            >
              {{
                agentStatus.online
                  ? $t('pages.downloads.agent.online')
                  : $t('pages.downloads.agent.offline')
              }}
            </VChip>
            <p class="text-body-2 mt-4" data-testid="agent-roles">
              {{
                agentStatus.roles.length === 0
                  ? $t('pages.downloads.agent.rolesUnknown')
                  : $t('pages.downloads.agent.roles', {
                      roles: agentStatus.roles
                        .map((role) => $t(`pages.downloads.agent.role.${role}`))
                        .join(', '),
                    })
              }}
            </p>
            <!-- the reported address, so an editor sees where the download links lead -->
            <p
              v-if="agentStatus.publicUrl !== null"
              class="text-body-2 mt-2"
              data-testid="agent-address"
            >
              {{
                $t('pages.downloads.agent.address', {
                  address: agentStatus.publicUrl,
                })
              }}
            </p>
            <p
              v-if="agentStatus.freeBytes !== null"
              class="text-body-2 mt-4"
              data-testid="agent-free"
            >
              {{
                $t('pages.downloads.agent.freeSpace', {
                  size: formatBytes(agentStatus.freeBytes, $i18n.locale.value),
                })
              }}
            </p>
            <div
              v-if="refusedNames.length"
              class="mt-4"
              data-testid="agent-refused"
            >
              <p class="text-body-2">
                {{ $t('pages.downloads.agent.refused') }}
              </p>
              <ul class="text-body-2">
                <li v-for="name in refusedNames" :key="name">{{ name }}</li>
              </ul>
            </div>
            <div class="mt-4" data-testid="agent-loose">
              <p class="text-subtitle-2">
                {{ $t('pages.downloads.agent.loose') }}
              </p>
              <p
                v-if="agentStatus.looseFiles.length === 0"
                class="text-body-2 text-medium-emphasis"
              >
                {{ $t('pages.downloads.agent.noLoose') }}
              </p>
              <ul v-else class="agent-loose-list">
                <li
                  v-for="file in agentStatus.looseFiles"
                  :key="file.name"
                  class="d-flex align-center ga-2"
                  data-testid="agent-loose-file"
                >
                  <span class="agent-loose-name text-body-2">
                    {{ file.name }}
                  </span>
                  <span class="text-caption text-medium-emphasis text-no-wrap">
                    {{ formatBytes(file.size, $i18n.locale.value) }}
                  </span>
                  <VSpacer />
                  <VBtn
                    v-if="$downloads.isAllowedToAdd.value"
                    size="small"
                    variant="tonal"
                    color="primary"
                    :aria-label="
                      $t('pages.downloads.agent.publishName', {
                        name: file.name,
                      })
                    "
                    data-testid="agent-publish"
                    @click="openPublish(file)"
                  >
                    {{ $t('pages.downloads.agent.publish') }}
                  </VBtn>
                </li>
              </ul>
            </div>
          </template>
        </LayoutWidget>
      </VCol>

      <VCol v-if="downloads.length" cols="12">
        <VTextField
          :model-value="search"
          :label="$t('pages.downloads.search')"
          :prepend-inner-icon="mdiMagnify"
          clearable
          hide-details
          data-testid="downloads-search"
          @update:model-value="search = $event ?? ''"
        />
      </VCol>

      <VCol v-if="downloads.length" cols="12">
        <p
          v-if="sections.length === 0"
          class="text-center text-medium-emphasis"
          data-testid="downloads-no-match"
        >
          {{ $t('pages.downloads.noMatch') }}
        </p>
        <VExpansionPanels v-else v-model="openSections" multiple>
          <VExpansionPanel
            v-for="section in sections"
            :key="section.key"
            :value="section.key"
            data-testid="download-section"
          >
            <VExpansionPanelTitle>
              <span class="text-h6" data-testid="download-section-title">
                {{ section.title }}
              </span>
              <VChip size="small" class="ml-3">
                {{ section.downloads.length }}
              </VChip>
            </VExpansionPanelTitle>
            <VExpansionPanelText>
              <LayoutWidgetGrid>
                <LayoutWidget
                  v-for="download in section.downloads"
                  :key="download.id"
                  :title="download.name"
                  :enable-content-actions="true"
                  wrap-title
                  :data-highlight-id="download.id"
                  :class="{
                    'is-highlighted': highlightedId === String(download.id),
                  }"
                  class="download"
                >
                  <!-- in the header, away from the download button, so it is not hit by mistake -->
                  <template #widget-header-action>
                    <ButtonEdit
                      v-if="$downloads.isAllowedToEdit.value"
                      :label="download.name"
                      @click.stop="openEdit(download)"
                    />
                    <ButtonDelete
                      v-if="$downloads.isAllowedToDelete.value"
                      :label="download.name"
                      @click.stop="onDelete(download)"
                    />
                  </template>
                  <template #widget-content>
                    <div
                      v-if="download.isMustHave || download.gameName"
                      class="d-flex flex-wrap ga-2 mb-4"
                    >
                      <VChip
                        v-if="download.isMustHave"
                        size="small"
                        color="warning"
                        :prepend-icon="mdiStar"
                        data-testid="download-must-have"
                      >
                        {{ $t('pages.downloads.mustHave') }}
                      </VChip>
                      <VChip
                        v-if="download.gameName"
                        size="small"
                        :prepend-icon="mdiGamepadVariant"
                        data-testid="download-game"
                      >
                        {{ download.gameName }}
                      </VChip>
                    </div>
                    <a
                      v-if="primaryUrl(download)"
                      :href="primaryUrl(download)"
                      :download="
                        isLink(download) ? undefined : download.filename
                      "
                      :target="linkTarget(download)"
                      :rel="linkRel(download)"
                      :aria-label="
                        isLink(download)
                          ? $t('pages.downloads.openName', {
                              name: download.name,
                            })
                          : $t('pages.downloads.downloadName', {
                              name: download.name,
                            })
                      "
                      class="download-image-link"
                      data-testid="download-image-link"
                    >
                      <!-- the link around it names the download -->
                      <ImageWithFallback
                        alt=""
                        max-height="230"
                        height="230"
                        contain
                        :src="$config.public.publicUrl + download.imagePath"
                        data-testid="preview-image"
                      />
                    </a>
                    <ImageWithFallback
                      v-else
                      alt=""
                      max-height="230"
                      height="230"
                      contain
                      :src="$config.public.publicUrl + download.imagePath"
                      data-testid="preview-image"
                    />
                    <p
                      v-if="download.description"
                      class="download-description text-body-2 text-medium-emphasis mt-4"
                      data-testid="download-description"
                    >
                      {{ download.description }}
                    </p>
                    <VChip
                      v-if="lanBadge(download)"
                      size="small"
                      :color="lanBadge(download)?.color"
                      :prepend-icon="lanBadge(download)?.icon"
                      class="mt-4"
                      data-testid="download-lan-status"
                    >
                      {{
                        $t(
                          lanBadge(download)?.key ?? '',
                          lanBadge(download)?.params ?? {},
                        )
                      }}
                    </VChip>
                    <code
                      v-if="isCopyOnly(download)"
                      class="download-path d-block text-caption mt-4"
                      data-testid="download-path"
                    >
                      {{ download.url }}
                    </code>
                    <!-- only the downloads editors get the count -->
                    <VChip
                      v-if="download.fetchCount !== null"
                      size="small"
                      :prepend-icon="mdiCounter"
                      class="mt-4"
                      data-testid="download-fetch-count"
                    >
                      {{
                        $t(
                          'pages.downloads.fetchCount',
                          { count: download.fetchCount },
                          download.fetchCount,
                        )
                      }}
                    </VChip>
                    <div
                      v-if="download.checksum"
                      class="d-flex align-center mt-4"
                      data-testid="download-checksum"
                    >
                      <!-- the label keeps its line, "SHA-256" would break at its hyphen next to the long checksum -->
                      <span
                        class="text-caption text-medium-emphasis text-no-wrap flex-shrink-0 mr-2"
                      >
                        {{ $t('pages.downloads.checksum') }}
                      </span>
                      <code class="download-checksum text-caption">
                        {{ download.checksum }}
                      </code>
                      <VBtn
                        icon
                        density="comfortable"
                        size="small"
                        variant="text"
                        :aria-label="$t('pages.downloads.copyChecksum')"
                        data-testid="checksum-copy"
                        @click="$copy.copy(download.checksum)"
                      >
                        <VIcon :icon="mdiContentCopy" />
                      </VBtn>
                    </div>
                  </template>
                  <template #widget-content-action>
                    <!-- a stored link is never rendered unless it passed isAllowedDownloadUrl -->
                    <!-- the copy in the LAN is the fast one, so the button prefers it; it opens in a new tab, since the page may be https and the agent is plain http -->
                    <VBtn
                      v-if="download.lanUrl"
                      :href="download.lanUrl"
                      :prepend-icon="mdiDownload"
                      color="primary"
                      variant="flat"
                      class="flex-grow-1"
                      data-testid="download-link"
                      target="_blank"
                      rel="noopener"
                    >
                      <template v-if="displaySize(download) === null">
                        {{ $t('pages.downloads.download') }}
                      </template>
                      <template v-else>
                        {{
                          $t('pages.downloads.downloadWithSize', {
                            size: displaySize(download),
                          })
                        }}
                      </template>
                    </VBtn>
                    <!-- a file of the agent's folder has no copy on the server, so it cannot be fetched while the agent is away -->
                    <VBtn
                      v-else-if="download.isAgentFile"
                      :prepend-icon="mdiDownload"
                      variant="flat"
                      class="flex-grow-1"
                      data-testid="download-unavailable"
                      disabled
                    >
                      {{ $t('pages.downloads.lan.unavailable') }}
                    </VBtn>
                    <VBtn
                      v-else-if="!isLink(download)"
                      :href="countedUrl(download)"
                      :download="download.filename"
                      :prepend-icon="mdiDownload"
                      color="primary"
                      variant="flat"
                      class="flex-grow-1"
                      data-testid="download-link"
                      target="_blank"
                    >
                      <template v-if="displaySize(download) === null">
                        {{ $t('pages.downloads.download') }}
                      </template>
                      <template v-else>
                        {{
                          $t('pages.downloads.downloadWithSize', {
                            size: displaySize(download),
                          })
                        }}
                      </template>
                    </VBtn>
                    <VBtn
                      v-else-if="isOpenable(download)"
                      :href="countedUrl(download)"
                      :prepend-icon="mdiOpenInNew"
                      color="primary"
                      variant="flat"
                      class="flex-grow-1"
                      data-testid="download-link"
                      :target="linkTarget(download)"
                      :rel="linkRel(download)"
                    >
                      <template v-if="displaySize(download) === null">
                        {{ $t('pages.downloads.openLinkNoSize') }}
                      </template>
                      <template v-else>
                        {{
                          $t('pages.downloads.openLink', {
                            size: displaySize(download),
                          })
                        }}
                      </template>
                    </VBtn>
                    <!-- a browser cannot open smb:// or a UNC path, so the person pastes it into the file explorer -->
                    <VBtn
                      v-else-if="isCopyOnly(download)"
                      :prepend-icon="mdiContentCopy"
                      color="primary"
                      variant="flat"
                      class="flex-grow-1"
                      data-testid="download-copy"
                      @click="$copy.copy(download.url)"
                    >
                      {{
                        isNetworkPath(download)
                          ? $t('pages.downloads.copyPath')
                          : $t('pages.downloads.copyLink')
                      }}
                    </VBtn>
                  </template>
                </LayoutWidget>
              </LayoutWidgetGrid>
            </VExpansionPanelText>
          </VExpansionPanel>
        </VExpansionPanels>
      </VCol>

      <VCol v-if="isLoadFailed" cols="12">
        <LoadFailed :on-retry="reload" />
      </VCol>

      <!-- without downloads -->
      <VCol v-else-if="downloads.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon
                  :icon="mdiDownloadOff"
                  size="64"
                  color="grey-lighten-1"
                  class="mb-4"
                />
                <div class="text-h6 text-grey-lighten-1">
                  {{ $t('pages.downloads.noDownloads') }}
                </div>
              </VCol>
            </VRow>
          </template>
        </LayoutWidget>
      </VCol>
    </VRow>

    <DialogDownloadCategories
      v-if="$categories.isAllowedToEdit.value"
      v-model="isCategoriesOpen"
      :categories="categories"
      :on-changed="reload"
    />

    <!-- the dialog to add or edit a download -->
    <DialogDownloads
      v-if="$downloads.isAllowedToAdd.value || $downloads.isAllowedToEdit.value"
      v-model="isDialogEditAddOpen"
      :data="editData"
      :agent-file="agentFile"
      :categories="categories"
      @save="reload"
      @edit="reload"
    />

    <!-- Delete Confirmation Dialog -->
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import {
  mdiAlertOutline,
  mdiCheck,
  mdiContentCopy,
  mdiCounter,
  mdiDownload,
  mdiDownloadOff,
  mdiGamepadVariant,
  mdiLanConnect,
  mdiMagnify,
  mdiOpenInNew,
  mdiShape,
  mdiStar,
} from '@mdi/js'
import DialogDownloads from '~/components/dialogs/pages/DialogDownloads.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogDownloadCategories from '~/components/pages/general/downloads/DialogDownloadCategories.vue'
import useDownloads from '~/composables/pages/general/useDownloads'
import useDownloadCategories from '~/composables/pages/general/useDownloadCategories'
import downloadMatches from '~/utils/downloadMatches'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import type { AgentStatusPayload } from '@repo/shared/src/api/general/downloads/agent/agentStatus.schema'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useHighlight from '~/composables/utils/useHighlight'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import formatBytes from '~/utils/formatBytes'
import useCopy from '~/composables/utils/useCopy'
import {
  downloadHref,
  isAllowedDownloadUrl,
  isOpenableDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'

// Page setup
const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.general.downloads')),
})

const $config = useRuntimeConfig()
const $downloads = useDownloads()
const $categories = useDownloadCategories()
// An upload and an openable link go through the backend, which counts the fetch; any other link is only copied.
const countedUrl = (download: ListDownloadsEntry) => {
  const { href, isCopied } = downloadHref(download)
  return isCopied ? undefined : `${$config.public.apiUrl}${href}`
}
const $copy = useCopy()

const isLink = (download: ListDownloadsEntry) => download.url !== null
const isOpenable = (download: ListDownloadsEntry) =>
  download.url !== null && isOpenableDownloadUrl(download.url)
const isCopyOnly = (
  download: ListDownloadsEntry,
): download is ListDownloadsEntry & { url: string } =>
  download.url !== null &&
  !isOpenableDownloadUrl(download.url) &&
  isAllowedDownloadUrl(download.url)
// A UNC path like \\server\share is a path, not a link.
const isNetworkPath = (download: ListDownloadsEntry) =>
  download.url?.startsWith('\\\\') ?? false
// A file shows the size read from the disk, so a file that went missing shows none; a link shows the size typed for it.
const displaySize = (download: ListDownloadsEntry) => {
  const bytes = isLink(download) ? download.size : download.fileSize
  return bytes === null ? null : formatBytes(bytes, $i18n.locale.value)
}
// The Steam client takes a steam:// link and the page stays, so a new tab would be left empty.
// The copy in the LAN always opens in one, whatever the link is.
const opensNewTab = (download: ListDownloadsEntry) =>
  download.lanUrl !== null ||
  download.url === null ||
  !/^steam:\/\//i.test(download.url)
// The image leads where the button does.
const primaryUrl = (download: ListDownloadsEntry) =>
  download.lanUrl ?? (download.isAgentFile ? undefined : countedUrl(download))
const linkTarget = (download: ListDownloadsEntry) =>
  opensNewTab(download) ? '_blank' : undefined
const linkRel = (download: ListDownloadsEntry) =>
  opensNewTab(download) ? 'noopener' : undefined
const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListDownloadsEntry>()

// The loose file of the agent that the dialog publishes, none for an upload or a link.
const agentFile = ref<AgentStatusPayload['looseFiles'][number]>()
const openAddUpload = () => {
  agentFile.value = undefined
  openAdd()
}
const openPublish = (file: AgentStatusPayload['looseFiles'][number]) => {
  agentFile.value = file
  openAdd()
}

const { data, refresh } = await useAsyncData('downloads-list', async () => {
  return await $downloads.apiList()
})
// Only an editor asks for the agent's status, the route needs the permission to edit downloads.
const { data: agentData, refresh: refreshAgent } = await useAsyncData(
  'downloads-agent',
  async () => {
    if (!$downloads.isAllowedToEdit.value) {
      return null
    }
    return await $downloads.apiAgentStatus()
  },
)
// The category list needs the permission to edit, so an attendee never asks for it and reads the order from the rows.
const { data: categoriesData, refresh: refreshCategories } = await useAsyncData(
  'downloads-categories',
  async () => {
    if (!$categories.isAllowedToEdit.value) {
      return null
    }
    return await $categories.apiList()
  },
)
const reload = async () => {
  await Promise.all([refresh(), refreshAgent(), refreshCategories()])
}
// a failed reload keeps the downloads shown
const downloads = useLastLoaded(data, [])
const categories = useLastLoaded(categoriesData, [])
const isCategoriesOpen = ref(false)

const route = useRoute()
const gameQuery = () => {
  const { game } = route.query
  const value = Array.isArray(game) ? game.at(0) : game
  return value ?? ''
}
// The page of a game's guide links here with ?game=, so the search starts on that game.
const search = ref(gameQuery())

interface Section {
  key: string
  title: string
  downloads: readonly ListDownloadsEntry[]
}
// The fallback is always last and never joins a category, not even one that is named like it.
const OTHER_KEY = 'other'
const sections = computed<readonly Section[]>(() => {
  const term = search.value
  const byCategory = new Map<
    number,
    { position: number; title: string; downloads: ListDownloadsEntry[] }
  >()
  const withoutCategory: ListDownloadsEntry[] = []
  for (const download of downloads.value) {
    if (!downloadMatches(download, term)) {
      continue
    }
    if (download.categoryId === null) {
      withoutCategory.push(download)
      continue
    }
    const section = byCategory.get(download.categoryId) ?? {
      position: download.categoryPosition ?? 0,
      title: download.categoryName ?? '',
      downloads: [],
    }
    section.downloads.push(download)
    byCategory.set(download.categoryId, section)
  }
  // The sort is stable, so the rest keeps the order the server answered.
  const mustHaveFirst = (list: ListDownloadsEntry[]) =>
    [...list].sort((a, b) => Number(b.isMustHave) - Number(a.isMustHave))
  const ordered = [...byCategory.entries()]
    .sort(([idA, a], [idB, b]) => a.position - b.position || idA - idB)
    .map(([id, section]) => ({
      key: `category-${id}`,
      title: section.title,
      downloads: mustHaveFirst(section.downloads),
    }))
  return withoutCategory.length === 0
    ? ordered
    : [
        ...ordered,
        {
          key: OTHER_KEY,
          title: $i18n.t('pages.downloads.categories.uncategorized'),
          downloads: mustHaveFirst(withoutCategory),
        },
      ]
})

// Every section starts open, also one that appears with a reload; only what a person closed stays closed.
const closedSections = ref<string[]>([])
const openSections = computed({
  get: () =>
    sections.value
      .map(({ key }) => key)
      .filter((key) => !closedSections.value.includes(key)),
  set: (open: readonly string[]) => {
    closedSections.value = sections.value
      .map(({ key }) => key)
      .filter((key) => !open.includes(key))
  },
})
// The card shows for an agent with the downloads role, and for one that is online but sent no downloads report yet,
// as its roles are unknown then; a party without an agent sees nothing of it.
const agentStatus = computed(() => {
  const status = agentData.value
  if (!status) {
    return null
  }
  const isUnknownButOnline = status.online && status.roles.length === 0
  return status.roles.includes('downloads') || isUnknownButOnline
    ? status
    : null
})
const refusedNames = computed(() =>
  (agentStatus.value?.refused ?? []).map(
    (id) =>
      downloads.value.find((download) => download.id === id)?.name ?? `#${id}`,
  ),
)

interface LanBadge {
  // the key and its parameters, which the template translates
  key: string
  params?: Record<string, number>
  color: string
  icon: string
}
// A failed fetch is for the editors, who can do something about it; an attendee only learns what helps him.
const lanBadge = (download: ListDownloadsEntry): LanBadge | null => {
  const lan = download.lanStatus
  if (lan === null) {
    return null
  }
  switch (lan.status) {
    case 'ready':
      return download.lanUrl === null
        ? null
        : {
            key: 'pages.downloads.lan.ready',
            color: 'success',
            icon: mdiCheck,
          }
    case 'fetching':
      return {
        key:
          lan.percent === null
            ? 'pages.downloads.lan.fetchingUnknown'
            : 'pages.downloads.lan.fetching',
        params: { percent: Math.round(lan.percent ?? 0) },
        color: 'info',
        icon: mdiLanConnect,
      }
    case 'noSpace':
      return {
        key: 'pages.downloads.lan.noSpace',
        color: 'warning',
        icon: mdiAlertOutline,
      }
    case 'failed':
      return $downloads.isAllowedToEdit.value
        ? {
            key: 'pages.downloads.lan.failed',
            color: 'warning',
            icon: mdiAlertOutline,
          }
        : null
    default: {
      const unreachable: never = lan.status
      throw new Error(`Unhandled status ${JSON.stringify(unreachable)}`)
    }
  }
}
const isLoadFailed = useLoadFailed(data)
useLiveUpdates(LiveUpdateTopic.DOWNLOADS, reload)
const { highlightedId } = useHighlight(computed(() => Boolean(data.value)))

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListDownloadsEntry>()
const onConfirmRemove = async (download: ListDownloadsEntry) => {
  const success = await $downloads.apiDelete(download.id)
  if (success) {
    await reload()
  }
}
</script>

<style lang="scss" scoped>
.download {
  // the actions stay at the bottom, so the buttons of a row line up
  display: flex;
  flex-direction: column;
}

.download-image-link {
  display: block;
}

.download-path,
.download-checksum {
  // a checksum has no spaces, so it breaks anywhere instead of widening the card
  overflow-wrap: anywhere;
}

.agent-loose-list {
  list-style: none;
  padding: 0;
}

.agent-loose-name {
  // a long file name breaks instead of pushing the button out of the card
  overflow-wrap: anywhere;
}

.download-description {
  // keeps the line breaks of the description
  white-space: pre-line;
}
</style>
