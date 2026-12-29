import {storyText} from './markdown.mjs';

export const attentionQuestions = [
 {heading:'What have you noticed?', prompt:'What have you seen or heard that tells you it needs attention?'},
 {heading:'Why it matters', prompt:'What makes this important to you?'},
 {heading:'Still curious', prompt:'What would you like to understand better about this situation?'}
];

// Read drafts from the earlier multi-question flow.
// Only split generated headings. answerSource escapes heading syntax typed by authors.
export function attentionAnswers(source) {
 const answers = attentionQuestions.map(() => '');
 for (const section of source.split(/(?=^## )/m)) {
  const i = attentionQuestions.findIndex(({heading}) => section.startsWith('## ' + heading + '\n'));
  const text = storyText(i < 0 ? section : section.slice(section.indexOf('\n')));
  const index = Math.max(i, 0); // Older single-field stories belong in the first answer.
  answers[index] = [answers[index], text].filter(Boolean).join('\n\n');
 }
 return answers;
}
