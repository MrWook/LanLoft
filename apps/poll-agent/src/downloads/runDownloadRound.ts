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
  REQUEST_TIMEOUT_MS,
} from '../requestHelpers'
import { fetchDownload } from './fetchDownload'
import { readFreeBytes, type FolderFs } from './folderFs'
import { PART_SUFFIX, scanFolder, type FolderScan } from './scanFolder'

export interface DownloadRoundDeps {
  fetch: typeof fetch
  fs: FolderFs
  log: (line: string) => void
  now: () => number
  // The SHA-256 of each ready download by its id, which the file server answers as ETag.
  checksums?: Map<number, string>
}

type ReportedDownload = AgentDownloadReportBody['downloads'][number]

const AGENT_PATH = '/api/general/downloads/agent'

// A fetch of a big file outlasts the time after which the LanLoft shows the agent as offline, so it reports on the way.
const PROGRESS_REPORT_INTERVAL_MS = 10_000

const findReadySize = (
  wanted: AgentWanted,
  scan: FolderScan,
): number | undefined => {
  const file = scan.files
    .get(wanted.downloadId)
    ?.find((candidate) => candidate.name === wanted.name)
  if (file && (wanted.size === null || wanted.size === file.size)) {
    return file.size
  }
  return undefined
}

const isReady = (wanted: AgentWanted, scan: FolderScan): boolean =>
  findReadySize(wanted, scan) !== undefined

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
    const wantedResponse = await deps.fetch(
      `${config.url}${AGENT_PATH}/wanted`,
      {
        headers: { Authorization: authorization },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    )
    if (!wantedResponse.ok) {
      deps.log(describeFailure('Fetching the wanted downloads', wantedResponse))
      return
    }
    const payload: unknown = await wantedResponse.json()
    if (!Value.Check(agentWantedPayloadSchema, payload)) {
      deps.log('The wanted downloads have an unexpected format')
      return
    }
    await deps.fs.mkdir(downloads.folder, { recursive: true })
    const wanted: AgentWantedPayload = payload
    const wantedIds = new Set(wanted.map((item) => item.downloadId))
    let scan = await scanFolder(downloads.folder, deps.fs)
    // loose files stay, only the folders of downloads that were removed online go
    for (const downloadId of scan.files.keys()) {
      if (!wantedIds.has(downloadId)) {
        await deps.fs.rm(join(downloads.folder, String(downloadId)), {
          recursive: true,
          force: true,
        })
        deps.log(`Removed download ${downloadId}, it is no longer wanted`)
      }
    }
    // a replaced download keeps its id, so a file of another name is a stale one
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
    scan = await scanFolder(downloads.folder, deps.fs)
    const { checksums } = deps
    if (checksums) {
      for (const downloadId of checksums.keys()) {
        if (!wantedIds.has(downloadId)) {
          checksums.delete(downloadId)
        }
      }
      for (const item of wanted) {
        // a file that is not ready or was replaced has no known hash until its fetch is done
        if (!isReady(item, scan)) {
          checksums.delete(item.downloadId)
        } else if (item.checksum !== null) {
          checksums.set(item.downloadId, item.checksum.toLowerCase())
        }
      }
    }

    const outcomes = new Map<number, ReportedDownload>()
    const pending = wanted.filter((item) => !isReady(item, scan))
    const freeBytes = await readFreeBytes(deps.fs, downloads.folder)
    const buildReport = async (): Promise<AgentDownloadReportBody> => {
      const reported: ReportedDownload[] = []
      for (const item of wanted) {
        const outcome = outcomes.get(item.downloadId)
        if (outcome) {
          reported.push(outcome)
        } else if (isReady(item, scan)) {
          reported.push({
            downloadId: item.downloadId,
            status: 'ready',
            bytes: findReadySize(item, scan) ?? 0,
          })
        } else {
          reported.push({
            downloadId: item.downloadId,
            status: 'fetching',
            bytes: await readPartBytes(deps.fs, downloads.folder, item),
          })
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
          outcomes.set(item.downloadId, {
            downloadId: item.downloadId,
            status: 'fetching',
            bytes,
          })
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
      outcomes.set(item.downloadId, {
        downloadId: item.downloadId,
        status: result,
        bytes: await readPartBytes(deps.fs, downloads.folder, item),
      })
      // a file that fails or does not fit must not hold back the ones behind it
    }
    scan = await scanFolder(downloads.folder, deps.fs)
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
  const response = await deps.fetch(`${config.url}${AGENT_PATH}/report`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) {
    deps.log(describeFailure('Sending the download report', response))
  }
}
