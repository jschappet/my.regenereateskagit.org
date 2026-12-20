// Older Work Set stories stored the title as a leading Markdown heading.
export function storyFields(commit) {
 const body = commit.storyMarkdown ?? '';
 if (commit.storyTitle !== undefined) return {title:commit.storyTitle, body};
 const heading = body.match(/^\s*#[ \t]+([^\r\n]+)(?:\r?\n|$)/);
 if (!heading?.[1].trim()) return {title:'', body};
 return {title:heading[1].trim(), body:body.slice(heading[0].length).replace(/^\r?\n/, '')};
}

export function hasStoryDraft(commit) {
 return !!commit.storyTitle?.trim() || !!commit.storyMarkdown?.trim()
  || commit.storyLocation !== undefined || commit.storyTags !== undefined;
}

export function storyReady(title, body) {
 return !!title.trim() && !!body.trim();
}
