/**
 * One question / photo challenge per day, the same for everyone. The day is
 * the IST calendar day so the whole campus rolls over together at midnight.
 * Answers are ordinary posts tagged with the day's hashtag, so no backend
 * schema is needed.
 */
const PROMPTS = [
  "Show the view from where you are right now",
  "What's on your desk today?",
  "Your comfort food this week",
  "A song that's been on repeat — screenshot or photo",
  "The best thing you saw on campus today",
  "Your study spot, no filters",
  "Something that made you smile today",
  "Your current phone wallpaper",
  "What you're reading or watching",
  "A sky photo, any time of day",
  "Your chai / coffee order, in its natural habitat",
  "Shoes you wore today",
  "Something small you're proud of",
  "The last photo in your camera roll (that you'd share)",
  "Your favourite corner of your room",
  "A tiny detail most people walk past",
  "What does your weekend look like?",
  "Your go-to snack during exams",
  "A place you want to go back to",
  "Your plant, pet, or desk buddy",
  "Something blue",
];

export function istDayKey(d = new Date()) {
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10).replace(/-/g, "");
}

export function todaysPrompt(d = new Date()) {
  const key = istDayKey(d);
  const n = Number(key);
  // stable day index → prompt
  const day = Math.floor(Date.UTC(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6, 8)) / 86400000);
  return {
    key,
    text: PROMPTS[((day % PROMPTS.length) + PROMPTS.length) % PROMPTS.length],
    tag: `zprompt${key}`,
    seed: n,
  };
}

/** Milliseconds until the next IST midnight. */
export function msUntilNextPrompt(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const next = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1);
  return next - ist.getTime();
}
