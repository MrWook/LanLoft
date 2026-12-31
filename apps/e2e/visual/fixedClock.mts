// Preloaded into the frontend server of the visual regression tests (`node --import`, see
// playwright.visual.config.ts). Whatever the server renders from the current date (e.g. the year in the sidebar,
// the colors of the timetable events) then matches the browser, whose clock the specs fix to the same time.
// Without imports, so Node runs it with its built-in type stripping.
const fixedTime = Date.parse(process.env.VISUAL_FIXED_TIME ?? '')
if (Number.isNaN(fixedTime)) {
  throw new Error('VISUAL_FIXED_TIME is not set to a date')
}

const RealDate = Date
globalThis.Date = new Proxy(RealDate, {
  // `new Date()` is the fixed time, every other form stays as it is
  construct: (target, args, newTarget) =>
    Reflect.construct(
      target,
      args.length === 0 ? [fixedTime] : args,
      newTarget,
    ) as Date,
  // `Date()` called as a function returns the current time as a string
  apply: () => new RealDate(fixedTime).toString(),
  get: (target, property, receiver) =>
    property === 'now'
      ? () => fixedTime
      : (Reflect.get(target, property, receiver) as unknown),
})

export {}
