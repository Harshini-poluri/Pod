// Copy-ish content: room names, topic jar prompts, reactions, emoji covers.

const FIRST = ['pink', 'sunday', 'cozy', 'velvet', 'glitter', 'honey', 'midnight', 'cherry', 'peachy', 'lilac', 'butter', 'cloud'];
const SECOND = ['latte', 'spill', 'gossip', 'matcha', 'brunch', 'sparkle', 'daydream', 'mixtape', 'slumber', 'bestie', 'croissant', 'lipgloss'];
const THIRD = ['club', 'sesh', 'hour', 'lounge', 'diaries', 'circle', 'corner', 'hotline'];

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** e.g. "pink-latte-club". The random suffix keeps strangers from guessing a live room. */
export function cuteRoomName(): string {
  const tail = Math.random().toString(36).slice(2, 6);
  return `${pick(FIRST)}-${pick(SECOND)}-${pick(THIRD)}-${tail}`;
}

export const ROOM_RE = /^[a-z0-9-]{3,48}$/;

/** Accepts a bare room name or a pasted invite link. */
export function parseRoomInput(input: string): string | null {
  const text = input.trim().toLowerCase();
  const fromLink = text.match(/\/r\/([a-z0-9-]{3,48})/);
  if (fromLink) return fromLink[1];
  const slug = text.replace(/\s+/g, '-');
  return ROOM_RE.test(slug) ? slug : null;
}

export const TOPICS = [
  "What's the most unhinged thing you did this week?",
  'What is your current comfort show and why is it a rewatch?',
  'Tell us a hill you will absolutely die on.',
  'Who in this room would survive a reality show the longest?',
  "What's a tiny thing that made your whole day recently?",
  'What was your most embarrassing phase? Photos encouraged.',
  'Green flag you only recently learned to appreciate?',
  "What's something you pretend to like but secretly don't?",
  'Describe your week as a movie title.',
  'What would your villain origin story be?',
  "What's the best advice an older sister (real or honorary) ever gave you?",
  'What is your Roman Empire right now?',
  'If the group chat had a theme song, what is it?',
  'What purchase under $20 changed your life?',
  "What's a compliment you still think about?",
  'What are you manifesting this month?',
  'Which song do you know every single word to?',
  "What's the pettiest reason you ever stopped talking to someone?",
  'What is your go-to "treat yourself" order?',
  'What would you tell your 15-year-old self?',
];

export const randomTopic = (not?: string): string => {
  let t = pick(TOPICS);
  while (t === not) t = pick(TOPICS);
  return t;
};

export const REACTIONS = [
  { emoji: '💖', label: 'heart' },
  { emoji: '👏', label: 'clapping' },
  { emoji: '😂', label: 'laughing' },
  { emoji: '🔥', label: 'fire' },
] as const;

export const FACE_EMOJI = ['😎', '🥺', '😜', '🐱', '🐰', '🦋', '🌸', '💖', '✨', '🍓', '🧸', '👑'];
