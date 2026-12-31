import { join } from 'node:path'
import type { AgentDownloadReportBody } from '@repo/shared/src/api/general/downloads/agent/agentDownloadReport.schema'
import {
  agentWantedPayloadSchema,
  type AgentWanted,
  type AgentWantedPayload,
} from '@repo/shared/src/api/general/downloads/agent/agentWanted.schema'
import { Value } from 'typebox/value'
import type { AgentConfig } from '../config'
import {
  describeError,
  describeFailure,
  LANLOFT_REDIRECT,
  REQUEST_TIMEOUT_MS,
} from '../requestHelpers'
import { fetchDownload } from './fetchDownload'
import { isMetaOf, readMeta, type DownloadMeta } from './downloadMeta'
import { PART_SUFFIX } from './fileNames'
import { readFreeBytes, type FolderFs } from './folderFs'
import { scanFolder, type FolderScan } from './scanFolder'

export interface DownloadRoundDeps {
  fetch: typeof fetch
  fs: FolderFs
  log: (line: string) => void
  now: () => number
  // The SHA-256 of each ready download by its id, which the file server answers as ETag.
  checksums?: Map<number, string>
}

type ReportedDownload = AgentDownloadReportBody['downloads'][number]

// Each entry names the wanted download it was made for, so the LanLoft can tell a report of the round before an edit
// (the progress reports of a long fetch carry the round's wanted list for minutes) from one of the download as it is now.
const entryOf = (
  item: AgentWanted,
  status: ReportedDownload['status'],
  bytes: number,
): ReportedDownload => ({
  downloadId: item.downloadId,
  status,
  bytes,
  name: item.name,
  source: item.source,
  checksum: item.checksum,
})

const AGENT_PATH = '/api/general/downloads/agent'

// A fetch of a big file outlasts the time after which the LanLoft shows the agent as offline, so it reports on the way.
const PROGRESS_REPORT_INTERVAL_MS = 10_000

// The sidecar of each wanted download that has one, by its id.
type Metas = ReadonlyMap<number, DownloadMeta>

// A file is only ready when its sidecar says it came from what is wanted now, since a link edited to another address
// or an upload replaced under the same name leaves a file of the same name and often the same size.
const findReadySize = (
  wanted: AgentWanted,
  scan: FolderScan,
  metas: Metas,
): number | undefined => {
  const file = scan.files
    .get(wanted.downloadId)
    ?.find((candidate) => candidate.name === wanted.name)
  const meta = metas.get(wanted.downloadId)
  if (
    file &&
    meta &&
    meta.sha256 !== null &&
    isMetaOf(meta, wanted) &&
    (wanted.size === null || wanted.size === file.size)
  ) {
    return file.size
  }
  return undefined
}

const isReady = (
  wanted: AgentWanted,
  scan: FolderScan,
  metas: Metas,
): boolean => findReadySize(wanted, scan, metas) !== undefined

const readPartBytes = async (
  fs: Pick<FolderFs, 'stat'>,
  folder: string,
  wanted: AgentWanted,
): Promise<number> => {
  try {
    const stats = await fs.stat(
      join(folder, String(wanted.downloadId), `${wanted.name}${PART_SUFFIX}`),
    )
    return stats.size
  } catch {
    return 0
  }
}

// Never throws: the agent keeps running through an unreachable LanLoft and tries again next round. Fetches the wanted
// files one at a time, removes the folders of downloads that are no longer wanted and reports what the folder holds.
export async function runDownloadRound(
  config: AgentConfig,
  deps: DownloadRoundDeps,
): Promise<void> {
  const { downloads } = config
  if (!downloads) {
    return
  }
  const authorization = `Bearer ${config.token}`
  try {
    const wantedPath = `${AGENT_PATH}/wanted`
    const wantedResponse = await deps.fetch(`${config.url}${wantedPath}`, {
      headers: { Authorization: authorization },
      redirect: LANLOFT_REDIRECT,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!wantedResponse.ok) {
      deps.log(
        describeFailure(
          'Fetching the wanted downloads',
          wantedResponse,
          config.url,
          wantedPath,
        ),
      )
      return
    }
    const payload: unknown = await wantedResponse.json()
    if (!Value.Check(agentWantedPayloadSchema, payload)) {
      deps.log('The wanted downloads have an unexpected format')
      return
    }
    await deps.fs.mkdir(downloads.folder, { recursive: true })
    const wantedIds = new Set(payload.map((item) => item.downloadId))
    let scan = await scanFolder(downloads.folder, deps.fs)
    // A folder somebody made by hand whose number became a download's id is not the agent's to fill or clean up: the
    // download is reported as failed until an organizer moves the folder away.
    const blocked: AgentWantedPayload = []
    const wanted: AgentWantedPayload = []
    for (const item of payload) {
      if (scan.foreignFolders.has(item.downloadId)) {
        blocked.push(item)
        deps.log(
          `Skipped download ${item.downloadId}, its folder holds files the agent did not put there`,
        )
      } else {
        wanted.push(item)
      }
    }
    // Loose files stay, only the folders of downloads that were removed online go. A folder without the sidecar was not
    // made by the agent (every fetch writes it before the first byte), so it stays too.
    for (const downloadId of scan.agentFolders) {
      if (!wantedIds.has(downloadId)) {
        await deps.fs.rm(join(downloads.folder, String(downloadId)), {
          recursive: true,
          force: true,
        })
        deps.log(`Removed download ${downloadId}, it is no longer wanted`)
      }
    }
    // A replaced download keeps its id, so a file of another name is a stale one.
    for (const item of wanted) {
      for (const file of scan.files.get(item.downloadId) ?? []) {
        if (
          file.name !== item.name &&
          file.name !== `${item.name}${PART_SUFFIX}`
        ) {
          await deps.fs.rm(
            join(downloads.folder, String(item.downloadId), file.name),
            { force: true },
          )
          deps.log(
            `Removed ${file.name} of download ${item.downloadId}, it is stale`,
          )
        }
      }
    }
    const metas = new Map<number, DownloadMeta>()
    for (const item of wanted) {
      const meta = await readMeta(
        deps.fs,
        join(downloads.folder, String(item.downloadId)),
      )
      if (meta) {
        metas.set(item.downloadId, meta)
      }
    }
    // A file that nobody vouches for for what is wanted now is dropped, so it is fetched again.
    for (const item of wanted) {
      const meta = metas.get(item.downloadId)
      const hasFile = (scan.files.get(item.downloadId) ?? []).some(
        (file) => file.name === item.name,
      )
      if (hasFile && (!meta || !isMetaOf(meta, item))) {
        await deps.fs.rm(join(downloads.folder, String(item.downloadId)), {
          recursive: true,
          force: true,
        })
        metas.delete(item.downloadId)
        deps.log(
          `Removed ${item.name} of download ${item.downloadId}, it is not the file that is wanted now`,
        )
      }
    }
    scan = await scanFolder(downloads.folder, deps.fs)
    const { checksums } = deps
    if (checksums) {
      // A blocked download has no file of the agent's, so its id leaves the checksums too.
      for (const downloadId of checksums.keys()) {
        if (!wanted.some((item) => item.downloadId === downloadId)) {
          checksums.delete(downloadId)
        }
      }
      for (const item of wanted) {
        // A file that is not ready or was replaced has no known hash until its fetch is done.
        const hash =
          item.checksum?.toLowerCase() ?? metas.get(item.downloadId)?.sha256
        if (!isReady(item, scan, metas) || !hash) {
          checksums.delete(item.downloadId)
        } else {
          checksums.set(item.downloadId, hash)
        }
      }
    }

    const outcomes = new Map<number, ReportedDownload>(
      blocked.map((item) => [item.downloadId, entryOf(item, 'failed', 0)]),
    )
    const pending = wanted.filter((item) => !isReady(item, scan, metas))
    const freeBytes = await readFreeBytes(deps.fs, downloads.folder)
    const buildReport = async (): Promise<AgentDownloadReportBody> => {
      const reported: ReportedDownload[] = []
      for (const item of payload) {
        const outcome = outcomes.get(item.downloadId)
        if (outcome) {
          reported.push(outcome)
        } else if (isReady(item, scan, metas)) {
          reported.push(
            entryOf(item, 'ready', findReadySize(item, scan, metas) ?? 0),
          )
        } else {
          const bytes = await readPartBytes(deps.fs, downloads.folder, item)
          reported.push(entryOf(item, 'fetching', bytes))
        }
      }
      return {
        roles: config.poll ? ['poll', 'downloads'] : ['downloads'],
        publicUrl: downloads.publicUrl,
        downloads: reported,
        looseFiles: scan.looseFiles,
        freeBytes,
      }
    }

    let lastReportAt = deps.now()
    for (const item of pending) {
      const result = await fetchDownload(
        {
          fetch: deps.fetch,
          fs: deps.fs,
          onChecksum: (sha256) => deps.checksums?.set(item.downloadId, sha256),
        },
        item,
        downloads.folder,
        (bytes) => {
          outcomes.set(item.downloadId, entryOf(item, 'fetching', bytes))
          if (deps.now() - lastReportAt >= PROGRESS_REPORT_INTERVAL_MS) {
            lastReportAt = deps.now()
            void buildReport()
              .then((body) => postReport(config, deps, body))
              .catch((error: unknown) => {
                deps.log(`The report failed: ${describeError(error)}`)
              })
          }
        },
      )
      deps.log(
        `Fetching ${item.name} of download ${item.downloadId}: ${result}`,
      )
      outcomes.delete(item.downloadId)
      if (result === 'ready') {
        break
      }
      const partBytes = await readPartBytes(deps.fs, downloads.folder, item)
      outcomes.set(item.downloadId, entryOf(item, result, partBytes))
      // A file that fails or does not fit must not hold back the ones behind it.
    }
    scan = await scanFolder(downloads.folder, deps.fs)
    for (const item of wanted) {
      const meta = await readMeta(
        deps.fs,
        join(downloads.folder, String(item.downloadId)),
      )
      if (meta) {
        metas.set(item.downloadId, meta)
      }
    }
    await postReport(config, deps, await buildReport())
  } catch (error) {
    deps.log(`The download round failed: ${describeError(error)}`)
  }
}

async function postReport(
  config: AgentConfig,
  deps: DownloadRoundDeps,
  body: AgentDownloadReportBody,
): Promise<void> {
  const path = `${AGENT_PATH}/report`
  const response = await deps.fetch(`${config.url}${path}`, {
    method: 'POST',
    redirect: LANLOFT_REDIRECT,
    headers: {
      'Authorization': `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) {
    deps.log(
      describeFailure(
        'Sending the download report',
        response,
        config.url,
        path,
      ),
    )
  }
}
