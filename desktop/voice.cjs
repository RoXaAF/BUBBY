const {spawn} = require('node:child_process');
const {dialog} = require('electron');
const path = require('node:path');

const numberWords = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const numberPattern = new RegExp('\\b(' + tens.join('|') + ')(?:[- ](' + numberWords.slice(1,10).join('|') + '))?\\b|\\b(' + numberWords.join('|') + ')\\b','gi');

async function answerVoice(text, band) {
  const normalized = text.toLowerCase().replace(/\b(what is|what's|calculate|how much is)\s+/g,'')
    .replace(numberPattern, (_, ten, unit, single) => single === undefined
      ? String((tens.indexOf(ten) + 2) * 10 + (unit ? numberWords.indexOf(unit) : 0))
      : String(numberWords.indexOf(single)))
    .replace(/\b(plus|added to)\b/g,'+').replace(/\bminus\b/g,'-')
    .replace(/\b(times|multiplied by)\b/g,'*').replace(/\bdivided by\b/g,'/')
    .replace(/\b(equals?|is)\b/g,'=').trim().replace(/[?.!]$/,'');
  const {readProblem,tutorReply} = await import('../backend/family-tutor.mjs');
  const problem = readProblem(normalized);
  if (problem) return tutorReply(problem,band).message;
  if (/\b(homework|math|answer|calculate|plus|minus|times|divided)\b|\d/.test(text.toLowerCase())) {
    return 'Can you say the two numbers and the operation you want to practice?';
  }
  if (/\b(garden|plant|flowers?)\b/i.test(text)) return 'What would you like to grow in your garden?';
  if (/\b(sad|worried|scared|lonely)\b/i.test(text)) return 'I’m glad you told me. Is there a grown-up you trust who you can talk to?';
  if (/\b(hi|hello|hey)\b/i.test(text)) return 'Hi, friend! What was one fun thing you did today?';
  return 'We can talk about your day, the garden, or try a math hint. What would you like to try?';
}

function windowsSpeech(mode, text, signal) {
  return new Promise((resolve,reject) => {
    if (signal.aborted) { resolve(''); return; }
    const flag = mode === 'reply' ? '-Speak' : mode === 'fixture' ? '-SelfTest' : undefined;
    const child = spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',
      path.join(__dirname,'voice.ps1'), ...(flag ? [flag] : [])], {windowsHide:true,stdio:['pipe','pipe','ignore']});
    let output = '';
    const terminate = () => child.kill();
    const timer = setTimeout(terminate, mode === 'reply' ? 20000 : 16000);
    signal.addEventListener('abort',terminate,{once:true});
    child.stdout.setEncoding('utf8').on('data',chunk => { if (output.length < 1600) output += chunk; });
    child.stdin.on('error', () => {});
    child.stdin.end(text ? text + '\n' : undefined,'utf8');
    child.on('error',reject);
    child.on('close',code => {
      clearTimeout(timer);
      signal.removeEventListener('abort',terminate);
      if (code === 0 || signal.aborted) resolve(output);
      else reject(new Error('Windows speech unavailable'));
    });
  });
}

function createVoice({notify, band, verify, verifyDeny = false}) {
  let active, allowed = false;
  function stop() {
    if (!active) return;
    active.abort();
    active = undefined;
    notify('idle');
  }
  async function toggle(parent) {
    if (active) { stop(); return; }
    const session = new AbortController();
    active = session;
    try {
      if (!allowed) {
        notify('permission');
        const {response} = verify ? {response:verifyDeny ? 1 : 0} : await dialog.showMessageBox(parent,{
          type:'question', title:'BUBBY microphone', message:'Let BUBBY listen for this conversation?',
          detail:'Windows processes speech on this PC. BUBBY does not save audio or transcripts.',
          buttons:['Allow microphone','Cancel'], defaultId:1, cancelId:1
        });
        if (session.signal.aborted) return;
        if (response !== 0) { notify('denied'); return; }
        allowed = true;
      }
      notify('listening');
      const result = JSON.parse(await windowsSpeech(verify ? 'fixture' : 'listen','',session.signal) || '{}');
      if (session.signal.aborted) return;
      if (!result.text) { notify(result.status === 'no-speech' ? 'no-speech' : 'unavailable'); return; }
      const reply = await answerVoice(result.text,band());
      if (session.signal.aborted) return;
      notify('speaking');
      await windowsSpeech('reply',reply,session.signal);
      if (!session.signal.aborted) notify('idle');
    } catch {
      if (!session.signal.aborted) notify('unavailable');
    } finally {
      if (active === session) active = undefined;
    }
  }
  return {toggle,stop};
}

module.exports = {answerVoice,createVoice};
