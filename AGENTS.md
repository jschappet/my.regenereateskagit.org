# Branching workflow

- Use one short-lived branch per issue or feature. Start from a clean working tree and an up-to-date `main`. Preserve any unrelated local changes.
- Run `git switch main`, `git pull --ff-only origin main`, then `git switch -c codex/<issue>-<short-description>`. Use a descriptive name if there is no issue number.
- Before opening a PR, fetch `origin` and merge `origin/main` into the feature branch. Repeat if the PR develops conflicts. Review conflicting changes individually and preserve the intent of both branches.
- Review the diff against `origin/main` and run `npm run check`, `npm test`, and `npm run build` before merging.
- When authorized, squash and merge into `main`. Verify the merge on GitHub, switch back to `main`, and fast-forward it. Delete the merged remote and local feature branches after confirming there are no unmerged changes.
- Never reuse a squash-merged branch. Start follow-up work on a fresh branch from the updated `main`.
