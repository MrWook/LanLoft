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
  // Answers whether the report differs from the one before, so the pages are told only when they would show something
  // else, and an idle agent's report every 30 s costs no update.
  public receive(report: AgentDownloadReportBody) {
    const isChanged = JSON.stringify(this.report) !== JSON.stringify(report)
    this.report = report
    return isChanged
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
