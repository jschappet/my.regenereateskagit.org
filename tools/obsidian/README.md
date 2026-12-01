# Heron Enter for Obsidian

Desktop and iPhone test build for issue [#13](https://github.com/jschappet/my.regenereateskagit.org/issues/13). It connects directly to my.regenerateskagit.org. The sign-in session stays in memory until Obsidian closes, the plugin unloads, or you sign out.

## Build and install

After installing dependencies from the repository root, run `node tools/obsidian/build.mjs` there. Copy `tools/obsidian/dist/heron-enter` into your test vault's `.obsidian/plugins/` directory. Reload Obsidian and enable **Heron Enter** in Community plugins.

For an iCloud vault, copy the built plugin into the same vault’s `.obsidian/plugins/` folder on your Mac. Once it syncs, reopen the vault on iPhone and enable **Heron Enter** in Community plugins. Open the Command palette from the mobile toolbar and sign in separately on the phone. Vault sync copies the notes and plugin files. Use **Save Enter to Heron** to send edits to the website.

## Use the plugin

Heron Enter runs from Obsidian’s **Command palette**. This version has no settings page.

1. Press **⌘P** on Mac or **Ctrl+P** on Windows or Linux. Type **Heron Enter**, choose **Heron Enter: Sign in**, and enter your my.regenerateskagit.org username and password. Wait for the **Signed in to Heron** notice.
2. Run **Heron Enter: Browse Enters** and choose a workspace. The plugin creates a project folder such as `Heron Enters/demo_project/` and opens `workspace.md`. Follow its nested links to the individual Enter notes. Each note gets a title-based filename such as `gather_materials.md`. Browsing the same workspace again updates the generated outline, adds missing notes, and moves older imports from **Heron Enters** into the project folder while preserving their contents. Existing top-level project folders are moved into **Heron Enters** when reopened. Notes added outside the generated outline on `workspace.md` are preserved. The workspace links to **Completed commits**, where each saved Commit has a Markdown note with its results and any saved Story. Reopen the workspace to update these notes from Heron.
3. In the note’s **Properties**, edit **title** to change the Enter’s interest. Edit the Markdown body below Properties to change its notes. If Properties is hidden, switch to **Source mode** and edit the value on the `title:` line and the text below the closing `---`. Edit **tags** as a list and **location** as text or an existing Heron location value. Use an empty tags list to clear tags. Custom properties are saved with the Enter as Obsidian metadata. Leave the `heron_*` properties as they are. Use **Heron Enter: View Enter details** to see saved tags, location, and other fields.
4. With that note active, run **Heron Enter: Save Enter to Heron** and wait for **Enter saved to Heron**. Obsidian saves local text as you type. The command sends your changes to the server.
5. Run **Heron Enter: Open in Heron**. Sign in in the browser if prompted, then select the same Enter in the workspace tree and check the title and notes.
6. To pull the saved version back into Obsidian, return to the note and run **Heron Enter: Refresh Enter from Heron**.

If searching for **Heron Enter** in the Command palette returns no commands, check that **Settings → Community plugins → Heron Enter** is enabled in this vault. If it is listed and enabled, reload Obsidian and try again.

If the same Enter’s title or notes change online while you are editing, the plugin keeps your local changes and reports the conflict. To reconcile, copy your edits, restore the local note to its last synced values, refresh it, and reapply your edits.

Run `node --test tools/obsidian/heron.test.mjs` from the repository root to verify that updating an Enter preserves the rest of the document.
