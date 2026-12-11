const STUDIO_STORAGE = 'narrativeLab_endingStudio_v1';
let studioState = { route: [], source: '', input: '', rules: '', defaultEnding: '', results: [], drafts: {} };
let aiReady = false;
let generating = false;
let activeEndingId = null;
try {
  const saved = JSON.parse(localStorage.getItem(STUDIO_STORAGE));
  if (saved && Array.isArray(saved.route) && Array.isArray(saved.results)) studioState = { ...studioState, ...saved };
} catch (error) { /* A fresh workspace can still be used. */ }
function saveStudio() {
  try { localStorage.setItem(STUDIO_STORAGE, JSON.stringify(studioState)); return true; }
  catch (error) { $('#apiStatus').textContent = 'Browser storage is full. Export your tests to keep a copy.'; return false; }
}
function routeSnapshot(route) {
  return route.filter(Boolean).map(node => ({ id: node.id, type: node.type, title: node.title || '', text: node.text || '' }));
}
function currentRoute() {
  const route = [...playHistory, playCurrent].filter(Boolean);
  // A prewritten ending is an alternative outcome, not a fact to force into a custom ending.
  return routeSnapshot(route.filter(node => node.type !== 'ending'));
}
function studioRouteKey(route,ending){return JSON.stringify({route:routeSnapshot(route),ending:ending||''})}
function stashStudioDraft(){
 studioState.drafts ||= {};
 if(studioState.route.length)studioState.drafts[studioRouteKey(studioState.route,studioState.defaultEnding)]={input:studioState.input,rules:studioState.rules,activeEndingId};
}
function sampleRouteExample(route,ending){
 const canonical=sample(),stay=route.some(n=>n.id==='example-8'),ids=stay?[1,2,3,4,5,8]:[1,2,3,4,5,6];
 const expected=ids.map(i=>canonical.find(n=>n.id===`example-${i}`)),original=canonical.find(n=>n.id===(stay?'example-9':'example-7'));
 if(studioRouteKey(route,ending)!==studioRouteKey(expected,original.text))return null;
 return stay?{
 title:'A friend at the station', summary:'The owner returns, and you share coffee while waiting for the next train.',
 input:'I want to find the owner at the station, return the notebook myself, and make a new friend.',
 text:'You stay beside the bench, the notebook open on your lap. A person hurries back along the platform, searching beneath the seats. When they describe the unfinished station sketch, you hand it over. They smile and show you the missing lines of the roof. Your train is gone, but there is time for coffee while you wait for the next one.'
 }:{
 title:'A later meeting', summary:'You catch the train, then meet the notebook’s owner on a later visit.',
 input:'I want to stay at the station, return the notebook myself, and become friends with its owner.',
 text:'You leave the notebook with the attendant and catch the last train. On your next visit, she gives you a thank-you note from its owner, with an invitation to coffee. You meet the following weekend. They show you the unfinished station sketch, and you exchange numbers. You did not stay that night, but your paths still found a way to cross.'
 };
}
function ensureRouteExample(){
 const demo=sampleRouteExample(studioState.route,studioState.defaultEnding);if(!demo)return null;
 const key=studioRouteKey(studioState.route,studioState.defaultEnding);
 let result=studioState.results.find(r=>r.example&&r.input===demo.input&&r.text===demo.text&&studioRouteKey(r.route||[],r.defaultEnding)===key);
 if(!result){result={id:uid('test'),...demo,route:structuredClone(studioState.route),defaultEnding:studioState.defaultEnding,rules:'',notes:'',example:true,createdAt:new Date().toISOString()};studioState.results.push(result)}return result;
}
function usePlaytestRoute() {
 const route=currentRoute();
 if(!route.length){toast('Play through a story first, or try the example.');return}
 if(playCurrent?.type!=='ending'){toast('Finish this route in Playtest to bring its default ending here.');return}
 const ending=playCurrent.text||'',key=studioRouteKey(route,ending),previousKey=studioRouteKey(studioState.route,studioState.defaultEnding),legacy=studioState.routeContextVersion!==2;
 if(!legacy)stashStudioDraft();else studioState.drafts={};studioState.route=route;studioState.defaultEnding=ending;studioState.source='From your current playtest';
 if(key!==previousKey||legacy){const draft=legacy?null:studioState.drafts[key];studioState.input=draft?.input||'';studioState.rules=draft?.rules||'';activeEndingId=draft?.activeEndingId||null;
  if(!draft&&!aiReady){const result=ensureRouteExample();if(result){studioState.input=result.input;activeEndingId=result.id}}
 }
 studioState.routeContextVersion=2;
 // Discard a previously displayed result if it belongs to another route.
 if(!selectedEnding())activeEndingId=null;
 saveStudio();renderStudio();switchView('studio');
}

function renderStudio() {
  $('#finalInput').value = studioState.input;
  $('#defaultEnding').value = studioState.defaultEnding;
  $('#routeSource').textContent = studioState.source || 'Bring a route from Playtest, or try the example.';
  const routeHolder = $('#routeCards');
  routeHolder.replaceChildren();
  if (!studioState.route.length) routeHolder.innerHTML = '<div class="route-empty">Play a story in Narrative Lab, then choose “Test this route in Ending Studio”.</div>';
  studioState.route.forEach(node => {
    const card = document.createElement('article');
    card.className = 'route-card ' + (node.type === 'choice' ? 'choice' : 'scene');
    const kind = document.createElement('small'); kind.textContent = node.type === 'choice' ? 'Choice' : 'Scene';
    const title = document.createElement('h3'); title.textContent = node.title;
    const text = document.createElement('p'); text.textContent = node.text;
    card.append(kind, title, text); routeHolder.append(card);
  });
  renderResults();
}
function endingMetadata(result) {
  const clean = String(result.text || '').replace(/\s+/g, ' ').trim();
  const sentence = clean.match(/^[\s\S]*?[.!?。！？](?:[”’"']|$|\s)/)?.[0]?.trim() || clean;
  const words = sentence.split(/\s+/);
  const title = /[\u3400-\u9fff]/.test(sentence) ? sentence.slice(0, 18) : words.slice(0, 12).join(' ') + (words.length > 12 ? '…' : '');
  return { title: title.replace(/[.,!?。！？;:]+$/, '') || 'Untitled ending', summary: sentence.length > 220 ? sentence.slice(0, 217) + '…' : sentence };
}
function endingTitle(result) { return result.title || endingMetadata(result).title; }
function generationStatus(message, state = 'complete') {
  const status = $('#generationStatus'); status.hidden = !message;
  status.textContent = message; status.dataset.state = state;
  $('#revisedText').setAttribute('aria-busy', String(state === 'loading'));
}
function selectedEnding() {
  return studioState.results.find(result => result.id === activeEndingId && studioRouteKey(result.route||[],result.defaultEnding)===studioRouteKey(studioState.route,studioState.defaultEnding));
}
function renderActiveEnding() {
  const result = selectedEnding();
  const text = $('#revisedText');
  text.replaceChildren();
  $('#saveEnding').disabled = !result;
  $('#removeEnding').hidden = !result;
  $('#revisedDetails').hidden = !result;
  $('#revisedKind').textContent = result?.example ? 'Prewritten example' : '';
  if (!generating) generationStatus(result ? (result.example ? 'Example ready · this is a prewritten demonstration.' : 'Generation complete · this ending may adapt your request to fit the story.') : '');
  if (!result) {
    const placeholder = document.createElement('p');
    placeholder.className = 'revised-placeholder';
    placeholder.textContent = 'Choose a saved ending below, or revise your story to begin.';
    text.append(placeholder);
    return;
  }
  const paragraph = document.createElement('p');
  paragraph.textContent = result.text;
  text.append(paragraph);
  $('#activeRequest').textContent = `Requested change: ${result.input}`;
  $('#activeRoute').textContent = (result.route || []).map(node => `${node.type === 'choice' ? 'Choice' : 'Scene'}: ${node.title}\n${node.text}`).join('\n\n') + (result.defaultEnding ? '\n\nOriginal ending: ' + result.defaultEnding : '') + (result.rules ? '\n\nStory details: ' + result.rules : '');
  $('#activeEndingTitle').value = endingTitle(result);
  $('#activeEndingSummary').value = result.summary || endingMetadata(result).summary;
}
function renderResults() {
  if (!selectedEnding()) activeEndingId = studioState.results.filter(r=>studioRouteKey(r.route||[],r.defaultEnding)===studioRouteKey(studioState.route,studioState.defaultEnding)&&r.input===studioState.input).at(-1)?.id || null;
  $('#resultCount').textContent = studioState.results.length ? `${studioState.results.length} saved · select a card to read` : 'Your saved endings will appear here.';
  const holder = $('#endingResults');
  holder.replaceChildren();
  if (!studioState.results.length) {
    const empty = document.createElement('p'); empty.className = 'results-empty';
    empty.textContent = 'Each revised ending becomes a card here. Try another change to explore a different version.';
    holder.append(empty);
  }
  studioState.results.forEach((result, index) => {
    const card = document.createElement('button');
    card.type = 'button'; card.dataset.endingId = result.id;
    card.className = `ending-result tone-${index % 4}`;
    card.classList.toggle('is-active', result.id === activeEndingId);
    card.setAttribute('aria-pressed', String(result.id === activeEndingId));
    const title = document.createElement('h3'); title.textContent = endingTitle(result, index);
    const excerpt = document.createElement('p'); excerpt.className = 'ending-excerpt'; excerpt.textContent = result.summary || endingMetadata(result).summary;
    const label = document.createElement('span'); label.className = 'view-ending'; label.textContent = result.example ? 'View example ending' : 'View ending';
    card.append(title, excerpt, label);
    card.onclick = () => {
      stashStudioDraft();studioState.route=structuredClone(result.route||[]);studioState.defaultEnding=result.defaultEnding||'';studioState.input=result.input||'';studioState.rules=result.rules||'';studioState.source='From a saved ending';activeEndingId=result.id;saveStudio();renderStudio();
    };

    holder.append(card);
  });
  renderActiveEnding();
}
for (const [selector, field] of [['#activeEndingTitle', 'title'], ['#activeEndingSummary', 'summary']]) {
  $(selector).oninput = event => {
    const result = selectedEnding(); if (!result) return;
    result[field] = event.target.value; saveStudio();
    const card = [...$('#endingResults').children].find(card => card.dataset.endingId === result.id);
    if (card) card.querySelector(field === 'title' ? 'h3' : '.ending-excerpt').textContent = result[field] || endingMetadata(result)[field];
  };
}
$('#saveEnding').onclick = () => {
  if (!selectedEnding()) return;
  if (saveStudio()) toast('Ending saved on this device.');
};
$('#removeEnding').onclick = () => {
  const result = selectedEnding();
  if (!result || !confirm('Remove this ending?')) return;
  studioState.results = studioState.results.filter(item => item.id !== result.id);
  activeEndingId = null;
  saveStudio(); renderResults();
};
$('#defaultEnding').oninput = event => { studioState.defaultEnding = event.target.value; saveStudio(); };
$('#finalInput').oninput = event => { studioState.input = event.target.value; saveStudio(); };
$('#testEnding').onclick = usePlaytestRoute;
$('#usePlayRoute').onclick = usePlaytestRoute;
$('#exampleRoute').onclick = () => {
  stashStudioDraft();activeEndingId=null;
  studioState.route = [
    { id: 'example-1', type: 'scene', title: 'The notebook', text: 'At the station, you find a notebook on an empty bench.' },
    { id: 'example-2', type: 'choice', title: 'Pick it up', text: 'You decide to keep it safe while looking for its owner.' },
    { id: 'example-3', type: 'scene', title: 'The last train', text: 'The last train is boarding. There are only a few people left on the platform.' },
    { id: 'example-4', type: 'choice', title: 'Check the notebook', text: 'You open it to look for a name.' },
    { id: 'example-5', type: 'scene', title: 'No name inside', text: 'There is no name or phone number, only drawings of the city.' }
  ];
  studioState.source = 'Example route · The notebook';
  studioState.route.push({ id: 'example-6', type: 'choice', title: 'Leave it with the attendant', text: 'You hand over the notebook and board the last train.' });
  studioState.defaultEnding = 'You catch the last train home. You never learn whether the notebook is returned to its owner. On later visits, you sometimes glance at the empty bench and wonder.';
  studioState.input = 'I want to stay at the station, return the notebook myself, and become friends with its owner.';
  if (!studioState.results.some(result => result.example && result.input===studioState.input && studioRouteKey(result.route||[],result.defaultEnding)===studioRouteKey(studioState.route,studioState.defaultEnding))) studioState.results.push({
    id: uid('test'), title:'Coffee the following weekend', summary:'A thank-you note leads to a new friendship after you leave the notebook with the attendant.', input: studioState.input, defaultEnding: studioState.defaultEnding,
    route: structuredClone(studioState.route), rules: '', notes: '', example: true,
    text: 'You leave the notebook with the attendant and catch the last train. When you next visit the station, she gives you a thank-you note its owner left behind, with an invitation to coffee. You meet the following weekend. They bring the notebook and show you the unfinished station sketch. “I still need to finish that roof,” they say. You exchange numbers and arrange another visit. This time, you will have company while waiting for your train.',
    createdAt: new Date().toISOString()
  });
  saveStudio(); renderStudio();
};
$('#endingForm').onsubmit = async event => {
  event.preventDefault();
  if (generating) return;
  const errorBox = $('#generationError'); errorBox.hidden = true;
  if (!studioState.route.length || !studioState.input.trim() || !studioState.defaultEnding.trim()) {
    errorBox.textContent = 'Choose a route, add its default ending, and describe your requested change first.'; errorBox.hidden = false; return;
  }
  const request = { route: structuredClone(studioState.route), input: studioState.input.trim(), rules: '', defaultEnding: studioState.defaultEnding.trim() };
  generating = true; generationStatus('Writing your ending…', 'loading'); $('#saveEnding').disabled = true; $('#generateEnding').disabled = true; $('#generateEnding').textContent = 'Writing ending…';
  try {
    if(!aiReady){const demo=sampleRouteExample(request.route,request.defaultEnding);if(demo&&request.input===demo.input&&!request.rules.trim()){const result=ensureRouteExample();activeEndingId=result.id;saveStudio();renderResults();return}throw new Error('Demo mode has a prewritten ending for the suggested sample request only. Connect the API to test other changes.')}
    const response = await fetch('/api/endings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: AbortSignal.timeout(90000) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not generate an ending. Please try again.');
    studioState.results.push({ ...request, id: uid('test'), text: data.text, ...endingMetadata({text:data.text}), ...(data.title ? {title:data.title} : {}), ...(data.summary ? {summary:data.summary} : {}), notes: '', example: false, createdAt: new Date().toISOString() });
    activeEndingId = studioState.results.at(-1).id;
    saveStudio(); renderResults();
    $('#revisedTitle').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    errorBox.textContent = error.name === 'TimeoutError' ? 'The request timed out. Your earlier endings are saved. Try again.' : error.message;
    errorBox.hidden = false; generationStatus('Generation failed · the previous ending has been kept.', 'error');
  } finally {
    generating = false; if(errorBox.hidden) renderActiveEnding(); else $('#saveEnding').disabled = !selectedEnding(); $('#generateEnding').disabled = false; $('#generateEnding').textContent = 'Revise ending';
  }
};
function downloadJson(data,name){submitExport(name.includes('tests')?'tests':'story',JSON.stringify(data,null,2))}
$('#exportTests').onclick = () => downloadJson({ name: 'Narrative Lab Ending Tests', ...studioState }, 'narrative-lab-ending-tests.json');
$('#importStory').onclick = () => $('#storyFile').click();
$('#storyFile').onchange = async event => {
  const file = event.target.files[0]; if (!file) return;
  try {
    if (file.size > 20000000) throw new Error('Choose a story JSON smaller than 20 MB.');
    const data = JSON.parse(await file.text());
    if($('#studioView').classList.contains('active') && Array.isArray(data.route) && Array.isArray(data.results)){
      if(!confirm('Replace your current ending tests with this file?'))return;
      studioState={route:[],source:'',input:'',rules:'',defaultEnding:'',...data};activeEndingId=null;saveStudio();renderStudio();toast('Ending tests imported.');return;
    }
    const imported = Array.isArray(data) ? data : data.nodes;
    if (!Array.isArray(imported) || imported.length > 2000) throw new Error('This file must contain a Narrative Lab nodes array.');
    const ids = new Set();
    const normalized = imported.map((node, index) => {
      if (!node || typeof node.id !== 'string' || ids.has(node.id) || !['scene', 'choice', 'ending', 'start'].includes(node.type)) throw new Error('The story contains an invalid or duplicate node.');
      ids.add(node.id);
      if (node.choices && !Array.isArray(node.choices)) throw new Error('Invalid node connections.');
      return { ...node, type: node.type === 'start' ? 'scene' : node.type, title: String(node.title || ''), text: String(node.text || ''), image: typeof node.image === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,/.test(node.image) ? node.image : '', x: Number.isFinite(node.x) ? node.x : 80 + index * 260, y: Number.isFinite(node.y) ? node.y : 80, choices: (node.choices || []).map(choice => {
        if (!choice || typeof choice.target !== 'string') throw new Error('Invalid connection destination.');
        return { ...choice, id: typeof choice.id === 'string' ? choice.id : uid('c'), text: String(choice.text || 'Continue') };
      }) };
    });
    if (normalized.some(node => node.choices.some(choice => choice.target && !ids.has(choice.target)))) throw new Error('A connection points to a missing node.');
    if (nodes.length && !confirm('Replace the current story with this imported story? Export your current story first if you need a copy.')) return;
    pushUndo(); if(data.lineStyle==='curved'||data.lineStyle==='orthogonal'){lineStyle=data.lineStyle;$('#lineStyle').value=lineStyle;try{localStorage.setItem('narrativeLabLineStyle',lineStyle)}catch{}} layoutFrame=data.layoutFrame&&Number.isInteger(data.layoutFrame.width)&&Number.isInteger(data.layoutFrame.height)&&data.layoutFrame.width>=320&&data.layoutFrame.width<=8000&&data.layoutFrame.height>=320&&data.layoutFrame.height<=8000?{width:data.layoutFrame.width,height:data.layoutFrame.height}:null; nodes = normalized; selectedId = null; selectedNodes.clear(); selectedEdges.clear(); connectFrom = null; playHistory = []; playCurrent = null;
    if(data.scriptWorkspace)window.dispatchEvent(new CustomEvent('script-workspace-import',{detail:data.scriptWorkspace}));
    localStorage.setItem('narrativeLabSchema', '7'); save(); render(); renderInspector(); renderScript(); switchView('editor'); toast('Story imported. Open Playtest to follow a route.');
  } catch (error) { toast(error.message || 'Could not import this story.'); }
  finally { event.target.value = ''; }
};
async function checkConnection() {
  try {
    const response = await fetch('/api/status'); if (!response.ok) throw new Error();
    const data = await response.json(); aiReady = data.configured;
    $('#apiStatus').textContent = aiReady ? 'API key loaded · ready to test' : 'Online AI is not configured. Try the example, or use your connected local version.';
  } catch (error) { $('#apiStatus').textContent = 'AI connection unavailable. You can still explore the example.'; }
}
window.renderStudio = renderStudio;
renderStudio(); checkConnection();
