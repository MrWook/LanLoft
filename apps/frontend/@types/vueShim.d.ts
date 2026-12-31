// ESLint's type service has no Vue plugin and can't resolve a .vue import, so every imported component was `any` to
// it. vue-tsc resolves the .vue files itself and never falls back to this declaration.
declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent
  export default component
}
