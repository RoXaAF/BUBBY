import {isTutorHint, readProblem, tutorReply} from './family-tutor.mjs';

const ones = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const numbers = new RegExp('\\b(' + tens.join('|') + ')(?:[- ](' + ones.slice(1,10).join('|') + '))?\\b|\\b(' + ones.join('|') + ')\\b','g');
const generic = 'Can you say the two numbers and the operation you want to practice?';
const greeting = 'Hi, friend! What would you like to practice today?';
const probe = 'Hello! I am ready to help.';
const confirm = 'Would you like me to remember this for next time? Your parent can see it.';
const visual = 'Can you draw the amounts in groups to see what changes?';
const choices = [
  [/^i (?:like|love|am interested in) (space|animals|plants|music)$/, 'interest'],
  [/^i prefer (visual|spoken) hints?$/, 'hintPreference'],
  [/^i like (visual|spoken) hints?$/, 'hintPreference']
];

export function reasonVoice(transcript, band, memory) {
  const text = typeof transcript === 'string' && transcript.length <= 500
    ? transcript.toLowerCase().trim().replace(/[?.!]$/,'') : '';
  const math = text.replace(/^(?:what is|what's|calculate|how much is)\s+/,'')
    .replace(numbers, (_, ten, unit, single) => single === undefined
      ? String((tens.indexOf(ten) + 2) * 10 + (unit ? ones.indexOf(unit) : 0))
      : String(ones.indexOf(single)))
    .replace(/\b(?:plus|added to)\b/g,'+').replace(/\bminus\b/g,'-')
    .replace(/\b(?:times|multiplied by)\b/g,'*').replace(/\bdivided by\b/g,'/')
    .replace(/\b(?:equals?|is)\b/g,'=').trim();
  const problem = readProblem(math);
  if (problem) {
    const reply = tutorReply(problem, band);
    const personalized = memory.hintPreference === 'visual'
      && ['addition','subtraction','multiplication'].includes(problem.skill);
    return {
      message:personalized ? visual : reply.message,
      localOnly:personalized,
      topic:problem.skill
    };
  }
  for (const [pattern, field] of choices) {
    const match = text.match(pattern);
    if (match) return {message:confirm, localOnly:true, proposal:{field,value:match[1]}};
  }
  return {message:/^(hi|hello|hey)$/.test(text) ? greeting : generic};
}

// An exact allowlist of authored replies rules out arbitrary names, contact details,
// homework excerpts, and future dynamic tutor or memory text at the egress boundary.
export function isShareableReply(text) {
  return text === generic || text === greeting || isTutorHint(text);
}

export const fishReference = 'a23454fce8074ecdac3ff7b0e5471599';

export function createFishVoice({
  enabled = process.env.BUBBY_FISH_VOICE_DEMO === '1',
  key = process.env.FISH_API_KEY || process.env.FISH_AUDIO_API_KEY,
  model = process.env.BUBBY_FISH_TTS_MODEL || 's2.1-pro-free',
  fetchAudio = fetch
} = {}) {
  const configured = Boolean(enabled && key);
  let usable = false;
  let retryAt = 0;
  async function request(text, signal) {
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(4000)]);
    try {
      const response = await fetchAudio('https://api.fish.audio/v1/tts', {
        method:'POST', redirect:'error', signal:timeout,
        headers:{Authorization:'Bearer ' + key,'Content-Type':'application/json', model},
        body:JSON.stringify({text, reference_id:fishReference, format:'wav', sample_rate:24000})
      });
      if (!response.ok || !/^audio\//i.test(response.headers.get('content-type') ?? '')) {
        await response.body?.cancel();
        return;
      }
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 1024 * 1024) return;
          chunks.push(value);
        }
      } finally { await reader.cancel(); }
      const wave = Buffer.concat(chunks, size);
      if (wave.length > 44 && wave.toString('ascii',0,4) === 'RIFF' && wave.toString('ascii',8,12) === 'WAVE') return wave;
    } catch {
      // Keep provider errors and request text out of logs.
    }
  }
  return {
    configured,
    async synthesize(text, signal) {
      if (!configured || signal.aborted || !isShareableReply(text) || Date.now() < retryAt) return;
      if (!usable) {
        usable = Boolean(await request(probe, signal));
        if (!usable) {
          if (!signal.aborted) retryAt = Date.now() + 60_000;
          return;
        }
      }
      if (signal.aborted) return;
      const wave = await request(text, signal);
      if (!wave && !signal.aborted) {
        usable = false;
        retryAt = Date.now() + 60_000;
      }
      return wave;
    }
  };
}
