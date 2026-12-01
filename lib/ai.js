// The concierge: answers simple guest questions straight away so the photographer can keep shooting.
// Only runs when ANTHROPIC_API_KEY is set. It always says it is an assistant, never the photographer.

export const aiOn = () => !!process.env.ANTHROPIC_API_KEY;

const money = (c) => '$' + (c / 100).toFixed(c % 100 ? 2 : 0);

export async function conciergeReply({ venue, photographer, photoCount, ent, history }) {
  if (!aiOn()) return null;
  const facts = [
    `Venue: ${venue.name}. Photographer: ${photographer.display_name}.`,
    venue.pricing_mode === 'guest_pays'
      ? `Prices: one photo ${money(venue.price_one)}, any three ${money(venue.price_three)}, the whole night ${money(venue.price_all)} (every photo of them tonight, including ones that arrive later).`
      : `Photos are complimentary tonight, paid for by ${venue.name}.`,
    `Photos in this guest's gallery right now: ${photoCount}. New photos appear on their page automatically within seconds of upload.`,
    `Previews carry a watermark. Purchased photos download clean at full quality.`,
    venue.free_story ? 'Each guest can claim one free Story-size photo with a small mark in the corner.' : '',
    'Galleries stay up for 7 days, then photos are deleted. Guests can delete their photos and data any time from the Data link.',
    'If someone pre-pays and no photos arrive within 90 minutes they are refunded automatically.',
    'Payment is by Apple Pay, Google Pay or card through Stripe.',
    ent.paidAny ? 'This guest has already bought something.' : 'This guest has not bought anything yet.',
  ]
    .filter(Boolean)
    .join('\n');
  const system =
    `You are the MUSE concierge, an AI assistant inside a nightlife photo gallery. You are not the photographer and must never claim to be a person.\n` +
    `Answer the guest's latest message in one or two short, warm, plain sentences. Use only the facts below. Do not pressure anyone to buy and never invent discounts, deadlines or policies.\n` +
    `If the guest wants something only the photographer can do (another shot, removing or retouching a photo, a refund, a custom deal, anything you are unsure of), say you have passed it to ${photographer.display_name}, who will reply here.\n` +
    `If the message needs no answer (thanks, emoji), reply with exactly: SKIP\n\nFacts:\n${facts}`;
  const messages = [];
  for (const m of history.slice(-8)) {
    const role = m.sender === 'guest' ? 'user' : 'assistant';
    const text = m.sender === 'photographer' ? `[${photographer.display_name}] ${m.body}` : m.body;
    if (messages.length && messages[messages.length - 1].role === role) messages[messages.length - 1].content += '\n' + text;
    else messages.push({ role, content: text });
  }
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') return null;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 9000);
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.MUSE_AI_MODEL || 'claude-haiku-4-5', max_tokens: 160, system, messages }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const out = await res.json();
    const text = (out?.content || []).map((c) => c.text || '').join('').trim();
    if (!text || text === 'SKIP') return null;
    return text.slice(0, 600);
  } catch {
    return null;
  }
}
