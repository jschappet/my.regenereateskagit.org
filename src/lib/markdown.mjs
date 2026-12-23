import MarkdownIt from 'markdown-it';

// Invitation authors can use Markdown, but cannot supply HTML or executable URLs.
const markdown = new MarkdownIt({html:false,breaks:true});
export function renderMarkdown(source){return markdown.render(source||'');}
export function describeMarkdown(source,limit=240){
 const tokens=markdown.parse(source||'',{});
 const text=tokens.filter((token,index)=>token.type==='inline'&&tokens[index-1]?.type==='paragraph_open').map(token=>(token.children||[]).filter(t=>['text','code_inline','softbreak','hardbreak'].includes(t.type)).map(t=>t.type.endsWith('break')?' ':t.content).join('')).join(' ').replace(/\s+/g,' ').trim();
 return text.length>limit?text.slice(0,limit-1).trimEnd()+'…':text;
}

export function markdownImages(source) {
 return markdown.parse(source || '', {}).flatMap(token => (token.children ?? [])
  .filter(child => child.type === 'image')
  .map(child => ({ url: String(child.attrGet('src') ?? ''), description: child.content })));
}

// Question fields and task excerpts contain prose, never image or formatting syntax.
export function storyText(source) {
 return markdown.parse(source, {}).flatMap(token => {
  if (token.type === 'fence' || token.type === 'code_block') return [token.content.trimEnd()];
  if (token.type !== 'inline') return [];
  const text = token.children.map(child => {
   if (child.type.endsWith('break')) return '\n';
   return child.type === 'text' || child.type === 'code_inline' ? child.content : '';
  }).join('');
  return text ? [text] : [];
 }).join('\n\n');
}

export function storyHeadings(source) {
 return markdown.parse(source, {}).filter(token =>
  token.type === 'heading_open' && token.tag === 'h2' && token.level === 0
 ).map(token => token.map[0]);
}
