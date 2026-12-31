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

The FAQ is the markup page `faq` per language, and a help desk answer joins it through `POST /markup/faq/questions` (`routes/markup/addFaqQuestion.route.ts`, permission `faqQuestionAdd`, a staff permission of `orga` and `admin` via the migration `20261130201605_faq_question_add`, apart from `markupEdit`). It appends `## <question>` and the answer to the page of the given language with `MarkupContentRepository.append`, a single `INSERT ... ON DUPLICATE KEY UPDATE` with `CONCAT`, so two appends at once lose nothing, and a missing page is created as `# FAQ` first. Every write raises `markupContent.version`: `GET /markup` answers it, and `PUT /markup/:id` takes the version the editor loaded and refuses a stale one with 409 `markupChanged`, so an admin's save never drops a question appended meanwhile (the editor skips the live refresh); `PageFaq.vue` takes the next version from the save's answer. A game's text works the same way: `gameInformation.version` is raised only by `PUT /gaming/game-information/:id/content` (the name edit leaves it alone), which refuses a stale version with 409 `gameInformationChanged`, and `gameInformation/[slug].vue` takes the next version from the save's answer. `splitsFaq` refuses an answer that would still split or break the FAQ, with `faqAnswerInvalid`: a level 1 or 2 heading (ATX, setext, also inside a quote or list item, but not inside a closed code fence) or a code fence that is never closed. Its cases are tested in the route spec. In the frontend the help desk request form suggests up to 3 matching FAQ questions while the user types (`utils/faqMatches.ts`, debounced 300 ms) with links to `/general/faq#<id>`, and a duty member with `faqQuestionAdd` sees "Close and add to FAQ" on a queue ticket (`DialogFaqQuestion.vue`, `useHelpDesk.closeToFaq`), which appends the question first and closes the ticket only after that succeeded.

A download is edited in place with `PUT /general/downloads/:id` (permission `downloadsEdit`, staff of `content` and `admin`): title, description and either a new file, a new link or neither, in which case it keeps its file (a link has to name its url again). The source is read like the create's (`downloads/helper/readDownloadSource.ts`); the replaced file is deleted only after the row was saved. Its image has to be a PNG, JPEG or WebP file (`orderImageType`), as the markup's. The delete (`DownloadsRepository.remove`) reads the row `FOR UPDATE` in its transaction and returns the files it held, so an edit that swapped them meanwhile is waited for and the new files go with the download. A feedback entry is marked handled with `PUT /admin/feedback/:id/handled` (`{ isHandled }`, permission `feedbackHandle`, staff of `orga` and `admin`), which sets or clears `feedback.handledAt`; the page hides the handled ones unless a switch shows them.
