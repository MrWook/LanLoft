import { describe, expect, it } from 'vitest'
import { createTableRelationsHelpers, One } from 'drizzle-orm/_relations'
import downloadsTable, {
  downloadsRelations,
} from '../schema/independent/downloads'
import filesTable from '../schema/independent/files'

describe('downloadsRelations', () => {
  it('should join the file and the image each by its own column', () => {
    const relations = downloadsRelations.config(
      createTableRelationsHelpers(downloadsTable),
    )

    for (const [name, column] of [
      ['fileId', downloadsTable.fileId],
      ['imageId', downloadsTable.imageId],
    ] as const) {
      const relation = relations[name]
      expect(relation).toBeInstanceOf(One)
      expect(relation.referencedTable).toBe(filesTable)
      expect((relation as One).config?.fields).toEqual([column])
      expect((relation as One).config?.references).toEqual([filesTable.id])
    }
  })
})
