# My Regenerate Skagit

An independent, online-first SvelteKit/TypeScript member workspace backed by
Heron's capabilities API. This project is a sibling of `heron`, `regen-skagit`,
and the other websites. It builds to ordinary static files; no Node server runs
in production.

## Build and serve

```sh
npm ci
npm run check
npm test
npm run build
```

Build command: `npm run build`. Output directory: `dist`.

To rebuild static files automatically as you edit:

```sh
npm run build:watch
```

Keep this running while using `http://my.regen.localhost:8582/`. It performs an
initial build and rebuilds `dist` when source files change. Refresh the browser
after each rebuild. Stop it with Ctrl+C. Each rebuild runs the shared API client integrity check. Changes during a build
are queued for a follow-up build; failed builds keep watching for corrections.
`deploy.site.toml.example` follows the existing website deployment profile format;
set its repository URL when the standalone site repository is created. Deployment
and DNS are not changed by building this app.

Heron's `config/development.toml` contains:

```toml
[[dev_sites]]
hostname = "my.regen.localhost"
root = "../my.regenerateskagit.org/dist"
api_host = "my.regenerateskagit.org"
```

After building, the existing Heron development webserver serves the site at
`http://my.regen.localhost:8582/`. Fixed, prerendered page routes use query
parameters for document identities; deep links need no SPA fallback or special
Caddy rewrite. In production, serve `dist` using the existing file-server setup
and keep `/api/*` routed to Heron on the same origin. Do not route missing API
requests to HTML.

The member hostname is deliberately a separate API host. It requires its own
registered Heron host identity and account membership before real sign-in/content
access works. Public-site permissions are not inherited. This change does not
insert a host or grant roles in any database.

## Storming the Sound

See the [one-story presentation runbook and temporary workflow decisions](STORMING-THE-SOUND.md) for the event scope, QR code, reviewer process and refactor backlog.

## Work Set onboarding

Deploy Heron with migration `2026-12-20-000001_work_set_onboarding` before
publishing the member app. Set the member host’s base URL to
`https://my.regenerateskagit.org` for verification emails. Check that its
capabilities include `onboarding_defaults` and `onboarding_preview`.

Both Join links open `/join/`. Heron supplies the three starting Work Sets
tagged `onboarding-default`. An admin can also open a saved Work Set they
created, expand **Share this Work Set**, and send the link and passcode
separately. The invitation includes selected task titles and details.
Review that text for private information before sharing.

Registration saves the instructions and source revision with the account.
After verification, first sign-in creates the member’s own Work Set in
Todo List. Open it to read the original instructions and add personal work.
Reopening the same link with the passcode and the original account returns
to that task. The passcode stays out of the URL and browser storage.

## Develop and preview

For Vite hot reload against your existing Heron server, copy `.env.example` to
`.env` and run `npm run dev`. Its optional API proxy targets the member-host alias.
The built site does not depend on Vite or this proxy.

For UI review without touching real accounts:

```sh
npm run dev:preview
```

Open the printed local URL. The sample invitation is available at `/invitations/?id=00000000-0000-4000-8000-000000000020`.
The clearly labelled **Sample workspace** uses an
in-memory API fixture in the development server. Edits disappear when that server
stops. Sign-in accepts test credentials only in this explicit preview mode.
The fixture is not a fallback for failed real requests, is not included in the
production bundle, and is never enabled by `npm run build`.

## Shared API client

All application API operations use named capabilities through `@heron/api-client`.
`vendor/heron-api-client` is a synchronized copy of Heron's canonical package,
not a separate implementation. This allows isolated checkout/build/deployment
without requiring a neighboring Heron checkout on the deployment machine.

From Heron, update with `node utils/sync-member-client.mjs`; use `--check` to verify.
The site's prebuild integrity check validates its checked-in client manifest.
Do not edit the vendored files independently.

## First working slice

- Existing Heron sign-in/session handling and capability discovery.
- Personal workspace, searchable library, independent interests/ideas/stories,
  and experiments linked to their own step drafts.
- Eleven guided journey steps, Markdown editing, and explicit revision saves.
- Account/document/tab-scoped recovery copies, unsaved-navigation guards,
  conflict comparison, and deliberate conflict resolution.
- Read and restore historical versions as new saves.
- Partner-or-solo planning and meeting dates; the clock starts only after an
  explicit participation decision and valid ordered meeting dates.
- Invitation drafting and email delivery, with unverified recipient accounts,
  private account setup links, and public invitation snapshots.
- Recipient-only acceptance/decline. Acceptance creates an independent experiment
  linked as growing from or alongside the original. Other signed-in visitors can
  request to follow along; owners can see requests and delivery/response status.
- Connections from actual ledger graph relationships; explicit work recording.
- Private experiment ZIP export with readable Markdown, permanent IDs,
  relationships, private notebook metadata, work logs, optional full history,
  and same-origin uploaded attachments. External attachments remain references
  and are listed in the export manifest/README. A failed local attachment fetch
  fails the export rather than silently dropping it.

## Intentional boundaries

This release edits private work. The public invitation board, ongoing notifications,
shared scheduling agreements, Group/Public
sharing, publishing review, and cross-host publishing remain separate work.
Partner confirmation here is an owner's record of an arrangement made outside
the app; it is not server-verified acceptance. The final step prepares review
notes and exports, not an operational publishing submission.

The five story questions have not been defined. The story editor is freeform
until their wording is agreed. Earlier experiment notebooks remain accessible
and exportable; they are not silently converted into step documents.

Recovery copies protect editing in the browser. They are not an offline document
store or a sync system. Export uses the latest saved documents returned when the
export starts. It does not include edits still open in an editor. Restoring history
never revives publishing approval.

## Invitation delivery

Requires Heron’s `2026-11-05-000003_member_invitations` migration and invitation
capabilities. Email uses the existing Heron SMTP configuration and host base URL.
No mail is sent during builds or tests. Failed delivery remains recorded and can
be retried after one minute. A send interrupted by a server restart can be retried
after ten minutes; as with SMTP generally, an interrupted acknowledgement may
result in a duplicate email, but not a duplicate invitation or experiment.

The invitation URL exposes only its saved invitation text, experiment title, and
sender name. It never exposes the experiment notebook or recipient address.
Account setup credentials are separate, single-use, hashed in storage, expire
after seven days, and travel in a URL fragment removed by the landing page. New
accounts verify their email by completing this setup. Accepting an invitation
grants an initial host membership without overriding a previous revocation.
Acceptance creates a private experiment without starting its clock or confirming
meeting dates. Follow requests record interest; they grant no notebook access.

## Recovery, source documents, and ledger summary

Sign-in includes **Forgot password?**. Email recovery uses host-bound, single-use
30-minute tokens and requires Heron’s
`2026-11-05-000004_member_password_resets` migration. The request and reset forms
are public static routes; account existence is not disclosed by the request
response. SMTP delivery needs the existing server email settings. Builds and
sample preview do not send email.

Connections includes links to the original referenced document and its source.
Journey documents open at their experiment step. Accepted invitations link back
to the public invitation snapshot while the inviter’s notebook stays private.

**More → Ledger summary** is available to signed-in members. Everyone sees the
same site-wide category/connection/activity counts. The D3 graph adapts the
RegenSkagit ledger interface and includes filters, zoom, dragging, and count
tables. The summary API returns aggregated categories only: no individual
identities, document titles, content, email, or raw ledger rows reach the browser.

## Public shares and link previews

The **Invitation** journey step brings invitations and public experiment sharing
together. Choose **Invite someone to explore alongside me** or **Share experiment
story & impact**. Other journey steps link here through **Invite or share**. Choose a cover photo and description, review the public text, then create
a public share link. Copy, text, and email controls use a preview-ready URL.
Recipients see only the explicitly shared snapshot; notebooks and other journey
notes remain private. Owners can update or stop a public share.

Requires Heron's `2026-11-06-000001_member_shares` migration. The shared URLs return
Open Graph and Twitter card tags in their initial HTML, including the specific
photo, title, description, and canonical URL. No JavaScript crawler support or
additional production proxy rules are required. A default local photograph is
included; uploaded cover photos use the existing public upload store. Messaging
apps control preview display and caching, so older cards can take time to update.

## Invitation role groups

**Invite or share → Manage invitations & role groups** supports separate feedback,
follow-along, collaboration, and advisor invitations. Each invitation has its own
public text, link and ledger group. People & roles shows membership, private
feedback, and audit history; owners can remove membership or close invitations.
Viewer sections can be Private, Public, or shared with selected role groups.
Accepting one invitation grants no access to another invitation's group and no
editing or ownership. Feedback needs no account and creates no membership.
Requires HERON's `2026-11-06-000004_invitation_role_groups` migration. Existing
test invitations are not migrated into role groups. In `dev:preview`, sign in as
`guest` with any sample password to review recipient actions; other sample
usernames use the owner identity. No real mail is sent in sample preview.

### Story prompts

Site administrators and reviewers can edit prompts in **Manage Content → Story prompts**.
Saving a draft keeps it in Heron for more editing. Publishing makes that revision
available to the next site build. Run the normal site deploy to update Draft Story.

With `HERON_BUILD_ORIGIN` set to this site's Heron origin, the build reads
`/api/config/story-prompts` and fails if Heron cannot supply a valid published
revision. Local builds without that variable use `content/story-prompts.json`.

For the initial rollout, deploy the updated Heron backend first. Run the frontend
locally against that site using `HERON_ORIGIN`, open the editor as a reviewer or
admin, and publish the five prefilled prompts. Alternatively, use a one-time
frontend build without `HERON_BUILD_ORIGIN` to make the editor available on the
site for that first publish. The production build can then fetch the published
revision.
