interface FetchedDownload {
  name: string
  filename: string | null
}

// The name the download agent gives the file in its folder: the stored name of an upload, the title of a link.
const agentFetchName = (download: FetchedDownload): string =>
  download.filename ?? download.name

export default agentFetchName
