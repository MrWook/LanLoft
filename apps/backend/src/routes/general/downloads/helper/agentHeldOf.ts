import type { AgentHeldDownload } from '../../../../helper/DownloadAgentState'
import agentFetchName from './agentFetchName'

interface HeldSource {
  name: string
  filename: string | null
  url: string | null
  checksum: string | null
}

// What the agent has to hold for a download to count as its copy, read from the row like the wanted list reads it.
const heldOf = (download: HeldSource): AgentHeldDownload => ({
  name: agentFetchName(download),
  url: download.url,
  checksum: download.checksum,
})

export default heldOf
