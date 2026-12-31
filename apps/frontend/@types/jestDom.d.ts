/* eslint-disable @typescript-eslint/no-empty-object-type -- the interfaces only merge the matchers into Vitest's */
import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers'

// The matchers tests/setup/dom.ts adds, for the Vitest the specs import. The types of
// `@testing-library/jest-dom/vitest` extend the Vitest next to jest-dom in the root node_modules,
// while Yarn keeps a copy of Vitest in this workspace (its magic-string differs from the root's),
// so they would extend another module than the one the specs get `expect` from.
declare module 'vitest' {
  interface Assertion<T = any> extends TestingLibraryMatchers<any, T> {}
  interface AsymmetricMatchersContaining extends TestingLibraryMatchers<
    any,
    any
  > {}
}
