# Skagit stories · three ways to share a story

Updated December 25, 2026. This is a temporary event workflow. Keep work for the presentation limited to registration, login, one private story per activity, submission, approval, and map display. The only supporting work is sharing this activity by short link and QR code.

## Presenter runbook

1. Deploy the member app to my.regenerateskagit.org. Confirm that Heron already supports Work Set onboarding, email verification, member drafts, story submission, reviewer approval and the member map. See [Work Set onboarding](README.md#work-set-onboarding). The event code introduces no new API or database migration.
2. Open [the invitation screen](https://my.regenerateskagit.org/?share) on the projector. The [downloadable QR code](static/spot-qr.svg) and **my.regenerateskagit.org/** both open the same activity. Do not distribute the code until the production route is live.
3. Ask attendees to choose **A place you love**, **A spot that needs attention**, or **My day in Skagit**. Then register and verify email or sign in. If verification opens in another browser, scan again and choose the same activity.
4. For **A place you love**, read the introduction, name the place, add or skip a photo, answer the three prompts in one required reflection, then enter the location and optional details. Review and select **Share this place** to send it for approval. The home page confirms submission. The other activities use **Write**, **Location**, and **Review**, with optional details on Review and **Add to map for review** to submit. All three save changes automatically.
5. A designated reviewer opens [Manage Content](https://my.regenerateskagit.org/admin/content/) on a separate device. Refresh submitted stories. Check each story, byline, and approximate location before approving. The queue covers the entire site. Leave doubtful submissions pending. Keep this device off the projector.
6. Sign in on the presentation device and open [Display map](https://my.regenerateskagit.org/?map). Use **Refresh map** after approvals. This view shows only published Storming the Sound stories and excludes private drafts and pending submissions. The Experiments map still shows the broader community. Public site detail pages can lag behind approval.

## Release check

Use a fresh email address and a separate reviewer account on the deployed host. Verify mail delivery, the return from verification, phone QR scanning, private save and reload, duplicate submission prevention, and a marker appearing only after approval. Check projector network access to the map tiles. Use a story approved for public display. Preview mode simulates registration and approval and sends no mail.

## Temporary decisions and refactor backlog

Track these as **TODO(STS-refactor)** after the event.

- **Sharing.** Three fixed activities act as shared Work Sets. Each account saves an independent private workspace and review copy per activity. The original favorite spot keeps its existing document IDs. The link grants no access to someone else's data. Replace the fixed templates in `src/lib/storming-activities.mjs` with a versioned, organizer-selected Work Set and explicit sharing permissions. Keep saved document identities stable.
- **Registration.** Heron requires a starting Work Set. Place prompts use the landscape default and event reflections use the event default. New members also receive that normal starter in their Todo List. Event work is separate. A one-hour browser flag routes verified logins back to the event without storing credentials. Replace this with a server-bound invitation destination that works across devices. Remove the event branch from `/join/` once migrated.
- **Short link.** The story chooser lives at `/` and the member workspace at `/home/`. The original `/spot/` link redirects to the chooser with its query parameters intact. Its QR uses the production URL even in local preview. Replace the fixed URL and SVG with per-Work-Set link creation, revocation and QR generation. Preserve existing printed links.
- **Story.** The event skips the usual task and questionnaire flow. It uses a single text answer and a public area rounded to two decimal places before saving. It does not request an exact address. Keep normal authentication, revision checks and reviewer approval. Consolidate this form with the guided editor and remove the special map link in `src/lib/experiment-map.mjs` once the shared editor supports this template.
- **Presentation.** For another event, set `mapEvent` in `src/routes/+page.svelte` to its ID, title and activities configuration. Reserve `legacyStoryTypes` for the original Storming the Sound event. Explicit Event IDs always take precedence. Keep private drafts out of projected views. No new social, photo, experiment, or collaboration features are required for this presentation.

## Paper story pilot · December 25

Generate new US Letter pages with Python and ReportLab from the member app directory.

```sh
python3 tooling/story-sheets.py ../output/pdf/storming-batch-02.pdf --count 25
```

Print single-sided at actual size, **one copy per page**. Never photocopy a blank sheet for a second writer. Run the generator with a new filename for additional sheets. Each QR points to the production root route with the printed sheet ID. Deploy the updated site and scan a test print before distributing the batch.

1. Anyone can choose a prompt and write or sketch offline. Do not ask for contact details on the page.
2. With the writer’s permission, scan the QR or select **Paper story** at / and enter the ID. Sign in or register. Rescan after verification if using another browser.
3. Match the printed ID to the screen. Choose Handwritten page or Related photo, check the preview, then link it. Upload additional images with the same account and ID. A volunteer helping multiple people should check the new ID each time.
4. Reopen the same code with the same account to see linked images. The workspace title and image descriptions include the ID. Keep the paper until both images are confirmed. Uploads do not submit a story to map review.

**TODO(STS-refactor)** The sheet ID identifies paper, not a person or permission. Each account has its own record for that ID. Scans by different accounts do not merge. The current file service returns accessible image URLs. Avoid sensitive information. Before handling confidential material or sharing records across volunteers, add access-controlled storage, an organizer intake queue and a consent process. Current limits are JPG, PNG or WebP up to 5 MB per file.

### Managing uploads

Deploy the rebuilt Heron service first and verify its embedded `2026-12-25-000001_uploads` migration has run. Then deploy the member site. Tracking starts with new files sent to `POST /api/upload`. Older files have no reliable site or uploader record and are left untouched. Audio transcription and problem reports use separate endpoints.

In **Administration → Uploads**, search for the printed sheet ID to see uploads from all volunteers on this site. You can also search by username, original filename, upload ID or document ID. A file appears as soon as the upload succeeds. Its first matching draft save by the uploader supplies the document and, for paper stories, sheet ID. An interrupted save can leave a file with no linked draft. Reviewing a file does not publish a story or restrict access to the image.

Check the preview and file details before choosing **Remove permanently**. Heron deletes the file and removes its photo entry from the current linked paper draft. Other references, including published pages and older revisions, may still contain the broken link. The **Removed** filter shows the audit record, including who removed the file and when. The old bulk cleanup route has been retired.

## Tracing submissions

Deploy Heron first, then the member app. No database migration is needed. In **Manage Content**, open **Event story report** and use **Refresh** to reload the report and review queue. Administrators and reviewers can see the username behind an anonymous byline. Keep this screen off the projector.

The report shows current submissions, including those approved, deployed, returned for changes or rejected. The Submitter column shows the account username and author byline. Select a title to read the story in a dialog. Close it with Close or Escape. Document and workspace UUIDs stay hidden. Heron uses the authenticated owner in `submitted_by` and records `event_id`, `work_set_id`, `source_workspace_id` and `source_workspace_revision_id` in publication metadata. The revision identifies the private workspace snapshot at submission. Reviewers do not need access to that snapshot.

- **Recorded** means the stored Event, Work Set and workspace agree with the publication key.
- **Inferred** means the association comes from the older publication key alone. It cannot establish the historical event occurrence independently.
- **Check links** indicates incomplete or inconsistent metadata. **Duplicate** indicates multiple submitted documents for the same publication key. Compare document IDs and revision histories before resolving these records. The report never merges or removes them.

The three current Work Set IDs are reserved for `storming-the-sound-01`. For another occurrence, register distinct Work Set IDs and a new Event ID in Heron and the member app. Preserve the existing mapping for historical reports.
