const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const STORAGE='narrativeLab_v5';const PREFS='narrativeLabColorPrefs';let colorPrefs={scene:'#386c56',choice:'#7897b5',ending:'#c18450',line:'#9eaaa0'};try{colorPrefs={...colorPrefs,...JSON.parse(localStorage.getItem(PREFS)||'{}')}}catch(e){}let nodes=[],selectedId=null,selectedNodes=new Set(),selectedEdges=new Set(),connectFrom=null,zoom=1,playHistory=[],playCurrent=null,toastTimer,dragState=null,marquee=null,undoStack=[],redoStack=[],clipboard=null,isRestoring=false;
let lineStyle='curved';try{if(localStorage.getItem('narrativeLabLineStyle')==='orthogonal')lineStyle='orthogonal'}catch{}
let layoutFrame=null;try{const f=JSON.parse(localStorage.getItem('narrativeLabLayoutFrame'));if(f&&Number.isFinite(f.width)&&Number.isFinite(f.height)&&f.width>0&&f.height>0)layoutFrame=f}catch{}
const sample=()=>{
 const rows=[
 ['scene','The notebook','At the station, you find a notebook on an empty bench.',80,60,['example-2']],
 ['choice','Pick it up','You decide to keep it safe while looking for its owner.',390,60,['example-3']],
 ['scene','The last train','The last train is boarding. There are only a few people left on the platform.',700,60,['example-4']],
 ['choice','Check the notebook','You open it to look for a name.',1010,60,['example-5']],
 ['scene','No name inside','There is no name or phone number, only drawings of the city.',1010,360,['example-6','example-8']],
 ['choice','Leave it with the attendant','You hand over the notebook and board the last train.',700,360,['example-7']],
 ['ending','The last train home','You catch the last train home. You never learn whether the notebook is returned to its owner. On later visits, you sometimes glance at the empty bench and wonder.',390,360,[]],
 ['choice','Stay and look for the owner','You let the train leave and keep searching the station.',1010,660,['example-9']],
 ['ending','Still searching','The train leaves. Nobody still on the platform recognizes the notebook. You sit beside the empty bench with the drawings open, watching for someone to return.',700,660,[]]
 ];return rows.map(([type,title,text,x,y,targets],i)=>({id:`example-${i+1}`,type,title,text,x,y,image:'',frameColor:colorPrefs[type],choices:targets.map((target,j)=>({id:`sample-edge-${i}-${j}`,text:'Continue',target,lineColor:colorPrefs.line}))}));
};
function uid(p='n'){return p+Math.random().toString(36).slice(2,8)}
function save(){try{localStorage.setItem(STORAGE,JSON.stringify(nodes));$('#saveStatus').textContent='Saved locally'}catch(e){$('#saveStatus').textContent='Session only'}$('#nodeCount').textContent=`${nodes.length} nodes`;if($('#scriptPanel'))renderScript()}
function load(){try{const d=JSON.parse(localStorage.getItem(STORAGE));if(Array.isArray(d)&&d.length){nodes=d;const schema=localStorage.getItem('narrativeLabSchema');if(schema!=='7'){const original=[...nodes];original.filter(n=>n.type==='choice').forEach(n=>{const oldOptions=[...(n.choices||[])];if(!oldOptions.length)return;n.type='scene';n.frameColor=colorPrefs.scene||n.frameColor;n.choices=[];oldOptions.forEach((opt,i)=>{const choiceId=uid('n'),edgeId=uid('c');const choiceNode={id:choiceId,type:'choice',title:opt.text||`Option ${i+1}`,text:'',image:'',x:n.x+300,y:n.y+i*190,frameColor:colorPrefs.choice,choices:[{id:uid('c'),text:'Continue',target:opt.target||'',lineColor:opt.lineColor||colorPrefs.line}]};nodes.push(choiceNode);n.choices.push({id:edgeId,text:'Continue',target:choiceId,lineColor:opt.lineColor||colorPrefs.line})})});localStorage.setItem('narrativeLabSchema','7')}nodes.forEach(n=>{if(n.type==='start')n.type='scene';if(!n.frameColor)n.frameColor=colorPrefs[n.type]||'#386c56';(n.choices||[]).forEach(c=>{if(!c.lineColor)c.lineColor=colorPrefs.line});if(n.type==='choice'&&n.choices.length>1)n.choices=n.choices.slice(0,1)});return}}catch(e){}nodes=[];try{localStorage.setItem('narrativeLabSchema','7')}catch(e){}}
function nodeById(id){return nodes.find(n=>n.id===id)}
function escapeHtml(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function nodeSize(n){const visibleChoices=n.type==='choice'?n.choices.length:0;const text=String(n.text||'');const textLines=text?text.split('\n').reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/32)),0):0;const titleLines=Math.max(1,Math.ceil(String(n.title||'Untitled').length/24));return {w:226,h:Math.max(145,94+titleLines*18+(n.image?124:0)+textLines*15.5+Math.min(4,visibleChoices)*29)}}
function point(e){const v=$('#canvasViewport');return {x:(e.clientX-v.getBoundingClientRect().left+v.scrollLeft)/zoom,y:(e.clientY-v.getBoundingClientRect().top+v.scrollTop)/zoom}}
function stageRectSafe(){return $('#canvasStage').getBoundingClientRect()}
function render(){const layer=$('#nodesLayer'),svg=$('#connections');layer.innerHTML='';svg.innerHTML='';$('#emptyState').classList.toggle('hidden',nodes.length>0);$('#canvasStage').style.transform=`scale(${zoom})`;$('#zoomLabel').textContent=Math.round(zoom*100)+'%';
 nodes.forEach(n=>{const el=document.createElement('div');el.className='node-wrap'+(selectedNodes.has(n.id)||n.id===selectedId?' selected':'')+(connectFrom===n.id?' connect-source':'');el.dataset.id=n.id;el.dataset.type=n.type;el.style.left=n.x+'px';el.style.top=n.y+'px';el.style.setProperty('--node-color',n.frameColor||colorPrefs[n.type]||'#386c56');const tpl=$('#nodeTemplate').content.cloneNode(true);tpl.querySelector('.node-type').textContent=n.type.toUpperCase();tpl.querySelector('.node-title').textContent=n.title||'Untitled scene';tpl.querySelector('.node-description').textContent=n.text||'';tpl.querySelector('.node-id').textContent=n.id.toUpperCase();if(n.image){tpl.querySelector('.node-image-wrap').classList.remove('hidden');tpl.querySelector('.node-image').src=n.image;tpl.querySelector('.node-image').style.objectPosition=cropPosition(n)}const choices=tpl.querySelector('.node-choices');if(n.type==='scene'){choices.style.display='none'}else if(n.type==='choice'){choices.style.display='block';const out=n.choices[0];choices.innerHTML=`<div class="node-choice"><span>${out?.target?'Continue':'Connect to next scene'}</span><em>${out?.target?escapeHtml(nodeById(out.target)?.title||'Missing node'):'Not connected'}</em></div>`}if(n.type==='ending'){choices.innerHTML='<div class="node-choice"><span>End of this path</span><em>Finish</em></div>'}el.appendChild(tpl);layer.appendChild(el);
 el.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;e.preventDefault();e.stopPropagation();if(e.shiftKey||e.metaKey||e.ctrlKey){selectedNodes.has(n.id)?selectedNodes.delete(n.id):selectedNodes.add(n.id);selectedId=n.id;render();return}if(!selectedNodes.has(n.id)){selectedNodes=new Set([n.id]);selectedId=n.id;selectedEdges.clear();render();renderInspector()}pushUndo();dragState={kind:'nodes',startX:e.clientX,startY:e.clientY,positions:new Map([...selectedNodes].map(id=>{const a=nodeById(id);return[id,{x:a.x,y:a.y}]})),moved:false};viewport.setPointerCapture(e.pointerId)});
 el.querySelector('.node-menu').addEventListener('click',e=>{e.stopPropagation();selectedId=n.id;selectedNodes=new Set([n.id]);render();renderInspector()});const connector=el.querySelector('.connect-button');connector.hidden=n.type==='ending';connector.addEventListener('pointerdown',e=>startConnection(e,n.id));connector.addEventListener('click',e=>{e.stopPropagation();if(e.detail===0){selectedId=n.id;selectedNodes=new Set([n.id]);renderInspector();$('#sceneAddTarget, #choiceDestination')?.focus()}});});
 // Draw edges in the unscaled canvas-stage coordinate system. The SVG viewBox
 // matches the stage's actual pixel dimensions, so paths align at every zoom level.
 nodes.forEach(n=>n.choices.forEach((c,choiceIndex)=>{
  const t=nodeById(c.target);if(!t)return;
  const sourceEl=layer.querySelector(`.node-wrap[data-id="${n.id}"]`),targetEl=layer.querySelector(`.node-wrap[data-id="${t.id}"]`);
  if(!sourceEl||!targetEl)return;
  const sr=sourceEl.querySelector('.connect-button').getBoundingClientRect(),tr=targetEl.getBoundingClientRect(),st=$('#canvasStage').getBoundingClientRect();
  const x1=(sr.left+sr.width/2-st.left)/zoom;
  const y1=(sr.top+sr.height/2-st.top)/zoom;
  const x2=(tr.left-st.left)/zoom;
  let y2=(tr.top+tr.height/2-st.top)/zoom;
  if(lineStyle==='orthogonal'&&sameNodeRow(n,t)&&x2>x1){const top=(tr.top-st.top)/zoom,bottom=(tr.bottom-st.top)/zoom;if(y1>=top+12&&y1<=bottom-12)y2=y1}
  const dx=Math.max(48,Math.abs(x2-x1)*.45);
  const p=document.createElementNS('http://www.w3.org/2000/svg','path');
  p.setAttribute('d',arrangedEdge(n,t,x1,y1,x2,y2,dx));
  p.setAttribute('class','edge-path'+(selectedEdges.has(c.id)?' selected-edge':''));p.dataset.edge=c.id;p.style.stroke=c.lineColor||colorPrefs.line;p.style.pointerEvents='stroke';
  p.addEventListener('pointerdown',e=>{e.stopPropagation();if(e.shiftKey||e.metaKey||e.ctrlKey){selectedEdges.has(c.id)?selectedEdges.delete(c.id):selectedEdges.add(c.id)}else{selectedEdges=new Set([c.id]);selectedNodes.clear();selectedId=null}render();renderInspector()});svg.appendChild(p);
  const a=document.createElementNS('http://www.w3.org/2000/svg','path');a.setAttribute('d',`M ${x2-7} ${y2-4} L ${x2} ${y2} L ${x2-7} ${y2+4} Z`);a.setAttribute('class','edge-arrow'+(selectedEdges.has(c.id)?' selected-edge':''));a.style.fill=c.lineColor||colorPrefs.line;a.style.pointerEvents='none';svg.appendChild(a);
 }));
 updateCanvasExtent();updateSelectionToolbar();save();try{localStorage.setItem('narrativeLabLayoutFrame',JSON.stringify(layoutFrame))}catch{}}
function connectNodes(from,to){const n=nodeById(from),target=nodeById(to);if(!n||!target||from===to||n.type==='ending')return;pushUndo();if(n.type==='scene'){if(!n.choices.some(c=>c.target===to))n.choices.push({id:uid('c'),text:'Continue',target:to,lineColor:colorPrefs.line})}else if(n.type==='choice'){n.choices=[{id:n.choices[0]?.id||uid('c'),text:'Continue',target:to,lineColor:n.choices[0]?.lineColor||colorPrefs.line}]}save()}
function updateSelectionToolbar(){const b=$('#deleteSelection');if(b)b.disabled=!selectedNodes.size&&!selectedEdges.size;const info=$('#selectionInfo');if(info)info.textContent=`${selectedNodes.size} node${selectedNodes.size===1?'':'s'} · ${selectedEdges.size} connection${selectedEdges.size===1?'':'s'} selected`}
function renderInspector(){const box=$('#inspector'),n=nodeById(selectedId);if(selectedEdges.size){const ids=[...selectedEdges];box.innerHTML=`<div class="inspector-head"><h2>Selected connections</h2></div><p>${ids.length} connection${ids.length===1?'':'s'} selected.</p><button class="button danger full" id="deleteEdgesInspector">Delete connection${ids.length===1?'':'s'}</button>`;$('#deleteEdgesInspector').onclick=deleteSelected;return}if(!n){box.innerHTML=`<div class="inspector-empty"><div class="inspector-icon">✎</div><h2>${selectedNodes.size?'Nodes selected':'Select a node'}</h2><p>${selectedNodes.size?'Drag to move together.':'Choose a card on the canvas to edit.'}</p></div>`;return}
 const others=nodes.filter(x=>x.id!==n.id);let typeSpecific='';
 if(n.type==='scene'){
   typeSpecific=`<div class="field"><div class="choices-head"><strong>Outgoing connections</strong><span class="field-note"></span></div><div id="sceneConnections"></div><label>Connect to node</label><select id="sceneAddTarget"><option value="">Choose destination…</option>${others.map(x=>`<option value="${x.id}">${escapeHtml(x.title||'Untitled node')} · ${x.type}</option>`).join('')}</select><button class="button small ghost full" id="addSceneConnection" style="margin-top:7px">＋ Add connection</button></div>`;
 } else if(n.type==='choice') {
   typeSpecific=`<div class="field"><label for="choiceDestination">Next node after this choice</label><select id="choiceDestination"><option value="">Choose destination…</option>${others.map(x=>`<option value="${x.id}" ${n.choices[0]?.target===x.id?'selected':''}>${escapeHtml(x.title||'Untitled node')} · ${x.type}</option>`).join('')}</select><small class="field-note"></small><label class="line-color-label">Connection color <input type="color" id="choiceLineColor" value="${n.choices[0]?.lineColor||colorPrefs.line}"></label></div>`;
 }
 box.innerHTML=`<div class="inspector-head"><h2>Node settings</h2><button class="close-inspector" id="closeInspector">×</button></div><div class="field"><label>Node type</label><div class="type-toggle"><button data-type="scene" class="${n.type==='scene'?'active':''}">Scene</button><button data-type="choice" class="${n.type==='choice'?'active':''}">Choice</button><button data-type="ending" class="${n.type==='ending'?'active':''}">Ending</button></div></div><div class="field"><label for="nodeTitle">${n.type==='choice'?'Choice label / option text':'Title'}</label><input id="nodeTitle" maxlength="90" value="${escapeHtml(n.title)}" placeholder="e.g. Tell her the truth"></div><div class="field"><label for="nodeText">${n.type==='choice'?'Optional choice description':'Story text'}</label><textarea id="nodeText" placeholder="Write what happens in this node...">${escapeHtml(n.text)}</textarea></div><div class="field"><label for="nodeImage">Image (optional)</label><input type="file" id="nodeImage" accept="image/*">${n.image?`<div class="crop-preview"><img class="image-preview" src="${n.image}" style="object-position:${cropPosition(n)}" alt="Cropped image preview"></div><div class="crop-controls"><label for="cropX">Horizontal position</label><input id="cropX" type="range" min="0" max="100" value="${cropValue(n,'x')}"><label for="cropY">Vertical position</label><input id="cropY" type="range" min="0" max="100" value="${cropValue(n,'y')}"><button class="button ghost" id="resetCrop">Center crop</button></div><button class="button ghost full" id="removeImage" style="margin-top:7px">Remove image</button>`:'<small style="color:#8a9089;font-size:10px">Upload a local image.</small>'}</div><div class="field color-fields"><label for="nodeFrameColor">Node frame color</label><div class="color-control"><input type="color" id="nodeFrameColor" value="${n.frameColor||colorPrefs[n.type]||'#386c56'}"><span></span></div></div>${typeSpecific}<div class="field"><label>Canvas position</label><div style="display:flex;gap:7px"><input id="posX" type="number" value="${n.x}" aria-label="X position"><input id="posY" type="number" value="${n.y}" aria-label="Y position"></div></div><div class="inspector-actions"><button class="button danger" id="deleteNode">Delete node</button><button class="button primary" id="doneEdit">Done</button></div>`;
 box.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{pushUndo();n.type=b.dataset.type;n.frameColor=colorPrefs[n.type]||n.frameColor;if(n.type==='ending')n.choices=[];else if(n.type==='choice')n.choices=n.choices.slice(0,1);else if(n.type==='scene'){n.choices=[]}render();renderInspector()});
 $('#closeInspector').onclick=()=>{selectedId=null;selectedNodes.clear();render();renderInspector()};
 $('#nodeTitle').onfocus=()=>pushUndo();$('#nodeText').onfocus=()=>pushUndo();$('#nodeTitle').oninput=e=>{n.title=e.target.value;const card=$(`.node-wrap[data-id="${n.id}"]`);if(card){card.querySelector('.node-title').textContent=n.title||'Untitled scene'}save();updateSearchResults()};
 $('#nodeText').oninput=e=>{n.text=e.target.value;const card=$(`.node-wrap[data-id="${n.id}"]`);if(card)card.querySelector('.node-description').textContent=n.text||'';save();updateSearchResults()};
 $('#nodeImage').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{pushUndo();n.image=r.result;n.imageCrop={x:50,y:50};render();renderInspector()};r.readAsDataURL(f)};
 $('#nodeFrameColor').oninput=e=>{n.frameColor=e.target.value;colorPrefs[n.type]=e.target.value;try{localStorage.setItem(PREFS,JSON.stringify(colorPrefs))}catch(err){}const card=$(`.node-wrap[data-id="${n.id}"]`);if(card)card.style.setProperty('--node-color',n.frameColor);save()};
 if($('#sceneConnections')){const holder=$('#sceneConnections');holder.innerHTML='';n.choices.forEach(c=>{const row=document.createElement('div');row.className='choice-editor';row.innerHTML=`<div class="choice-editor-top"><span>Connection</span><button type="button" data-remove-connection="${c.id}">Remove</button></div><div class="field-note">${escapeHtml(nodeById(c.target)?.title||'No destination')} ${c.target?'· '+escapeHtml(nodeById(c.target)?.type||''):''}</div><select data-connection-target="${c.id}"><option value="">Choose destination…</option>${others.map(x=>`<option value="${x.id}" ${c.target===x.id?'selected':''}>${escapeHtml(x.title||'Untitled node')} · ${x.type}</option>`).join('')}</select><label class="line-color-label">Connection color <input type="color" data-connection-color="${c.id}" value="${c.lineColor||colorPrefs.line}"></label>`;holder.appendChild(row)});holder.querySelectorAll('[data-connection-target]').forEach(sel=>sel.onchange=()=>{pushUndo();const c=n.choices.find(x=>x.id===sel.dataset.connectionTarget);if(c)c.target=sel.value;render();renderInspector()});holder.querySelectorAll('[data-connection-color]').forEach(inp=>inp.oninput=()=>{const c=n.choices.find(x=>x.id===inp.dataset.connectionColor);if(c)c.lineColor=inp.value;colorPrefs.line=inp.value;try{localStorage.setItem(PREFS,JSON.stringify(colorPrefs))}catch(e){}render();renderInspector()});holder.querySelectorAll('[data-remove-connection]').forEach(btn=>btn.onclick=()=>{pushUndo();n.choices=n.choices.filter(c=>c.id!==btn.dataset.removeConnection);render();renderInspector()});$('#addSceneConnection').onclick=()=>{const target=$('#sceneAddTarget').value;if(!target){toast('Choose a destination first.');return}pushUndo();if(!n.choices.some(c=>c.target===target))n.choices.push({id:uid('c'),text:'Continue',target,lineColor:colorPrefs.line});render();renderInspector()}}
 if($('#choiceDestination'))$('#choiceDestination').onchange=e=>{pushUndo();const target=e.target.value;n.choices=target?[{id:n.choices[0]?.id||uid('c'),text:'Continue',target,lineColor:n.choices[0]?.lineColor||colorPrefs.line}]:[];render();renderInspector()};if($('#choiceLineColor'))$('#choiceLineColor').oninput=e=>{if(n.choices[0])n.choices[0].lineColor=e.target.value;colorPrefs.line=e.target.value;try{localStorage.setItem(PREFS,JSON.stringify(colorPrefs))}catch(err){}render();save()};
 if(n.image){for(const axis of ['x','y']){const slider=$('#crop'+axis.toUpperCase());slider.onpointerdown=()=>pushUndo();slider.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))pushUndo()};slider.oninput=e=>{n.imageCrop={x:cropValue(n,'x'),y:cropValue(n,'y'),[axis]:+e.target.value};$('.image-preview').style.objectPosition=cropPosition(n);render()}}$('#resetCrop').onclick=()=>{pushUndo();n.imageCrop={x:50,y:50};render();renderInspector()}}
 if($('#removeImage'))$('#removeImage').onclick=()=>{pushUndo();n.image='';render();renderInspector()};$('#posX').onchange=e=>{pushUndo();n.x=Math.max(0,+e.target.value||0);render()};$('#posY').onchange=e=>{pushUndo();n.y=Math.max(0,+e.target.value||0);render()};$('#deleteNode').onclick=()=>{pushUndo();nodes=nodes.filter(x=>x.id!==n.id);nodes.forEach(x=>x.choices.forEach(c=>{if(c.target===n.id)c.target=''}));selectedId=null;render();renderInspector()};$('#doneEdit').onclick=()=>{render();renderInspector();toast('Node updated.')};
}
function renderChoiceEditors(n){const h=$('#choiceEditors');if(!h)return;if(!n.choices.length){h.innerHTML='<p style="font-size:10px;color:#8a9089;line-height:1.6">Ending nodes do not have outgoing choices.</p>';return}h.innerHTML='';n.choices.forEach((c,i)=>{const d=document.createElement('div');d.className='choice-editor';d.innerHTML=`<div class="choice-editor-top"><span>Choice ${i+1}</span><button type="button" data-remove="${c.id}">Remove</button></div><input data-text="${c.id}" value="${escapeHtml(c.text)}" aria-label="Choice text" placeholder="Choice text"><select class="choice-dest" data-target="${c.id}"><option value="">Choose destination…</option>${nodes.filter(x=>x.id!==n.id).map(x=>`<option value="${x.id}" ${c.target===x.id?'selected':''}>${escapeHtml(x.title||'Untitled node')} · ${x.type}</option>`).join('')}</select><label class="line-color-label">Connection color <input type="color" data-line-color="${c.id}" value="${c.lineColor||colorPrefs.line}"></label>`;h.appendChild(d)});h.querySelectorAll('[data-text]').forEach(inp=>inp.oninput=()=>{const c=n.choices.find(c=>c.id===inp.dataset.text);if(c){c.text=inp.value;const card=$(`.node-wrap[data-id="${n.id}"]`);if(card){const idx=n.choices.findIndex(x=>x.id===c.id);const label=card.querySelectorAll('.node-choice span')[idx];if(label)label.textContent=c.text||'Untitled choice';}save()}});h.querySelectorAll('[data-target]').forEach(sel=>sel.onchange=()=>{const c=n.choices.find(c=>c.id===sel.dataset.target);if(c){c.target=sel.value;render();renderInspector()}});h.querySelectorAll('[data-line-color]').forEach(inp=>inp.onchange=()=>{const c=n.choices.find(c=>c.id===inp.dataset.lineColor);if(c){c.lineColor=inp.value;colorPrefs.line=inp.value;try{localStorage.setItem(PREFS,JSON.stringify(colorPrefs))}catch(e){}render();renderInspector()}});h.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{n.choices=n.choices.filter(c=>c.id!==b.dataset.remove);render();renderInspector()})}
function narrativeOrder(){
 const byId=new Map(nodes.map(n=>[n.id,n])),incoming=new Set();nodes.forEach(n=>(n.choices||[]).forEach(c=>{if(c.target&&byId.has(c.target))incoming.add(c.target)}));
 const roots=nodes.filter(n=>!incoming.has(n.id));const ordered=[],seen=new Set();
 function visit(n){if(!n||seen.has(n.id))return;seen.add(n.id);ordered.push(n);(n.choices||[]).forEach(c=>visit(byId.get(c.target)))}
 roots.forEach(visit);nodes.forEach(visit);return ordered;
}
function renderScript(){
 const host=$('#scriptContent');if(!host)return;const oldScroll=host.scrollTop;const ordered=narrativeOrder();$('#scriptMeta').textContent=`${ordered.length} sections · ${nodes.filter(n=>n.type==='scene').length} scenes · ${nodes.filter(n=>n.type==='choice').length} choices · ${nodes.filter(n=>n.type==='ending').length} endings`;
 if(!ordered.length){host.innerHTML='<div class="script-empty">Your script is empty.<br>Add a Scene to start writing.</div>';return}
 host.innerHTML='';ordered.forEach((n,i)=>{const item=document.createElement('button');item.type='button';item.className='script-section'+(n.id===selectedId?' active':'');item.dataset.nodeId=n.id;const branches=(n.choices||[]).map(c=>({choice:c,target:nodeById(c.target)}));const branchMarkup=branches.length?`<div class="script-branch">${branches.map(b=>`<div class="script-branch-item">↳ ${escapeHtml(b.target?.title||'Unconnected')} ${b.target?`<span>· ${b.target.type}</span>`:''}</div>`).join('')}</div>`:'';item.innerHTML=`<div class="script-section-top"><span class="script-section-type ${n.type}">${n.type.toUpperCase()}</span><span class="script-section-number">${String(i+1).padStart(2,'0')}</span></div><div class="script-section-title">${escapeHtml(n.title||'Untitled')}</div>${n.text?`<div class="script-section-text">${escapeHtml(n.text)}</div>`:''}${branchMarkup}`;item.onclick=()=>focusNode(n.id);host.appendChild(item)});host.scrollTop=oldScroll;
}
function focusNode(id){const n=nodeById(id);if(!n)return;selectedId=id;selectedNodes=new Set([id]);selectedEdges.clear();connectFrom=null;render();renderInspector();renderScript();const viewport=$('#canvasViewport');const targetX=(n.x+113)*zoom-viewport.clientWidth/2,targetY=(n.y+80)*zoom-viewport.clientHeight/2;viewport.scrollTo({left:Math.max(0,targetX),top:Math.max(0,targetY),behavior:'smooth'});const el=$(`.node-wrap[data-id="${id}"]`);if(el){el.classList.add('search-highlight');setTimeout(()=>el.classList.remove('search-highlight'),1800)}
}
function updateSearchResults(){
 const input=$('#nodeSearch'),type=$('#searchType'),host=$('#searchResults');if(!input||!host)return;const q=input.value.trim().toLowerCase(),kind=type.value;const results=nodes.filter(n=>(kind==='all'||n.type===kind)&&(!q||[n.title,n.text,...(n.choices||[]).map(c=>c.text)].some(v=>String(v||'').toLowerCase().includes(q))));$('#searchCount').textContent=`${results.length} result${results.length===1?'':'s'}`;host.classList.toggle('hidden',!q&&kind==='all'&&!input.matches(':focus'));
 if(!results.length){host.innerHTML='<div class="search-empty">No matching nodes. Try another keyword or node type.</div>';return}
 host.innerHTML=results.map(n=>{const matchText=q&&String(n.text||'').toLowerCase().includes(q)?n.text:(n.choices||[]).find(c=>String(c.text||'').toLowerCase().includes(q))?.text;const snippet=matchText||n.text;return `<button type="button" class="search-result" data-result-id="${n.id}"><span class="search-type-tag ${n.type}">${n.type.toUpperCase()}</span><strong>${escapeHtml(n.title||'Untitled')}</strong><small>${escapeHtml(snippet||'No additional text')}</small></button>`}).join('');host.querySelectorAll('[data-result-id]').forEach(b=>b.onclick=()=>{focusNode(b.dataset.resultId);host.classList.remove('hidden');input.blur()});
}

function addNode(type='scene',position=null){pushUndo();const center=position||{x:(viewport.scrollLeft+viewport.clientWidth/2)/zoom-113+(nodes.length%4)*18,y:(viewport.scrollTop+viewport.clientHeight/2)/zoom-80+(nodes.length%4)*18};const n={id:uid(),type,title:type==='choice'?'New choice':type==='ending'?'New ending':'New scene',text:type==='choice'?'': 'Write what happens here.',image:'',x:Math.max(0,Math.min(1574,center.x)),y:Math.max(0,Math.min(950,center.y)),frameColor:colorPrefs[type]||'#386c56',choices:[]};nodes.push(n);selectedId=n.id;selectedNodes=new Set([n.id]);selectedEdges.clear();render();renderInspector();toast(`${type[0].toUpperCase()+type.slice(1)} added.`)}
function autoArrangeLinear(){if(!nodes.length)return;pushUndo();layoutFrame=null;const byId=new Map(nodes.map(n=>[n.id,n])),incoming=new Map(nodes.map(n=>[n.id,[]])),outgoing=new Map(nodes.map(n=>[n.id,[]]));nodes.forEach(n=>n.choices.forEach(c=>{if(c.target&&byId.has(c.target)){outgoing.get(n.id).push(c.target);incoming.get(c.target).push(n.id)}}));const roots=nodes.filter(n=>incoming.get(n.id).length===0);const level=new Map(),queue=(roots.length?roots:[nodes[0]]).map(n=>n.id);queue.forEach(id=>level.set(id,0));for(let qi=0;qi<queue.length;qi++){const id=queue[qi];for(const to of outgoing.get(id)){const proposed=level.get(id)+1;if(!level.has(to)){level.set(to,proposed);queue.push(to)}else if(proposed>level.get(to)&&proposed< nodes.length)level.set(to,proposed)}}nodes.forEach(n=>{if(!level.has(n.id))level.set(n.id,0)});let maxL=Math.max(...level.values());const layers=Array.from({length:maxL+1},()=>[]);nodes.forEach(n=>layers[level.get(n.id)].push(n));layers.forEach(a=>a.sort((x,y)=>nodes.indexOf(x)-nodes.indexOf(y)));
 // Reorder adjacent layers by barycenter to reduce edge crossings.
 for(let pass=0;pass<6;pass++){for(let l=1;l<layers.length;l++){const idx=new Map(layers[l-1].map((n,i)=>[n.id,i]));layers[l].sort((a,b)=>{const ba=incoming.get(a.id).map(id=>idx.get(id)).filter(Number.isFinite),bb=incoming.get(b.id).map(id=>idx.get(id)).filter(Number.isFinite);const av=ba.length?ba.reduce((s,v)=>s+v,0)/ba.length:layers[l].indexOf(a),bv=bb.length?bb.reduce((s,v)=>s+v,0)/bb.length:layers[l].indexOf(b);return av-bv})}for(let l=layers.length-2;l>=0;l--){const idx=new Map(layers[l+1].map((n,i)=>[n.id,i]));layers[l].sort((a,b)=>{const aa=outgoing.get(a.id).map(id=>idx.get(id)).filter(Number.isFinite),bb=outgoing.get(b.id).map(id=>idx.get(id)).filter(Number.isFinite);const av=aa.length?aa.reduce((s,v)=>s+v,0)/aa.length:layers[l].indexOf(a),bv=bb.length?bb.reduce((s,v)=>s+v,0)/bb.length:layers[l].indexOf(b);return av-bv})}}
 layers.forEach((arr,l)=>{let y=55;arr.forEach(n=>{n.x=70+l*350;n.y=y;y+=Math.max(190,nodeSize(n).h+65)})});render();toast('Nodes arranged to reduce crossing connections.')}
function deleteSelected(){pushUndo();nodes.forEach(n=>{n.choices=n.choices.filter(c=>!selectedEdges.has(c.id)&&!selectedNodes.has(n.id));n.choices.forEach(c=>{if(selectedNodes.has(c.target))c.target=''})});nodes=nodes.filter(n=>!selectedNodes.has(n.id));selectedNodes.clear();selectedEdges.clear();selectedId=null;render();renderInspector();toast('Selected items deleted.')}
async function exportPng(exportBackground){
 if(typeof exportBackground!=='string')exportBackground='#ffffff';
 const button=$('#exportPng');button.disabled=true;
 try{
  if(!nodes.length){toast('Add a node before exporting.');return}
  await document.fonts.ready;
  const cards=[...document.querySelectorAll('#nodesLayer .node-wrap')];
  await Promise.all(cards.flatMap(card=>[...card.querySelectorAll('img')].filter(img=>img.src).map(img=>img.decode().catch(()=>{}))));
  const stage=$('#canvasStage').getBoundingClientRect();
  const rect=el=>{const r=el.getBoundingClientRect();return {x:(r.left-stage.left)/zoom,y:(r.top-stage.top)/zoom,w:r.width/zoom,h:r.height/zoom}};
  const bounds=cards.map(rect),margin=32;
  let left=Math.floor(Math.min(...bounds.map(r=>r.x))-margin),top=Math.floor(Math.min(...bounds.map(r=>r.y))-margin);
  let right=Math.ceil(Math.max(...bounds.map(r=>r.x+r.w))+margin),bottom=Math.ceil(Math.max(...bounds.map(r=>r.y+r.h))+margin);
  if(layoutFrame){const frame=layoutBounds();left=0;top=0;right=frame.w;bottom=frame.h}
  const width=right-left,height=bottom-top,scale=layoutFrame?layoutFrame.width/width:Math.min(2,16000/Math.max(width,height),Math.sqrt(80000000/(width*height)));
  const canvas=document.createElement('canvas');canvas.width=layoutFrame?layoutFrame.width:Math.ceil(width*scale);canvas.height=layoutFrame?layoutFrame.height:Math.ceil(height*scale);
  const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.translate(-left,-top);
  const background=exportBackground;if(background!=='transparent'){ctx.fillStyle=background;ctx.fillRect(left,top,width,height)}
  // Reuse the exact paths from the live graph, independent of canvas zoom.
  for(const el of $('#connections').querySelectorAll('path:not(.connection-preview)')){
   const css=getComputedStyle(el),path=new Path2D(el.getAttribute('d'));
   if(el.classList.contains('edge-arrow')){ctx.fillStyle=css.fill;ctx.fill(path)}else{ctx.strokeStyle=css.stroke;ctx.lineWidth=parseFloat(css.strokeWidth)||1.8;ctx.stroke(path)}
  }
  const box=(el,shadow=false)=>{
   const r=rect(el),css=getComputedStyle(el),radius=parseFloat(css.borderTopLeftRadius)||0;
   ctx.save();if(shadow){ctx.shadowColor='#5a4f4320';ctx.shadowBlur=10;ctx.shadowOffsetY=4}
   if(css.backgroundColor!=='rgba(0, 0, 0, 0)'){ctx.fillStyle=css.backgroundColor;roundRect(ctx,r.x,r.y,r.w,r.h,radius);ctx.fill()}
   ctx.restore();return r;
  };
  const drawText=el=>{
   const css=getComputedStyle(el);if(css.display==='none'||css.visibility==='hidden')return;
   const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;
   while(node=walker.nextNode()){
    const parent=node.parentElement,style=getComputedStyle(parent);if(style.display==='none'||style.visibility==='hidden')continue;
    const text=node.textContent,range=document.createRange();let line='',lastY=null,lineX=0,lineY=0;
    const flush=()=>{if(!line)return;ctx.font=`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;ctx.fillStyle=style.color;ctx.textBaseline='alphabetic';
      const metrics=ctx.measureText(line),size=parseFloat(style.fontSize);ctx.fillText(line,lineX,lineY+(metrics.fontBoundingBoxAscent||size*.9));line=''};
    for(let i=0;i<text.length;i++){range.setStart(node,i);range.setEnd(node,i+1);const r=range.getBoundingClientRect();if(!r.width||!r.height)continue;const y=(r.top-stage.top)/zoom;if(lastY!==null&&Math.abs(y-lastY)>.5)flush();if(!line){lineX=(r.left-stage.left)/zoom;lineY=y}line+=text[i];lastY=y}flush();
   }
  };
  for(const card of cards){
   const article=card.querySelector('.story-node'),r=rect(article),css=getComputedStyle(article),border=parseFloat(css.borderTopWidth)||2,radius=parseFloat(css.borderTopLeftRadius)||11;
   box(article,true);ctx.save();roundRect(ctx,r.x+border/2,r.y+border/2,r.w-border,r.h-border,radius-border/2);ctx.clip();
   box(card.querySelector('.node-top'));
   const img=card.querySelector('.node-image');if(img?.src&&img.naturalWidth){const ir=rect(img),n=nodeById(card.dataset.id),ratio=Math.max(ir.w/img.naturalWidth,ir.h/img.naturalHeight),sw=ir.w/ratio,sh=ir.h/ratio;ctx.drawImage(img,(img.naturalWidth-sw)*cropValue(n,'x')/100,(img.naturalHeight-sh)*cropValue(n,'y')/100,sw,sh,ir.x,ir.y,ir.w,ir.h)}
   for(const chip of card.querySelectorAll('.node-choice'))box(chip);
   for(const text of card.querySelectorAll('.node-type,.node-menu,.node-title,.node-description,.node-choice'))drawText(text);
   ctx.restore();ctx.strokeStyle=css.borderTopColor;ctx.lineWidth=border;roundRect(ctx,r.x+border/2,r.y+border/2,r.w-border,r.h-border,radius-border/2);ctx.stroke();
   const port=card.querySelector('.connect-button');if(port&&!port.hidden){const pr=rect(port),ps=getComputedStyle(port);ctx.fillStyle=ps.backgroundColor;ctx.beginPath();ctx.arc(pr.x+pr.w/2,pr.y+pr.h/2,pr.w/2-1,0,Math.PI*2);ctx.fill();ctx.strokeStyle=ps.borderTopColor;ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#fffefa';ctx.beginPath();ctx.arc(pr.x+pr.w/2,pr.y+pr.h/2,3,0,Math.PI*2);ctx.fill()}
  }
  submitExport('png',canvas.toDataURL('image/png').split(',')[1],exportBackground);
 }catch(error){console.error('PNG export failed:',error);toast('Could not render the map. Please try again.')}finally{button.disabled=false}
}

function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function wrapText(ctx,text,x,y,maxWidth,lineHeight,maxLines){let line='',count=0;for(const word of String(text).split(/\s+/)){const test=line?line+' '+word:word;if(ctx.measureText(test).width>maxWidth&&line){ctx.fillText(line,x,y);line=word;y+=lineHeight;count++;if(count>=maxLines-1){ctx.fillText(line.slice(0,Math.max(0,line.length-2))+'…',x,y);return}}else line=test}if(line)ctx.fillText(line,x,y)}
function switchView(v){cancelConnection();closeContextMenu();$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.view===v));$('#editorView').classList.toggle('active',v==='editor');$('#playView').classList.toggle('active',v==='play');$('#studioView').classList.toggle('active',v==='studio');if(v==='studio'&&window.renderStudio)window.renderStudio();if(v==='play'){playHistory=[];const incoming=new Set(nodes.flatMap(n=>n.choices.map(c=>c.target).filter(Boolean)));playCurrent=nodes.find(n=>!incoming.has(n.id))||nodes[0]||null;renderPlay()}}
function renderPlay(){$('#testEnding').hidden=playCurrent?.type!=='ending';const endings=nodes.filter(n=>n.type==='ending').length;$('#playSceneCount').textContent=nodes.filter(n=>n.type==='scene').length;$('#playEndingCount').textContent=endings;const card=$('#storyCard');if(!playCurrent){card.innerHTML='<div class="story-card-content"><h2>No story yet</h2><p>Go to Story Map and add a node to start playtesting.</p></div>';$('#playProgress').textContent='No nodes';$('#pathLabel').textContent='Your path: —';$('#backPlay').disabled=!playHistory.length;return}const n=playCurrent;let options=[];let autoNext=null;if(n.type==='scene'){const next=(n.choices||[]).map(c=>({edge:c,node:nodeById(c.target)})).filter(x=>x.node);const choiceNodes=next.filter(x=>x.node.type==='choice');if(choiceNodes.length){options=choiceNodes.map(x=>({id:x.node.id,label:x.node.title||'Choose',description:x.node.text||'',target:x.node.choices[0]?.target,choiceNode:x.node}));}else if(next.length===1&&next[0].node.type==='scene'){autoNext=next[0].node;}else if(next.length){options=next.map(x=>({id:x.edge.id,label:x.node.title||'Continue',description:'',target:x.node.id}))}}else if(n.type==='choice'){const target=n.choices[0]?.target;if(target)autoNext=nodeById(target)}
 $('#playProgress').textContent=`Step ${playHistory.filter(node=>node.type!=='choice').length+1} · ${n.type==='ending'?'Ending':n.type==='choice'?'Choice':'Scene'}`;$('#pathLabel').textContent='Your path: '+[...playHistory.map(x=>x.title),n.title].join(' → ');$('#backPlay').disabled=!playHistory.length;card.innerHTML=`${n.image?`<img class="story-card-image" style="object-position:${cropPosition(n)}" src="${n.image}" alt="Story illustration">`:''}<div class="story-card-content"><div class="story-card-kicker">${n.type.toUpperCase()}</div><h2>${escapeHtml(n.title||'Untitled')}</h2><p>${escapeHtml(n.text||'')}</p>${n.type==='ending'?'<div class="ending-banner">You reached an ending. Keep it, or customize it below.</div>':''}${options.length?'<h3 class="play-choice-heading">What do you do?</h3>':''}<div class="play-choices" id="playChoices"></div>${autoNext&&n.type!=='ending'?'<button class="button primary" id="goNext">Continue</button>':''}</div>`;const holder=$('#playChoices');if(options.length)options.forEach(o=>{const b=document.createElement('button');b.className='play-choice';b.innerHTML=`<span><strong>${escapeHtml(o.label)}</strong>${o.description?`<small>${escapeHtml(o.description)}</small>`:''}</span><span>→</span>`;b.onclick=()=>{const target=nodeById(o.target);if(!target){toast('Connect this Choice to a destination in Story Map.');return}playHistory.push(n);if(o.choiceNode)playHistory.push(o.choiceNode);playCurrent=target;renderPlay()};holder.appendChild(b)});if(autoNext&&n.type!=='ending')$('#goNext').onclick=()=>{playHistory.push(n);playCurrent=autoNext;renderPlay()};if(n.type==='scene'&&!options.length&&!autoNext)holder.innerHTML='<p style="font-size:11px;color:#a06b63">Connect this Scene to one or more Choice nodes, or connect it directly to the next Scene.</p>';if(n.type==='choice'&&!autoNext)holder.innerHTML='<p style="font-size:11px;color:#a06b63">Connect this Choice to the next Scene or Ending in Story Map.</p>'}


function snapshot(){return JSON.stringify({nodes,layoutFrame})}function pushUndo(){if(isRestoring)return;undoStack.push(snapshot());if(undoStack.length>80)undoStack.shift();redoStack=[]}function restoreSnapshot(raw){isRestoring=true;try{const data=JSON.parse(raw);nodes=Array.isArray(data)?data:data.nodes||[];layoutFrame=Array.isArray(data)?null:data.layoutFrame||null;selectedId=null;selectedNodes.clear();selectedEdges.clear();connectFrom=null;render();renderInspector()}finally{isRestoring=false}}function undo(){if(!undoStack.length){toast('Nothing to undo.');return}redoStack.push(snapshot());restoreSnapshot(undoStack.pop());toast('Undo.')}function redo(){if(!redoStack.length){toast('Nothing to redo.');return}undoStack.push(snapshot());restoreSnapshot(redoStack.pop());toast('Redo.')}function copySelected(){const chosen=nodes.filter(n=>selectedNodes.has(n.id));if(!chosen.length){toast('Select one or more nodes to copy.');return}clipboard=JSON.parse(JSON.stringify(chosen));toast('Nodes copied.')}function pasteSelected(){if(!clipboard?.length){toast('Copy nodes first.');return}pushUndo();const ids=new Map(clipboard.map(n=>[n.id,uid()]));const copies=clipboard.map((old,i)=>({...JSON.parse(JSON.stringify(old)),id:ids.get(old.id),x:old.x+36,y:old.y+36,choices:(old.choices||[]).map(c=>({...c,id:uid('c'),target:ids.get(c.target)||c.target}))}));nodes.push(...copies);selectedNodes=new Set(copies.map(n=>n.id));selectedEdges.clear();selectedId=copies[0]?.id||null;render();renderInspector();toast('Nodes pasted.');}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2200)}
const stage=$('#canvasStage'),viewport=$('#canvasViewport');
viewport.addEventListener('pointerdown',e=>{if(e.button!==0)return;if(e.target.closest('.node-wrap')||e.target.closest('.edge-path')||e.target.closest('button'))return;const p=point(e);if(!e.shiftKey&&!e.metaKey&&!e.ctrlKey){selectedNodes.clear();selectedEdges.clear();selectedId=null}marquee={x:p.x,y:p.y,additive:e.shiftKey||e.metaKey||e.ctrlKey,baseNodes:new Set(selectedNodes),baseEdges:new Set(selectedEdges)};const box=document.createElement('div');box.id='selectionBox';box.className='selection-box';box.style.left=p.x+'px';box.style.top=p.y+'px';stage.appendChild(box);renderInspector();viewport.setPointerCapture(e.pointerId)});
window.addEventListener('pointermove',e=>{if(dragState?.kind==='connection'){updateConnection(e);return}if(dragState?.kind==='nodes'){const dx=(e.clientX-dragState.startX)/zoom,dy=(e.clientY-dragState.startY)/zoom;if(Math.abs(dx)+Math.abs(dy)>2)dragState.moved=true;dragState.positions.forEach((pos,id)=>{const n=nodeById(id);if(n){n.x=Math.max(0,pos.x+dx);n.y=Math.max(0,pos.y+dy)}});render();return}if(marquee){const p=point(e),x=Math.min(p.x,marquee.x),y=Math.min(p.y,marquee.y),w=Math.abs(p.x-marquee.x),h=Math.abs(p.y-marquee.y),box=$('#selectionBox');if(box){box.style.left=x+'px';box.style.top=y+'px';box.style.width=w+'px';box.style.height=h+'px'}if(w>3||h>3){selectedNodes=new Set(marquee.baseNodes);selectedEdges=new Set(marquee.baseEdges);nodes.forEach(n=>{const s=nodeSize(n);if(n.x+s.w>=x&&n.x<=x+w&&n.y+s.h>=y&&n.y<=y+h)selectedNodes.add(n.id)});nodes.forEach(n=>n.choices.forEach(c=>{const t=nodeById(c.target);if(!t)return;const sx=n.x+226,sy=n.y+80,tx=t.x,ty=t.y+55;if(Math.max(sx,tx)>=x&&Math.min(sx,tx)<=x+w&&Math.max(sy,ty)>=y&&Math.min(sy,ty)<=y+h)selectedEdges.add(c.id)}));renderSelectionClasses()}}});
window.addEventListener('pointerup',e=>{if(dragState?.kind==='connection'){finishConnection(e);return}if(dragState){dragState=null;save();return}if(marquee){$('#selectionBox')?.remove();marquee=null;render();renderInspector()}});
function renderSelectionClasses(){$$('.node-wrap').forEach(el=>el.classList.toggle('selected',selectedNodes.has(el.dataset.id)));$$('.edge-path').forEach(el=>el.classList.toggle('selected-edge',selectedEdges.has(el.dataset.edge)));updateSelectionToolbar()}
window.addEventListener('keydown',e=>{if($('#mapHelp')?.open)return;if(!$('#editorView').classList.contains('active'))return;const typing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);const mod=e.metaKey||e.ctrlKey;if(mod&&e.key.toLowerCase()==='z'&&!typing){e.preventDefault();e.shiftKey?redo():undo();return}if(mod&&e.key.toLowerCase()==='y'&&!typing){e.preventDefault();redo();return}if(mod&&e.key.toLowerCase()==='c'&&!typing){e.preventDefault();copySelected();return}if(mod&&e.key.toLowerCase()==='v'&&!typing){e.preventDefault();pasteSelected();return}if(typing)return;if(e.key==='Delete'||e.key==='Backspace'){if(selectedNodes.size||selectedEdges.size){e.preventDefault();deleteSelected()}}if(e.key==='Escape'){connectFrom=null;selectedNodes.clear();selectedEdges.clear();selectedId=null;render();renderInspector()}});
$('#addNode').onclick=()=>addNode('scene');$('#emptyAdd').onclick=()=>addNode('scene');$('#autoLayout').onclick=autoArrange;$('#exportPng').onclick=exportPng;$('#deleteSelection').onclick=deleteSelected;$('#resetDemo').onclick=()=>{if(!nodes.length||confirm('Load the sample story? This will replace the story currently on your canvas.')){pushUndo();nodes=sample();layoutFrame=null;selectedId=null;selectedNodes.clear();selectedEdges.clear();connectFrom=null;save();render();renderInspector();toast('Sample story loaded.')}};$('#zoomIn').onclick=()=>{zoom=Math.min(1.5,zoom+.1);render()};$('#zoomOut').onclick=()=>{zoom=Math.max(.5,zoom-.1);render()};$('#fitCanvas').onclick=fitGraph;$('#exportJson').onclick=()=>{if($('#studioView').classList.contains('active')){downloadJson({name:'Narrative Lab Ending Tests',...studioState},'narrative-lab-ending-tests.json')}else submitExport('story',JSON.stringify({name:'Narrative Lab Story',nodes,layoutFrame,lineStyle,scriptWorkspace:window.getScriptWorkspaceData?.()},null,2))};$$('.tab').forEach(b=>b.onclick=()=>switchView(b.dataset.view));$('#restartPlay').onclick=()=>{playHistory=[];const incoming=new Set(nodes.flatMap(n=>n.choices.map(c=>c.target).filter(Boolean)));playCurrent=nodes.find(n=>!incoming.has(n.id))||nodes[0]||null;renderPlay()};$('#backPlay').onclick=()=>{if(playHistory.length){playCurrent=playHistory.pop();if(playCurrent?.type==='choice'&&playHistory.length)playCurrent=playHistory.pop();renderPlay()}};
$('#nodeSearch').addEventListener('input',updateSearchResults);$('#nodeSearch').addEventListener('focus',updateSearchResults);$('#searchType').addEventListener('change',updateSearchResults);window.addEventListener('keydown',e=>{if($('#mapHelp')?.open)return;if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#nodeSearch').focus();$('#nodeSearch').select();updateSearchResults()}else if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){e.preventDefault();$('#nodeSearch').focus()}else if(e.key==='Escape'&&document.activeElement===$('#nodeSearch')){$('#nodeSearch').value='';updateSearchResults();$('#nodeSearch').blur()}});load();render();renderInspector();renderScript();

$('#openMapHelp').onclick=()=>$('#mapHelp').showModal();
$('#closeMapHelp').onclick=()=>$('#mapHelp').close();
$('#mapHelp').addEventListener('click',event=>{if(event.target!==event.currentTarget)return;const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.currentTarget.close()});
$('#resetDemo').addEventListener('click',()=>$('#mapHelp').close());

let contextPosition = null;
function closeContextMenu() {
  $('#canvasContextMenu').hidden = true;
}
viewport.addEventListener('contextmenu', event => {
  event.preventDefault();
  cancelConnection();
  dragState = null;
  if (marquee) { $('#selectionBox')?.remove(); marquee = null; }
  contextPosition = point(event);
  const menu = $('#canvasContextMenu');
  menu.hidden = false;
  menu.style.left = Math.max(8, Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8)) + 'px';
  menu.querySelector('button').focus();
});
$$('#canvasContextMenu [data-add-type]').forEach(button => {
  button.onclick = () => {
    addNode(button.dataset.addType, contextPosition);
    closeContextMenu();
    $('#nodeTitle')?.focus();
  };
});
$('#canvasContextMenu').addEventListener('keydown', event => {
  const items = [...event.currentTarget.querySelectorAll('button')];
  const current = items.indexOf(document.activeElement);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    items[(current + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  }
  if (event.key === 'Tab') closeContextMenu();
});
window.addEventListener('pointerdown', event => {
  if (!event.target.closest('#canvasContextMenu')) closeContextMenu();
});
window.addEventListener('resize', closeContextMenu);
viewport.addEventListener('scroll', closeContextMenu);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeContextMenu(); cancelConnection(); }
});
function startConnection(event, sourceId) {
  if (event.button !== 0 || nodeById(sourceId)?.type === 'ending') return;
  event.preventDefault(); event.stopPropagation();
  closeContextMenu();
  selectedId = sourceId; selectedNodes = new Set([sourceId]); selectedEdges.clear();
  renderSelectionClasses(); renderInspector();
  dragState = { kind: 'connection', sourceId, pointerId: event.pointerId };
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add('is-connecting');
  const preview = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  preview.id = 'connectionPreview';
  preview.setAttribute('class', 'connection-preview');
  $('#connections').append(preview);
  updateConnection(event);
}
function connectionTarget(event) {
  const bounds = viewport.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) return null;
  const card = document.elementFromPoint(event.clientX, event.clientY)?.closest('.node-wrap');
  return card && card.dataset.id !== dragState?.sourceId ? card : null;
}
function updateConnection(event) {
  if (dragState?.kind !== 'connection' || event.pointerId !== dragState.pointerId) return;
  const source = nodeById(dragState.sourceId);
  const sourceElement = $$('.node-wrap').find(card => card.dataset.id === dragState.sourceId);
  if (!source || !sourceElement) { cancelConnection(); return; }
  const target = connectionTarget(event);
  $$('.node-wrap').forEach(card => card.classList.toggle('connection-target', card === target));
  const start = { x: source.x + sourceElement.offsetWidth, y: source.y + sourceElement.offsetHeight / 2 };
  const targetNode = target ? nodeById(target.dataset.id) : null;
  const end = targetNode ? { x: targetNode.x, y: targetNode.y + target.offsetHeight / 2 } : point(event);
  const bend = Math.max(48, Math.abs(end.x - start.x) * .45);
  $('#connectionPreview')?.setAttribute('d',basicConnection(start.x,start.y,end.x,end.y));
}
function cancelConnection() {
  if (dragState?.kind !== 'connection') return;
  const pointerId = dragState.pointerId;
  dragState = null;
  $('#connectionPreview')?.remove();
  viewport.classList.remove('is-connecting');
  $$('.connection-target').forEach(card => card.classList.remove('connection-target'));
  if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
}
function finishConnection(event) {
  if (event.pointerId !== dragState?.pointerId) return;
  const from = dragState.sourceId;
  const target = connectionTarget(event);
  cancelConnection();
  if (!target) return;
  connectNodes(from, target.dataset.id);
  render(); renderInspector();
  toast('Nodes connected.');
}
window.addEventListener('pointercancel', cancelConnection);
viewport.addEventListener('lostpointercapture', cancelConnection);
window.addEventListener('blur', () => { cancelConnection(); closeContextMenu(); });

function cropValue(n,axis){const v=Number(n.imageCrop?.[axis]??50);return Number.isFinite(v)?Math.max(0,Math.min(100,v)):50}
function cropPosition(n){return `${cropValue(n,'x')}% ${cropValue(n,'y')}%`}

function submitExport(kind,payload,exportBackground='#ffffff'){
 $('#exportDialog')?.remove();
 const dialog=document.createElement('dialog');dialog.id='exportDialog';dialog.className='export-dialog';
 const name=kind==='png'?'narrative-lab-story-map.png':kind==='tests'?'narrative-lab-ending-tests.json':'narrative-lab-story.json';
 dialog.innerHTML=`<header><h2>Export ${kind==='png'?'PNG':'JSON'}</h2><button class="button ghost" data-close aria-label="Close export">×</button></header><p>${escapeHtml(name)}</p><form method="POST" action="/api/export"><input type="hidden" name="kind"><input type="hidden" name="payload"><button class="button primary" type="submit">Download file</button> <button class="button ghost" type="submit" formtarget="_blank">Open download separately</button></form><p class="export-note">If the embedded preview blocks downloading, try Open download separately or use the backup below.</p><details><summary>${kind==='png'?'Image preview · right-click to save':'JSON backup · copy and save as .json'}</summary><div class="export-backup"></div></details>`;
 if(kind==='png'){
 const controls=document.createElement('div');controls.className='export-background';controls.innerHTML='<label for="exportBackground">PNG background</label><select id="exportBackground"><option value="#ffffff">White</option><option value="transparent">Transparent</option><option value="custom">Custom color</option></select><input type="color" id="exportCustomColor" aria-label="PNG background color" value="#ffffff">';dialog.querySelector('form').before(controls);
 const select=controls.querySelector('select'),color=controls.querySelector('input');select.value=['#ffffff','transparent'].includes(exportBackground)?exportBackground:'custom';color.value=/^#[0-9a-f]{6}$/i.test(exportBackground)?exportBackground:'#ffffff';color.hidden=select.value!=='custom';select.onchange=()=>{color.hidden=select.value!=='custom';exportPng(select.value==='custom'?color.value:select.value)};color.onchange=()=>exportPng(color.value);
 }
 dialog.querySelector('[name=kind]').value=kind;dialog.querySelector('[name=payload]').value=payload;
 const holder=dialog.querySelector('.export-backup');
 if(kind==='png'){const img=new Image();img.src='data:image/png;base64,'+payload;img.alt='Exported story map';holder.append(img);dialog.querySelector('details').open=true}
 else{const text=document.createElement('textarea');text.readOnly=true;text.value=payload;text.setAttribute('aria-label','JSON backup');const select=document.createElement('button');select.className='button ghost';select.textContent='Select all JSON';select.onclick=()=>{text.focus();text.select()};holder.append(select,text)}
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}

// Canvas appearance is separate from PNG background.
let canvasColor='#f3f0ec';try{const saved=localStorage.getItem('narrativeLabCanvasColor');if(/^#[0-9a-f]{6}$/i.test(saved))canvasColor=saved}catch{}
viewport.style.backgroundColor=canvasColor;$('#customBackground').value=canvasColor;
$('#customBackground').oninput=e=>{viewport.style.backgroundColor=e.target.value;try{localStorage.setItem('narrativeLabCanvasColor',e.target.value)}catch{}};
$('#sampleMap').onclick=()=>$('#resetDemo').click();
$('#returnToMap').onclick=()=>switchView('editor');

function layoutBounds(){
 const sizes=nodes.map(n=>{const el=$('#nodesLayer').querySelector(`[data-id="${CSS.escape(n.id)}"]`);return {x:n.x,y:n.y,w:el?.offsetWidth||226,h:el?.offsetHeight||nodeSize(n).h}});
 let w=Math.max(300,...sizes.map(r=>r.x+r.w+48)),h=Math.max(200,...sizes.map(r=>r.y+r.h+92));
 if(layoutFrame){const ratio=layoutFrame.width/layoutFrame.height;if(w/h<ratio)w=h*ratio;else h=w/ratio}return {w:Math.ceil(w),h:Math.ceil(h)};
}
function updateCanvasExtent(){
 const b=layoutBounds(),w=Math.max(1800,b.w),h=Math.max(1150,b.h),stage=$('#canvasStage'),svg=$('#connections');stage.style.width=w+'px';stage.style.height=h+'px';svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('width',w);svg.setAttribute('height',h);svg.style.width=w+'px';svg.style.height=h+'px';svg.setAttribute('preserveAspectRatio','none');
 let frame=$('#layoutFrameGuide');if(!frame){frame=document.createElement('div');frame.id='layoutFrameGuide';stage.prepend(frame)}frame.hidden=!layoutFrame;frame.style.width=b.w+'px';frame.style.height=b.h+'px';frame.textContent=layoutFrame?`${layoutFrame.width} × ${layoutFrame.height} · export frame`:'';
}
function fitGraph(){const b=layoutBounds();zoom=Math.max(.08,Math.min(1,(viewport.clientWidth-30)/b.w,(viewport.clientHeight-30)/b.h));render();viewport.scrollTo(0,0)}
function roundedRoute(points,radius=18){
 let d=`M ${points[0][0]} ${points[0][1]}`;
 for(let i=1;i<points.length-1;i++){
  const [ax,ay]=points[i-1],[x,y]=points[i],[bx,by]=points[i+1],a=Math.hypot(x-ax,y-ay),b=Math.hypot(bx-x,by-y),r=Math.min(radius,a/2,b/2);
  if(!a||!b)continue;
  const p=[x-(x-ax)*r/a,y-(y-ay)*r/a],q=[x+(bx-x)*r/b,y+(by-y)*r/b];
  d+=` L ${p[0]} ${p[1]} Q ${x} ${y} ${q[0]} ${q[1]}`;
 }const last=points[points.length-1];return d+` L ${last[0]} ${last[1]}`;
}
function basicConnection(x1,y1,x2,y2){
 const dx=Math.max(48,Math.abs(x2-x1)*.45);
 if(lineStyle==='curved')return `M ${x1} ${y1} C ${x1+dx} ${y1}, ${x2-dx} ${y2}, ${x2} ${y2}`;
 const mid=(x1+x2)/2;return `M ${x1} ${y1} L ${mid} ${y1} L ${mid} ${y2} L ${x2} ${y2}`;
}
function sameNodeRow(n,t){
 const source=$('#nodesLayer').querySelector(`[data-id="${CSS.escape(n.id)}"]`),target=$('#nodesLayer').querySelector(`[data-id="${CSS.escape(t.id)}"]`);
 const ah=source?.offsetHeight||nodeSize(n).h,bh=target?.offsetHeight||nodeSize(t).h;
 const overlap=Math.min(n.y+ah,t.y+bh)-Math.max(n.y,t.y);
 return Math.abs(n.y-t.y)<=12||overlap>=Math.min(ah,bh)*.6;
}
function arrangedEdge(n,t,x1,y1,x2,y2,dx){
 if(lineStyle==='orthogonal'&&x2>x1&&sameNodeRow(n,t))return `M ${x1} ${y1} L ${x2} ${y2}`;
 if(x2>x1&&(!layoutFrame||n.layoutBand===t.layoutBand))return basicConnection(x1,y1,x2,y2);
 const band=layoutFrame&&Number.isFinite(n.layoutBand)?nodes.filter(a=>a.layoutBand===n.layoutBand):[n,t];
 const bottom=Math.max(...band.map(a=>{const el=$('#nodesLayer').querySelector(`[data-id="${CSS.escape(a.id)}"]`);return a.y+(el?.offsetHeight||nodeSize(a).h)}));
 const lane=bottom+30+(nodes.indexOf(n)%4)*8,points=[[x1,y1],[x1+24,y1],[x1+24,lane],[Math.max(12,x2-24),lane],[Math.max(12,x2-24),y2],[x2,y2]];
 return lineStyle==='curved'?roundedRoute(points):points.map((p,i)=>`${i?'L':'M'} ${p[0]} ${p[1]}`).join(' ');
}

function autoArrange(){
 if(!nodes.length){toast('Add a node first.');return}
 $('#arrangeDialog')?.remove();const d=document.createElement('dialog');d.id='arrangeDialog';d.className='arrange-dialog';
 d.innerHTML='<header><h2>Auto arrange</h2><button class="button ghost" data-close aria-label="Close arrange">×</button></header><label for="arrangeMode">Layout</label><select id="arrangeMode"><option value="horizontal">Horizontal flow</option><option value="wide" selected>Fit 16:9 · 1920 × 1080</option><option value="portrait">Fit 3:4 · 1200 × 1600</option><option value="square">Fit square · 1600 × 1600</option><option value="custom">Custom size</option></select><div class="arrange-size" hidden><label>Width (px)<input id="arrangeWidth" type="number" min="320" max="8000" step="1" value="1920"></label><label>Height (px)<input id="arrangeHeight" type="number" min="320" max="8000" step="1" value="1080"></label></div><p id="arrangeInfo">Long paths wrap into rows. The PNG uses this exact size; more nodes mean smaller text in the exported image.</p><footer><button class="button ghost" data-cancel>Cancel</button><button class="button primary" id="applyArrange">Arrange</button></footer>';
 const mode=d.querySelector('select');mode.onchange=()=>{d.querySelector('.arrange-size').hidden=mode.value!=='custom';d.querySelector('#arrangeInfo').textContent=mode.value==='horizontal'?'Expand the graph from left to right. PNG follows the full graph bounds.':'Long paths wrap into rows. The PNG uses this exact size; more nodes mean smaller text in the exported image.'};
 d.querySelector('[data-close]').onclick=d.querySelector('[data-cancel]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());
 d.querySelector('#applyArrange').onclick=()=>{if(mode.value==='horizontal'){autoArrangeLinear();d.close();fitGraph();return}const preset={wide:[1920,1080],portrait:[1200,1600],square:[1600,1600]},size=preset[mode.value]||[+d.querySelector('#arrangeWidth').value,+d.querySelector('#arrangeHeight').value];if(size.some(v=>!Number.isInteger(v)||v<320||v>8000)){d.querySelector('#arrangeInfo').textContent='Enter whole numbers between 320 and 8000 pixels.';return}arrangeWithinFrame(...size);d.close()};document.body.append(d);d.showModal();
}
function arrangeWithinFrame(width,height){
 pushUndo();render();const sizes=new Map(nodes.map(n=>{const el=$('#nodesLayer').querySelector(`[data-id="${CSS.escape(n.id)}"]`);return [n.id,Math.max(100,el?.offsetHeight||nodeSize(n).h)]}));
 const byId=new Map(nodes.map(n=>[n.id,n])),incoming=new Map(nodes.map(n=>[n.id,0])),rank=new Map(nodes.map(n=>[n.id,0]));
 for(const n of nodes)for(const c of n.choices||[])if(byId.has(c.target)&&c.target!==n.id)incoming.set(c.target,incoming.get(c.target)+1);
 const queue=nodes.filter(n=>incoming.get(n.id)===0),seen=new Set();
 for(let i=0;i<queue.length;i++){const n=queue[i];seen.add(n.id);for(const c of n.choices||[]){if(!byId.has(c.target)||c.target===n.id)continue;rank.set(c.target,Math.max(rank.get(c.target),rank.get(n.id)+1));incoming.set(c.target,incoming.get(c.target)-1);if(incoming.get(c.target)===0)queue.push(byId.get(c.target))}}
 // Cycles and disconnected components remain finite and keep every node visible.
 let tail=Math.max(0,...rank.values());for(const n of nodes)if(!seen.has(n.id))rank.set(n.id,tail++);
 const layers=[];for(const n of nodes){const i=rank.get(n.id);(layers[i]||=[]).push(n)}const groups=layers.filter(Boolean);
 let best=null;for(let cols=1;cols<=Math.min(groups.length,24);cols++){
  const bands=[];for(let i=0;i<groups.length;i+=cols)bands.push(groups.slice(i,i+cols));const heights=bands.map(b=>Math.max(...b.map(g=>g.reduce((sum,n)=>sum+sizes.get(n.id),0)+(g.length-1)*48)));
  const w=96+cols*226+(cols-1)*100,h=96+heights.reduce((a,b)=>a+b,0)+(bands.length-1)*130;
  const target=width/height,padArea=Math.max(w,h*target)*Math.max(h,w/target),score=padArea*(1+.1*Math.abs(Math.log((w/h)/target)));
  if(!best||score<best.score)best={cols,bands,heights,score};
 }
 let y=48;best.bands.forEach((band,bi)=>{band.forEach((group,col)=>{let ny=y;group.forEach(n=>{n.x=48+col*326;n.y=ny;n.layoutBand=bi;ny+=sizes.get(n.id)+48})});y+=best.heights[bi]+130});layoutFrame={width,height};render();renderInspector();fitGraph();toast(`Arranged for ${width} × ${height}. Undo is available.`);
}

$('#lineStyle').value=lineStyle;$('#lineStyle').onchange=e=>{lineStyle=e.target.value;try{localStorage.setItem('narrativeLabLineStyle',lineStyle)}catch{}render()};
