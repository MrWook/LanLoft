---
paths:
  - "**/markup/**"
  - "**/*{m,M}arkup*"
  - "**/*{f,F}aq*"
  - "**/help-desk/**"
  - "**/*{h,H}elpDesk*"
  - "**/game-information/**"
  - "**/gameInformation/**"
  - "**/*{g,G}ameInformation*"
  - "**/downloads/**"
  - "**/*{d,D}ownload*"
  - "**/feedback/**"
  - "**/*{f,F}eedback*"
---

# Content: markup, FAQ, game texts, downloads and feedback

The FAQ is the markup page `faq` per language, and a help desk answer joins it through `POST /markup/faq/questions` (`routes/markup/addFaqQuestion.route.ts`, permission `faqQuestionAdd`, a staff permission of `orga` and `admin` via the migration `20261130201605_faq_question_add`, apart from `markupEdit`). It appends `## <question>` and the answer to the page of the given language with `MarkupContentRepository.append`, a single `INSERT ... ON DUPLICATE KEY UPDATE` with `CONCAT`, so two appends at once lose nothing, and a missing page is created as `# FAQ` first. Every write raises `markupContent.version`: `GET /markup` answers it, and `PUT /markup/:id` takes the version the editor loaded and refuses a stale one with 409 `markupChanged`, so an admin's save never drops a question appended meanwhile; `PageFaq.vue` takes the next version from the save's answer, and a live update refreshes the editor only while it holds no unsaved edit (it compares with the content it loaded last), and `FaqAccordion.vue` opens the question of the hash on mount and when the hash changes. A game's text works the same way: `gameInformation.version` is raised only by `PUT /gaming/game-information/:id/content` (the name edit leaves it alone), which refuses a stale version with 409 `gameInformationChanged`, and `gameInformation/[slug].vue` takes the next version from the save's answer. `splitsFaq` refuses an answer that would still split or break the FAQ, with `faqAnswerInvalid`: a level 1 or 2 heading (ATX, setext, also inside a quote or list item, but not inside a closed code fence) or a code fence that is never closed. Its cases are tested in the route spec. In the frontend the help desk request form suggests up to 3 matching FAQ questions while the user types (`utils/faqMatches.ts`, debounced 300 ms) with links to `/general/faq#<id>`, and a duty member with `faqQuestionAdd` sees "Close and add to FAQ" on a queue ticket (`DialogFaqQuestion.vue`, `useHelpDesk.closeToFaq`), which appends the question first and closes the ticket only after that succeeded; like the plain close, it names the helper who took the ticket when that is someone else (`claimer`).

A download counts its fetches in `downloads.fetchCount`, raised by two routes without a permission and with a per-IP rate limit (30 a minute): `GET /general/downloads/:id/file` serves the upload (a request without `Range` or with a range from 0 counts, later ranges and `HEAD` do not, a missing file answers 404 and counts nothing) and `GET /general/downloads/:id/go` counts and redirects an `http(s)` or `steam` link (404 for any other). The list answers `fetchCount` only to a holder of `downloadsEdit`, otherwise `null`, never 0. `downloadHref` in `packages/shared/src/api/general/downloads/downloadUrl.ts` decides the page's href (`/file`, `/go`, or the link itself for a link that is only copied). The archive keeps the top 10 in the recap and resets the counts (see `parties.md`).

A download is edited in place with `PUT /general/downloads/:id` (permission `downloadsEdit`, staff of `content` and `admin`): title, description and either a new file, a new link or neither, in which case it keeps its file (a link has to name its url again). The source is read like the create's (`downloads/helper/readDownloadSource.ts`); the replaced file is deleted only after the row was saved. Its image has to be a PNG, JPEG or WebP file (`orderImageType`), as the markup's. The delete (`DownloadsRepository.remove`) reads the row `FOR UPDATE` in its transaction and returns the files it held, so an edit that swapped them meanwhile is waited for and the new files go with the download. A feedback entry is marked handled with `PUT /admin/feedback/:id/handled` (`{ isHandled }`, permission `feedbackHandle`, staff of `orga` and `admin`), which sets or clears `feedback.handledAt`; the page hides the handled ones unless a switch shows them.

The rules are the `lists` rows of type `rule` per language, in the order of `lists.position` (the id breaks a tie; migration `20261215082141_rule_position`). A new rule goes to the end, and `PUT /general/rules/order` (`routes/general/rules/order.route.ts`, permission `rulesEdit`) takes the ids of every rule of a language in their new order and refuses a list that misses or adds one with `ruleOrderMismatch` (`ListsRepository.reorder`, in a transaction that locks the rows). `PageRules.vue` moves a rule up or down with it and numbers the rules by their place; a rule is created in the language of the page, so `DialogRule.vue` has no language field.
