import { Type } from '@fastify/type-provider-typebox'

// A string or null. Fastify coerces the body, and Union([String, Null]) would take a null as '' (see
// nullableIntegerTypebox in tournamentFields.schema.ts). A schema with both types keeps the value as it is, and the
// keywords of a string, such as maxLength, pattern or format, apply to a string only.
export const nullableString = (
  options: { maxLength?: number; pattern?: string; format?: string } = {},
) => Type.Unsafe<string | null>({ type: ['string', 'null'], ...options })
