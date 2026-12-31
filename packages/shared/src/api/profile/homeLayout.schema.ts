import { Type, type Static } from '@fastify/type-provider-typebox'
import { HOME_SECTIONS } from '../admin/settings/settingsTypes'

const homeSectionTypebox = Type.Union(
  HOME_SECTIONS.map((section) => Type.Literal(section)),
)

// order is null while the player follows the party's order; an own order names every section once
export const homeLayoutBodySchema = Type.Object(
  {
    order: Type.Union([
      Type.Array(homeSectionTypebox, {
        uniqueItems: true,
        minItems: HOME_SECTIONS.length,
        maxItems: HOME_SECTIONS.length,
      }),
      Type.Null(),
    ]),
    hiddenSections: Type.Array(homeSectionTypebox, { uniqueItems: true }),
  },
  { additionalProperties: false },
)

export const homeLayoutPayloadSchema = homeLayoutBodySchema

export type HomeLayoutBody = Static<typeof homeLayoutBodySchema>
export type HomeLayoutPayload = Static<typeof homeLayoutPayloadSchema>
