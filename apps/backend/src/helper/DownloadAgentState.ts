import type {
  AgentDownloadReportBody,
  AgentDownloadStatus,
} from '@repo/shared/src/api/general/downloads/agent/agentDownloadReport.schema'
import { AGENT_OFFLINE_AFTER_MS } from './GamedigGameServerPoll'

// What the LanLoft wants the agent to hold for a download now: the name the agent gives the file, the address of a
// link (null for an upload, whose source address depends on the host the agent reached the backend by) and the
// checksum.
export interface AgentHeldDownload {
  name: string
  url: string | null
  checksum: string | null
}

// An empty checksum counts as none, the way the download forms treat it.
const normalChecksum = (checksum: string | null) =>
  checksum === null || checksum === '' ? null : checksum.toLowerCase()

const sameChecksum = (reported: string | null, wanted: string | null) =>
  normalChecksum(reported) === normalChecksum(wanted)

// The last report of the download agent, kept in memory only like the poll's heartbeat: a restart forgets it, and the
// agent's next round, at most 30 s later, brings it back.
export default class DownloadAgentState {
  private report: AgentDownloadReportBody | null = null
  private receivedAt = 0
  private agingTimer: ReturnType<typeof setTimeout> | null = null

  // onForgotten is told once the report aged or was cleared, so the downloads page drops the LAN links it showed
  // instead of keeping them until its next reload, the way the heartbeat's flips are told.
  constructor(private readonly onForgotten?: () => void) {}

  // The heartbeat stays fresh while the same agent runs the poll, also after its downloads role stopped, so a report
  // that no round renewed for as long as the heartbeat may be missing counts as none: its links would lead to a file
  // server that no longer answers instead of the online file.
  private get current(): AgentDownloadReportBody | null {
    if (Date.now() - this.receivedAt > AGENT_OFFLINE_AFTER_MS) {
      return null
    }
    return this.report
  }

  // The last known address and roles stay after the report aged, so the editors' card can still name the agent that
  // went silent.
  public get publicUrl() {
    return this.report?.publicUrl ?? null
  }

  // Whether a round of the downloads role renewed the report lately, which the links to the agent's copies need.
  public isReporting(): boolean {
    return this.current !== null
  }

  // Answers whether the report differs from the one before, so the pages are told only when they would show something
  // else, and an idle agent's report every 30 s costs no update.
  public receive(report: AgentDownloadReportBody) {
    const isChanged = JSON.stringify(this.current) !== JSON.stringify(report)
    this.report = report
    this.receivedAt = Date.now()
    this.stopAging()
    // one past the limit, as the report still counts at exactly AGENT_OFFLINE_AFTER_MS
    this.agingTimer = setTimeout(() => {
      this.agingTimer = null
      this.onForgotten?.()
    }, AGENT_OFFLINE_AFTER_MS + 1)
    // a pending timer must not keep a closing process alive
    this.agingTimer.unref()
    return isChanged
  }

  // A new agent token belongs to another agent, or to none, so the report of the old one is forgotten.
  public clear() {
    const wasReporting = this.isReporting()
    this.report = null
    this.receivedAt = 0
    this.stopAging()
    if (wasReporting) {
      this.onForgotten?.()
    }
  }

  // Called when the server closes, so no aging is told after it.
  public stopAging() {
    if (this.agingTimer !== null) {
      clearTimeout(this.agingTimer)
      this.agingTimer = null
    }
  }

  // An entry counts only for the download as it is now: an edit that changed the file or the link leaves the agent
  // with the old copy until its next round, and a long fetch keeps sending the wanted list of the round it started in.
  public statusOf(
    downloadId: number,
    held: AgentHeldDownload,
  ): { status: AgentDownloadStatus; bytes: number } | null {
    const entry = this.current?.downloads.find(
      (download) => download.downloadId === downloadId,
    )
    if (!entry) {
      return null
    }
    if (
      entry.name !== held.name ||
      (held.url !== null && entry.source !== held.url) ||
      !sameChecksum(entry.checksum, held.checksum)
    ) {
      return null
    }
    return { status: entry.status, bytes: entry.bytes }
  }

  public looseFiles(): readonly { name: string; size: number }[] {
    return this.current?.looseFiles ?? []
  }

  public freeBytes() {
    return this.current?.freeBytes ?? null
  }

  public roles(): AgentDownloadReportBody['roles'] {
    return this.report?.roles ?? []
  }
}
