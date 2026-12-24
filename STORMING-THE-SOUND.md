# Storming the Sound · one story on the map

Decision recorded December 23, 2026. This is a temporary event workflow. Keep work for the presentation limited to registration, login, one private story, submission, approval, and map display. The only supporting work is sharing this activity by short link and QR code.

## Presenter runbook

1. Deploy the member app to my.regenerateskagit.org. Confirm that Heron already supports Work Set onboarding, email verification, member drafts, story submission, reviewer approval and the member map. See [Work Set onboarding](README.md#work-set-onboarding). The event code introduces no new API or database migration.
2. Open [the invitation screen](https://my.regenerateskagit.org/spot/?share) on the projector. The [downloadable QR code](static/spot-qr.svg) and **my.regenerateskagit.org/spot/** both open the same activity. Do not distribute the code until the production route is live.
3. Ask attendees to register and verify their email or sign in with an existing account. If verification opens in another browser, follow the Storming the Sound link on the verified sign-in screen or scan again.
4. Read the prompt aloud. **Tell us about your favorite spot in Skagit.** Name the place and write a few sentences about why it matters. Choose **Save privately** to keep the story off the public map. To submit, tap the map or choose a nearby town, then choose **Add to map for review**. Closing the form before saving loses unsaved text.
5. A designated reviewer opens [Manage Content](https://my.regenerateskagit.org/admin/content/) on a separate device. Refresh submitted stories. Check each story, byline, and approximate location before approving. The queue covers the entire site. Leave doubtful submissions pending. Keep this device off the projector.
6. Sign in on the presentation device and open [Display map](https://my.regenerateskagit.org/spot/?map). Use **Refresh map** after approvals. This view shows the existing community feed of approved and publicly shared stories. It excludes private drafts and pending submissions, including the presenter's. It is not restricted to this event. The feed provides titles and coordinates. Public site detail pages can lag behind approval.

## Release check

Use a fresh email address and a separate reviewer account on the deployed host. Verify mail delivery, the return from verification, phone QR scanning, private save and reload, duplicate submission prevention, and a marker appearing only after approval. Check projector network access to the map tiles. Use a story approved for public display. Preview mode simulates registration and approval and sends no mail.

## Temporary decisions and refactor backlog

Track these as **TODO(STS-refactor)** after the event.

- **Sharing.** A fixed activity acts as the shared Work Set. Everyone receives the same prompt. Each account saves one independent private workspace and one review copy. The link grants no access to someone else's data. Replace the fixed template in `src/routes/spot/event.mjs` with a versioned, organizer-selected Work Set and explicit sharing permissions. Keep saved document identities stable.
- **Registration.** Heron requires a starting Work Set. The event uses its landscape default. New members also receive that normal starter in their Todo List. Event work is separate. A one-hour browser flag routes verified logins back to the event without storing credentials. Replace this with a server-bound invitation destination that works across devices. Remove the event branch from `/join/` once migrated.
- **Short link.** The static route `/spot/` is the event's one short link. Its QR uses the production URL even in local preview. Replace the fixed URL and SVG with per-Work-Set link creation, revocation and QR generation. Preserve existing printed links.
- **Story.** The event skips the usual task and questionnaire flow. It uses a single text answer and a public area rounded to two decimal places before saving. It does not request an exact address. Keep normal authentication, revision checks and reviewer approval. Consolidate this form with the guided editor and remove the special map link in `src/lib/experiment-map.mjs` once the shared editor supports this template.
- **Presentation.** Replace the current all-community map and manual refresh with an event filter if future organizers need a dedicated display. Keep private drafts out of projected views. No new social, photo, experiment, or collaboration features are required for this presentation.
