import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// The precache keeps an entry whose url and revision are unchanged, so the revision follows the content of the file.
export default function fileRevision(path: string): string {
  return createHash('md5').update(readFileSync(path)).digest('hex')
}
