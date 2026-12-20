export const prompts = [
 { label: 'Feelings', stem: 'When I did this, I felt', icon: 'M20 5a5 5 0 0 0-7 0l-1 1-1-1a5 5 0 0 0-7 7l8 8 8-8a5 5 0 0 0 0-7Z' },
 { label: 'Values', stem: 'This matters to me because', icon: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM16 8l-3 5-5 3 3-5Z' },
 { label: 'Actions', stem: 'The next step I want to take is', icon: 'M4 6h11m-4-4 4 4-4 4M4 17h16m-4-4 4 4-4 4' },
 { label: 'Relationships', stem: 'This work connected me with', icon: 'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 20a7 6 0 0 1 14 0M16 5a4 4 0 0 1 0 7m2 2a6 6 0 0 1 5 6' }
] as const;

export type Prompt = typeof prompts[number];
