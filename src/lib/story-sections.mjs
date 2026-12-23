import {storyHeadings, storyText, markdownImages} from './markdown.mjs';
import {storyQuestions, photoStep} from './story-title.mjs';

const oldHeadings = new Map([
 ['Photos', photoStep], ['Setting the scene', 1], ['A moment that stood out', 3], ['What’s possible now', 5]
]);

// Keep the original source of every untouched section, including older free-form stories.
export function readSections(body) {
 const lines = body.split('\n');
 const starts = [];
 for (const line of storyHeadings(body)) {
  const heading = lines[line].match(/^##\s+(.+)$/)?.[1].trim();
  const index = oldHeadings.get(heading) ?? storyQuestions.findIndex(q => q.heading === heading);
  if (index >= 0) starts.push({line, index});
 }
 if (!starts.length || starts[0].line > 0) starts.unshift({line:0, index:-1});
 return starts.map(({line, index}, i) => {
  const source = lines.slice(line, starts[i+1]?.line).join('\n').trim();
  const content = index < 0 ? source : source.slice(source.indexOf('\n') + 1);
  return {index, source, text:storyText(content), photos:markdownImages(content)};
 }).filter(section => section.source);
}

export function addSection(sections, index) {
 const at = sections.findIndex(section => section.index > index);
 const result = sections.slice();
 result.splice(at < 0 ? result.length : at, 0, {index, source:'', text:'', photos:[]});
 return result;
}
