import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import fileRevision from './fileRevision'

describe('fileRevision', () => {
  it('changes with the content of the file', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'revision-')), 'a.html')
    writeFileSync(file, 'one')
    const first = fileRevision(file)
    expect(fileRevision(file)).toBe(first)
    writeFileSync(file, 'two')
    expect(fileRevision(file)).not.toBe(first)
  })
})
