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

export const storyQuestions = [
 {
  phase: 'Before the project',
  question: 'What are you setting out to do?',
  starter: 'I’m hoping to...',
  heading: 'What I set out to do'
 },
 {
  phase: 'After the project',
  question: 'Give us the basics.',
  starter: 'Who:\nWhat:\nWhen:\nWhere:',
  heading: 'The basics'
 },
 {
  phase: 'After the project',
  question: 'What actually happened?',
  starter: 'We started by...\nThen...\nWhat surprised me was...',
  heading: 'What actually happened'
 },
 {
  phase: 'After the project',
  question: 'Tell about a moment that stays with you (or two).',
  starter: 'I was...\nSomeone said...\nI felt...',
  heading: 'A moment that stays with me'
 },
 {
  phase: 'After the project',
  question: 'What are you taking away from this experience?',
  starter: 'Before, I thought...\nNow I...',
  heading: 'What I’m taking away'
 },
 {
  phase: 'After the project',
  question: 'What’s next? Any new interests or directions?',
  starter: 'I’m curious about...\nMy next step is...',
  heading: 'What’s next'
 },
 {
  phase: 'Optional',
  question: 'What do you find yourself retelling?',
  starter: 'The part I keep telling people is...',
  heading: 'The part I keep retelling'
 }
];

export const photoStep = storyQuestions.length;

export function storyStart(commit) {
 if (commit.storyTitle?.trim() || commit.storyMarkdown?.trim() || commit.storyGuide === null) return null;
 const saved = commit.storyGuide;
 if (saved?.answers.length === storyQuestions.length) return saved;
 const answers = storyQuestions.map(item => item.starter);
 if (saved?.answers.length === 4) {
  // The original guide asked for basics, purpose, a moment and new possibilities.
  const positions = [1, 0, 3, 5];
  saved.answers.forEach((answer, index) => {
   if (answer.trim()) answers[positions[index]] = answer;
  });
  // Start at the first unanswered question so new sections aren't skipped.
  const step = answers.findIndex((answer, index) => answer === storyQuestions[index].starter);
  return {step, answers};
 }
 return {step: 0, answers};
}

export function answerSource(index, text, images = []) {
 const question = storyQuestions[index];
 const starters = question?.starter.split('\n') ?? [];
 const prose = text.split('\n').filter(line => !starters.includes(line.trim())).join('\n').trim()
  .replace(/([\\`*_{}[\]<>#+!|~&])/g, '\\$1')
  .replace(/^(\s*)([-=]|\d+[.)])(?=\s|$)/gm, (_, space, marker) =>
   space + marker.slice(0,-1) + '\\' + marker.slice(-1));
 const body = [prose, ...images].filter(Boolean).join('\n\n');
 if (index === photoStep) return body ? '## Photos\n\n' + body : '';
 return body && question ? '## ' + question.heading + '\n\n' + body : body;
}

export function assembleStory(answers, images = {}) {
 return storyQuestions.map((_, index) => answerSource(index, answers[index] ?? '', images[index]))
  .concat(answerSource(photoStep, '', images[photoStep])).filter(Boolean).join('\n\n');
}
