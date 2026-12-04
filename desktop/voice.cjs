const {spawn} = require('node:child_process');
const {dialog} = require('electron');
const path = require('node:path');

function windowsSpeech(mode, input, signal) {
  return new Promise((resolve,reject) => {
    if (signal.aborted) { resolve(''); return; }
    const flag = {reply:'-Speak', fish:'-PlayWave', fixture:'-SelfTest'}[mode];
    const env = {...process.env};
    delete env.FISH_API_KEY;
    delete env.FISH_AUDIO_API_KEY;
    const child = spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',
      path.join(__dirname,'voice.ps1'), ...(flag ? [flag] : [])], {
      windowsHide:true,env,stdio:['pipe','pipe','ignore']
    });
    let output = '';
    const terminate = () => child.kill();
    signal.addEventListener('abort',terminate,{once:true});
    child.stdout.setEncoding('utf8').on('data',chunk => {
      if (output.length + chunk.length <= 2048) output += chunk;
      else terminate();
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input,'utf8');
    child.on('error',reject);
    child.on('close',code => {
      signal.removeEventListener('abort',terminate);
      if (signal.aborted) resolve('');
      else if (code === 0) resolve(output);
      else reject(new Error('Windows speech unavailable'));
      output = '';
    });
  });
}

function createVoice({notify, prepare, fish, verify, verifyDeny, verifyTimeout}) {
  let active, allowed = false;
  function stop(state = 'idle') {
    if (!active || active.signal.aborted) return;
    active.finalState = state;
    active.abort();
  }
  async function toggle(parent) {
    if (active) {
      if (!active.signal.aborted) stop();
      return;
    }
    const session = new AbortController();
    const {signal} = session;
    active = session;
    const timeout = setTimeout(() => stop('timeout'), verify && verifyTimeout ? 250 : 30_000);
    try {
      if (!allowed) {
        notify('permission');
        const detail = 'Windows recognizes speech on this PC. BUBBY clears the audio and transcript when the session ends.'
          + (fish.configured ? ' Fictional demo voice: Fish Audio receives only approved, prewritten reply text and may retain it.' : '');
        const {response} = verify ? {response:verifyDeny ? 1 : 0} : await dialog.showMessageBox(parent,{
          signal,type:'question', title:'BUBBY microphone', message:'Let BUBBY listen for this conversation?',
          detail,buttons:['Allow microphone','Cancel'], defaultId:1, cancelId:1
        });
        if (signal.aborted) return;
        if (response !== 0) { notify('denied'); return; }
        allowed = true;
      }
      notify('listening');
      let result = JSON.parse(await windowsSpeech(verify ? 'fixture' : 'listen',undefined,signal) || '{}');
      if (signal.aborted) return;
      if (!result.text) { notify(result.status === 'no-speech' ? 'no-speech' : 'unavailable'); return; }
      // The recognition process has exited and released the microphone.
      notify('thinking');
      const turn = prepare(result.text);
      result = undefined;
      const wave = turn.localOnly ? undefined : await fish.synthesize(turn.message,signal);
      if (signal.aborted) { wave?.fill(0); return; }
      notify('speaking');
      let played = false;
      if (wave) {
        try {
          await windowsSpeech('fish',wave,signal);
          played = !signal.aborted;
        } catch {
          // WAV playback failures use the local system voice.
        } finally { wave.fill(0); }
      }
      if (!played && !signal.aborted) await windowsSpeech('reply',turn.message + '\n',signal);
      if (signal.aborted) return;
      let confirmed = false;
      if (turn.proposal && !verify) {
        notify('permission');
        const value = turn.proposal.value;
        const detail = turn.proposal.field === 'interest' ? 'Interest: ' + value : 'Preferred hints: ' + value;
        const decision = await dialog.showMessageBox(parent,{
          signal,type:'question',title:'BUBBY learning memory',
          message:'Remember this for next time?',detail:detail + '. Your parent can edit or delete it.',
          buttons:['Remember','Skip'], defaultId:1, cancelId:1
        });
        confirmed = decision.response === 0;
      }
      if (!signal.aborted) {
        turn.complete(confirmed);
        notify('idle');
      }
    } catch {
      if (!signal.aborted) notify('unavailable');
    } finally {
      clearTimeout(timeout);
      if (active === session) active = undefined;
      if (signal.aborted) notify(session.finalState);
    }
  }
  return {toggle,stop};
}

module.exports = {createVoice};
