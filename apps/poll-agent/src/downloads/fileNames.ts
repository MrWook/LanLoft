import { basename } from 'node:path'

export const PART_SUFFIX = '.part'

// The sidecar of a download's folder: where the file came from and which checksum it was checked against. A dotfile,
// so no scan lists it and the file server never hands it out.
export const META_NAME = '.meta.json'

// One plain file name: no separator, dot segment or NUL byte, and none of the agent's part files.
export const isPlainName = (name: string): boolean =>
  name !== '' &&
  name !== '.' &&
  name !== '..' &&
  basename(name) === name &&
  !name.includes('\\') &&
  !name.includes('\0') &&
  !name.endsWith(PART_SUFFIX)

// A file at the top of the folder the agent reports and serves as a loose one. A dotfile is nothing the organizers put
// there to share, so the report and the file server agree on it here.
export const isLooseName = (name: string): boolean =>
  isPlainName(name) && !name.startsWith('.')
