import {RoverScene} from './scene.js';
// Wake the live server in the background so “Go live” is ready sooner.
fetch('https://rover-lab-deamoncash.onrender.com/api/health',{mode:'no-cors',cache:'no-store'}).catch(()=>{});
const $=id=>document.getElementById(id);
const fmt=(v,d=1)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
let scene,sessionId=null,playing=false,busy=false,generation=0,currentState=null,status=null,topView=false,replay=null,replayIndex=0;
const keys=new Set();
const sessionKey='rover-lab-session';
function storedSession(){try{return sessionStorage.getItem(sessionKey);}catch{return null;}}
function saveSession(id){try{if(id)sessionStorage.setItem(sessionKey,id);else sessionStorage.removeItem(sessionKey);}catch{}}
window.addEventListener('pagehide',event=>{if(!event.persisted && sessionId)fetch(`/api/sessions/${sessionId}`,{method:'DELETE',keepalive:true}).catch(()=>{});});
const missionNames={crater:'SECTOR A · THE CRATER',mountain:'SECTOR B · THE SUMMIT',water:'SECTOR C · THE BEACON'};
const missionHelp={crater:'Reach the target without falling into the crater.',mountain:'Experimental: the AI does not reach the summit yet. Manual control is available.',water:'Reach a known target and measure a fictional signal.'};
const policyNames={rules:'Rules',ppo:'AI · PPO',direct:'No avoidance'};
let errorTimeout;
let replayClock=0,replayAccumulator=0;
function error(message){$('error').textContent=message;$('error').hidden=false;clearTimeout(errorTimeout);errorTimeout=setTimeout(()=>$('error').hidden=true,8000);}
const STATIC_MAP={'/api/status':'data/status.json','/api/evaluation':'data/evaluation.json'};
async function api(path,method='GET',body){if(STATIC_MAP[path])path=STATIC_MAP[path];else if(path.startsWith('/api/replay/'))path=`data/${path.slice(12)}.json`;else if(path.startsWith('/api/'))throw new Error('Live control runs on the live simulation server.');const response=await fetch(path,{method,headers:body!==undefined?{'Content-Type':'application/json'}:{},body:body===undefined?undefined:JSON.stringify(body)});if(!response.ok){const info=await response.json().catch(()=>({detail:response.statusText}));throw new Error(typeof info.detail==='string'?info.detail:'Invalid parameters. Check the terrain number.');}return response.json();}
function setPlaying(value){playing=value;replayClock=performance.now();$('play').textContent=playing?'Ⅱ Pause':currentState?.done?'↺ Replay mission':'▶ Start mission';}
function setBusy(value){for(const id of ['play','reset','mission'])$(id).disabled=value;}

async function reset(){return loadReplay();}
async function liveReset(){
  const token=++generation;setPlaying(false);setBusy(true);replay=null;keys.clear();$('outcome').hidden=true;
  const old=sessionId||storedSession();sessionId=null;
  try{
    if(old){await api(`/api/sessions/${old}`,'DELETE');saveSession(null);}
    const seed=Number($('seed').value);
    if(!Number.isInteger(seed)||seed<0||seed>2147483647)throw new Error('The terrain seed must be an integer between 0 and 2,147,483,647.');
    const result=await api('/api/sessions','POST',{mission:$('mission').value,seed,policy:$('policy').value});
    if(token!==generation){await api(`/api/sessions/${result.id}`,'DELETE');return;}
    sessionId=result.id;saveSession(sessionId);scene.setScene(result.scene);applyState(result.state);
    $('scene-title').textContent=missionNames[result.scene.mission];
    $('mission-help').textContent=missionHelp[result.scene.mission];
    $('manual-help').hidden=$('policy').value!=='manual';
    $('water-reading').hidden=result.scene.mission!=='water';
    $('download-trace').href=`/api/sessions/${sessionId}/trace`;
    $('download-trace').textContent='Export measurements as JSON ↗';
  }catch(e){error(e.message);}finally{if(token===generation){setBusy(false);$('play').disabled=!sessionId;}}
}

for(let i=0;i<7;i++){const div=document.createElement('div');const bar=document.createElement('i');bar.style.height='0';div.appendChild(bar);$('sensor-bars').appendChild(div);}

function applyState(state){
  currentState=state;scene.update(state);
  $('sim-clock').textContent=`T + ${fmt(state.seconds)} s`;
  $('coordinates').textContent=`X ${fmt(state.position[0],2)} · Y ${fmt(state.position[1],2)}`;
  $('distance').innerHTML=`${fmt(state.goal_distance)} <small>m</small>`;
  $('velocity').innerHTML=`${fmt(state.observation[10]*2,2)} <small>m/s</small>`;
  $('travelled').innerHTML=`${fmt(state.distance)} <small>m</small>`;
  $('reward').textContent=fmt(state.reward);
  state.rays.forEach((r,i)=>{const bar=$('sensor-bars').children[i].firstChild;bar.style.height=`${Math.max(3,r.distance/4*100)}%`;bar.style.background=r.distance>1.2?'var(--orange)':'var(--cyan)';bar.parentNode.title=`Ray ${i+1} : ${fmt(r.distance,2)} m`;});
  const danger=state.rays.slice(2,5).some(r=>r.distance>1.2);
  $('sensor-explanation').textContent=danger?'Increased ground distance ahead: a drop may be present.':'Ground detected a short distance ahead.';
  $('water-reading').querySelector('strong').textContent=`${fmt(state.water*100,0)} %`;
  if(state.done){
    setPlaying(false);$('outcome').hidden=false;
    const labels={success:['✓','Goal reached.','The rover reached the target.'],fall:['↘','Fall detected.','This trial ended. The measurements are preserved.'],boundary:['↗','Outside the terrain.','The rover left the allowed area.'],timeout:['◷','Time limit reached.','The target was not reached within 40 seconds.']};
    const l=labels[state.outcome]||['—','Trial ended.',''];
    $('outcome-icon').textContent=l[0];$('outcome-title').textContent=l[1];$('outcome-text').textContent=l[2];
  }
}

function manualAction(){return [(keys.has('ArrowUp')||keys.has('w')||keys.has('z')?1:0)-(keys.has('ArrowDown')||keys.has('s')?1:0),(keys.has('ArrowLeft')||keys.has('a')||keys.has('q')?1:0)-(keys.has('ArrowRight')||keys.has('d')?1:0)];}
async function tick(){
  const start=performance.now();
  if(playing&&!busy){
    busy=true;const token=generation;
    try{
      if(replay){const now=performance.now();replayAccumulator+=(now-replayClock)*Number($('speed').value);replayClock=now;const advance=Math.floor(replayAccumulator/100);replayAccumulator-=advance*100;if(advance){replayIndex=Math.min(replayIndex+advance,replay.frames.length-1);applyState(replay.frames[replayIndex]);}}
      else if(sessionId){const state=await api(`/api/sessions/${sessionId}/step`,'POST',{action:manualAction(),count:Number($('speed').value)});if(token===generation)applyState(state);}
    }catch(e){if(token===generation){setPlaying(false);error(e.message);}}finally{busy=false;}
  }
  setTimeout(tick,Math.max(5,100-(performance.now()-start)));
}

$('play').onclick=async()=>{if(currentState?.done){if(replay){replayIndex=0;$('outcome').hidden=true;scene.setScene(replay.scene);applyState(replay.frames[0]);}else await reset();}if(sessionId||replay)setPlaying(!playing);};
$('reset').onclick=reset;$('outcome-reset').onclick=reset;
for(const id of ['mission','policy','seed'])$(id).addEventListener('change',reset);
$('random-seed').onclick=()=>{$('seed').value=100000+Math.floor(Math.random()*100000);reset();};
$('camera').onclick=()=>{topView=!topView;scene.toggleTop(topView);$('camera').textContent=topView?'Perspective view':'Top view';};
$('toggle-rays').onclick=()=>{scene.rays.visible=!scene.rays.visible;$('toggle-rays').textContent=scene.rays.visible?'Sensors visible':'Sensors hidden';$('toggle-rays').setAttribute('aria-pressed',String(scene.rays.visible));};
document.querySelectorAll('.tab').forEach(tab=>tab.onclick=()=>{document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b===tab));document.querySelectorAll('.tab-content').forEach(section=>section.hidden=section.id!==tab.dataset.tab);if(tab.dataset.tab!=='explore')setPlaying(false);else scene.resize();});
window.addEventListener('keydown',event=>{if(['INPUT','SELECT','TEXTAREA','BUTTON','A'].includes(event.target.tagName))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(event.key))event.preventDefault();if(event.key===' '){if(!$('play').disabled)$('play').click();return;}keys.add(event.key.toLowerCase().startsWith('arrow')?event.key:event.key.toLowerCase());});
window.addEventListener('keyup',event=>keys.delete(event.key.toLowerCase().startsWith('arrow')?event.key:event.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();setPlaying(false);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();setPlaying(false);}});
const driveKeys={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
document.querySelectorAll('[data-drive]').forEach(button=>{button.onpointerdown=event=>{button.setPointerCapture(event.pointerId);keys.add(driveKeys[button.dataset.drive]);if(!playing&&!currentState?.done)setPlaying(true);};for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>keys.delete(driveKeys[button.dataset.drive]));});

function chart(id,history,large=false){
  const svg=$(id),w=large?640:260,h=large?230:80,pad=large?40:5,last=Math.max(...history.map(p=>p.steps),1);
  const x=v=>pad+v/last*(w-2*pad),y=v=>h-pad-v*(h-2*pad);
  let html='';
  for(const v of [0,.5,1]){html+=`<line x1="${pad}" y1="${y(v)}" x2="${w-pad}" y2="${y(v)}" stroke="#384232" stroke-width="1"/>`;if(large)html+=`<text x="0" y="${y(v)+4}" fill="#9da994" font-size="11">${v*100}%</text>`;}
  if(history.length){const points=history.map(p=>`${x(p.steps)},${y(p.success_rate)}`).join(' ');html+=`<polyline points="${points}" stroke="#ffac62" stroke-width="2" fill="none"/>`;if(large)for(const p of history)html+=`<circle cx="${x(p.steps)}" cy="${y(p.success_rate)}" r="3" fill="#ffac62"><title>${p.steps} steps: ${fmt(p.success_rate*100,0)} %</title></circle>`;}
  if(large)html+=`<text x="${pad}" y="${h-8}" fill="#9da994" font-size="10">0</text><text x="${w-pad}" y="${h-8}" text-anchor="end" fill="#9da994" font-size="10">${last.toLocaleString('en-US')} steps</text>`;
  svg.innerHTML=html;
}

async function loadStatus(){
  status=await api('/api/status');
  
  const training=status.training,history=training.history||[];
  $('training-steps').textContent=(training.steps||0).toLocaleString('en-US');
  const peak=history.length?Math.max(...history.map(p=>p.success_rate)):0;
  $('validation-rate').textContent=history.length?`${fmt(peak*100,0)} %`:'—';
  $('training-caption').textContent=training.status==='complete'?'PPO · training complete · best validation model':training.status==='training'?'PPO training is in progress.':'Training has not started.';
  chart('mini-chart',history);chart('large-chart',history,true);
  if(status.evaluation_ready)await loadEvaluation();
}
async function loadEvaluation(){
  const data=await api('/api/evaluation');
  $('evaluation-note').textContent='30 held-out terrains per condition. The model was frozen before testing. Intervals reflect this small sample, not real-robot reliability.';
  $('results-body').replaceChildren();
  for(const result of data.results){
    const s=result.summary,tr=document.createElement('tr');
    const name={crater:'Crater',mountain:'Summit',water:'“Water” beacon'}[result.mission]+(result.noise_m?' · 8 cm noise':'');
    const cells=[name,policyNames[result.policy],`${s.successes} / ${s.episodes}`,`${fmt(s.success_ci95[0]*100,0)}–${fmt(s.success_ci95[1]*100,0)} %`,String(s.falls),`${fmt(s.mean_seconds)} s`];
    cells.forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i===2)td.className='rate';tr.appendChild(td);});$('results-body').appendChild(tr);
  }
}

async function loadReplay(){
  const token=++generation;setPlaying(false);setBusy(true);
  try{
    const result=await api(`/api/replay/demo_${$('mission').value}`);
    if(sessionId)await api(`/api/sessions/${sessionId}`,'DELETE');
    if(token!==generation)return;
    sessionId=null;saveSession(null);replay=result;replayIndex=0;replayAccumulator=0;scene.setScene(result.scene);$('outcome').hidden=true;applyState(result.frames[0]);
    $('scene-title').textContent=`RECORDED REPLAY · ${missionNames[result.mission]}`;$('mission-help').textContent=missionHelp[result.mission];$('water-reading').hidden=result.mission!=='water';
    $('download-trace').href=`data/demo_${result.mission}.json`;$('download-trace').setAttribute('download',`rover-lab-${result.mission}.json`);$('download-trace').textContent='Export this replay as JSON ↗';
    $('policy').value='best';$('seed').value=result.seed;$('manual-help').hidden=true;setPlaying(true);
  }catch(e){error('Replay not yet available. Live simulation remains available.');}finally{setBusy(false);}
}


try{scene=new RoverScene($('viewport'));await loadStatus();if(status.available_models.includes('best'))$('policy').value='best';await reset();tick();setInterval(()=>{if(status?.training?.status!=='complete')loadStatus().catch(e=>error(e.message));},10000);}catch(e){error(`Initialization failed : ${e.message}`);$('webgl-error').hidden=false;}

// A small, accessible walkthrough of the actual experiment.
const journeySteps = [
  {title:'Create the terrain.', description:'A ground surface, a crater and a goal: the world where the rover will learn.'},
  {title:'Build the rover.', description:'Four motorized wheels and seven range sensors let the simulated rover move and observe.'},
  {title:'Run the trials.', description:'The rover takes actions. Progress earns a reward; falling brings a penalty.'},
  {title:'Train the AI.', description:'PPO adjusts a neural network using many simulated trials. The loaded model is not retrained when you play.'},
  {title:'Compare the results.', description:'On 30 held-out test terrains, PPO reached the crater goal 30 times. It reached the summit 0 times.'}
];
let journeyIndex = 0;
function showJourneyStep(index) {
  journeyIndex=Math.max(0,Math.min(journeySteps.length-1,index));
  $('journey-count').textContent=`STEP ${String(journeyIndex+1).padStart(2,'0')} / 05`;
  $('journey-title').textContent=journeySteps[journeyIndex].title;
  $('journey-description').textContent=journeySteps[journeyIndex].description;
  $('journey-prev').hidden=journeyIndex===0;
  $('journey-next').innerHTML=journeyIndex===journeySteps.length-1?'Start again <span aria-hidden="true">↺</span>':'Next step <span aria-hidden="true">→</span>';
  document.querySelectorAll('[data-step]').forEach((button,i)=>{if(i===journeyIndex)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
}
document.querySelectorAll('[data-step]').forEach(button=>button.addEventListener('click',()=>showJourneyStep(Number(button.dataset.step))));
$('journey-prev').addEventListener('click',()=>showJourneyStep(journeyIndex-1));
$('journey-next').addEventListener('click',()=>showJourneyStep(journeyIndex===journeySteps.length-1?0:journeyIndex+1));
