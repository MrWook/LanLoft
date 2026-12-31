interface FetchedDownload {
  name: string
  filename: string | null
  // The address of a link, null for an upload.
  url?: string | null
}

const PART_SUFFIX = '.part'
const META_NAME = '.meta.json'

// The same rule the agent applies to a name before it writes a file of that name: no separator, no dotfile and none of
// the names the agent keeps for itself.
const isUsableName = (name: string): boolean =>
  name !== '' &&
  !/[/\\\0]/.test(name) &&
  !name.startsWith('.') &&
  !name.endsWith(PART_SUFFIX) &&
  name !== META_NAME

const readUrlName = (url: string): string | undefined => {
  try {
    const segment = new URL(url).pathname.split('/').at(-1)
    return segment ? decodeURIComponent(segment) : undefined
  } catch {
    return undefined
  }
}

const sanitize = (name: string): string => {
  const cleaned = name
    .replace(/[/\\\0]+/g, '_')
    .replace(/^\.+/, '')
    .replace(/(\.part)+$/, '')
    .trim()
  return cleaned === '' ? 'download' : cleaned
}

// The name the download agent gives the file in its folder: the stored name of an upload, and for a link the file name
// at the end of its address, since the title is no file name and has no extension. A title or an address that is no
// usable name is made into one.
const agentFetchName = (download: FetchedDownload): string => {
  if (download.filename !== null) {
    return download.filename
  }
  const urlName = download.url ? readUrlName(download.url) : undefined
  if (urlName !== undefined && isUsableName(urlName)) {
    return urlName
  }
  return sanitize(download.name)
}

export default agentFetchName
