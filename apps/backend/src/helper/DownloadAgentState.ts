import type {
  AgentDownloadReportBody,
  AgentDownloadStatus,
} from '@repo/shared/src/api/general/downloads/agent/agentDownloadReport.schema'

// The last report of the download agent, kept in memory only like the poll's heartbeat: a restart forgets it, and the
// agent's next round, at most 30 s later, brings it back.
export default class DownloadAgentState {
  private report: AgentDownloadReportBody | null = null

  public get publicUrl() {
    return this.report?.publicUrl ?? null
  }
  public receive(report: AgentDownloadReportBody) {
    this.report = report
  }

  public statusOf(
    downloadId: number,
  ): { status: AgentDownloadStatus; bytes: number } | null {
    const entry = this.report?.downloads.find(
      (download) => download.downloadId === downloadId,
    )
    return entry ? { status: entry.status, bytes: entry.bytes } : null
  }

  public looseFiles(): readonly { name: string; size: number }[] {
    return this.report?.looseFiles ?? []
  }

  public freeBytes() {
    return this.report?.freeBytes ?? null
  }

  public roles(): AgentDownloadReportBody['roles'] {
    return this.report?.roles ?? []
  }
}
