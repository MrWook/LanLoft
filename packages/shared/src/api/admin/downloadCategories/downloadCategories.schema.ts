import { type Static, Type } from '@fastify/type-provider-typebox'

// the length of the column downloadCategories.name
export const DOWNLOAD_CATEGORY_NAME_MAX_LENGTH = 64

export const downloadCategorySchema = Type.Object({
  id: Type.Integer(),
  name: Type.String({
    minLength: 1,
    maxLength: DOWNLOAD_CATEGORY_NAME_MAX_LENGTH,
  }),
  position: Type.Integer(),
})
export type DownloadCategory = Static<typeof downloadCategorySchema>

export const listDownloadCategoriesPayloadSchema = Type.Array(
  downloadCategorySchema,
)

// closed, so that the route, which hands the body on to the repository, stores no other column; at least one character
// that is not whitespace, the route trims it
export const downloadCategoryNameBodySchema = Type.Object(
  {
    name: Type.String({
      minLength: 1,
      maxLength: DOWNLOAD_CATEGORY_NAME_MAX_LENGTH,
      pattern: '\\S',
    }),
  },
  { additionalProperties: false },
)
export type DownloadCategoryNameBody = Static<
  typeof downloadCategoryNameBodySchema
>

export const downloadCategoryParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// every category's id, in the new order
export const downloadCategoryOrderBodySchema = Type.Object(
  {
    ids: Type.Array(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
)
export type DownloadCategoryOrderBody = Static<
  typeof downloadCategoryOrderBodySchema
>
