// The pre-shoot brief clients fill in for Video Lab jobs. Questions match Video Lab's templates.
export const BRIEF_TYPES = {
  dj: { label: 'DJ / artist', questions: [
    ['who', 'Your DJ name, Instagram handle and best number'],
    ['event', 'Event, venue, date, and your set time and length'],
    ['goal', 'What should this content do for you? (bookable reel, promote your next date, grow your page)'],
    ['need', 'What do you want back? (short reels, full recap, photos, a talking-head interview)'],
    ['moments', 'Moments that matter: drops, mic moments, crowd, special guests'],
    ['vibe', 'A video you love (link) and the music vibe'],
    ['names', 'Anyone who should be tagged or named, and anyone to leave out'],
    ['deadline', 'When do you need it by?'],
    ['budget', 'Your budget range'],
  ] },
  venue: { label: 'Venue / nightlife', questions: [
    ['who', 'Your name, role and best number'],
    ['event', 'Event name, date, start time and address'],
    ['goal', 'What should this video do? (fill the next dates, win new guests, show the space)'],
    ['need', 'What do you want back? (recap video, reels, photos) and where it will post'],
    ['spaces', 'Floors or rooms to cover, and how much of each'],
    ['people', 'DJs, staff, owners or hosts to feature (with handles)'],
    ['next', 'Next dates to promote'],
    ['vibe', 'A video you love (link) and any music you want'],
    ['names', 'Anyone to tag, and anyone to leave out'],
    ['deadline', 'When do you need it by?'],
    ['budget', 'Your budget range'],
  ] },
  brand: { label: 'Brand', questions: [
    ['who', 'Your name, brand and best number'],
    ['product', 'The product(s) to feature'],
    ['goal', 'What should this content do? (launch, sales, awareness at an event)'],
    ['need', 'What do you want back, and where will it post?'],
    ['rules', "Must-shows and rules: logo, packaging, how it's held or poured, anything to avoid"],
    ['event', "Where and when, if it's at an event"],
    ['vibe', 'A video you love (link)'],
    ['deadline', 'When do you need it by?'],
    ['budget', 'Your budget range'],
  ] },
  private: { label: 'Private event', questions: [
    ['who', 'Your name and best number'],
    ['event', "What's the occasion, date, time and address?"],
    ['timeline', "The day's timeline and key moments (entrance, toast, cake)"],
    ['vips', 'The people who must be in it'],
    ['need', 'What do you want back? (highlight film, full gallery)'],
    ['vibe', 'A video you love (link) and music you like'],
    ['deadline', 'When do you need it by?'],
    ['budget', 'Your budget range'],
  ] },
};

export const briefType = (t) => (BRIEF_TYPES[t] ? t : 'venue');

// Keeps only known answers, trimmed and capped. Returns null if nothing was answered.
export function cleanAnswers(type, raw) {
  const out = {};
  for (const [id] of BRIEF_TYPES[briefType(type)].questions) {
    const v = raw && typeof raw[id] === 'string' ? raw[id].trim().slice(0, 2000) : '';
    if (v) out[id] = v;
  }
  return Object.keys(out).length ? out : null;
}

// Plain text in the order of the questions, ready to paste into Video Lab's "Their answers" box.
export function briefText(type, answers, who = {}) {
  const q = BRIEF_TYPES[briefType(type)].questions;
  const head = [who.name && 'Name: ' + who.name, who.handle && 'Instagram: ' + who.handle, who.contact && 'Contact: ' + who.contact].filter(Boolean);
  const body = q.map(([id, label], i) => `${i + 1}. ${label}\n${answers[id] || '(no answer)'}`);
  return [...head, '', ...body].join('\n').trim();
}
