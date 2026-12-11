const q=s=>document.querySelector(s),panel=q('#scriptWorkspace'),editor=q('#scriptEditor'),splitter=q('#scriptSplitter');
const STORAGE_KEY='narrativeLabScriptWorkspace_v1';
let state={text:'',name:'',width:360,zoom:1,open:false},saveTimer,busy=false;
try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY));if(saved&&typeof saved.text==='string')state={...state,...saved}}catch{}
state.width=Math.max(240,Math.min(720,Number(state.width)||360));state.zoom=Math.max(.6,Math.min(2.4,Number(state.zoom)||1));state.open=Boolean(state.open);
function message(text){q('#scriptMessage').textContent=text}
function save(){clearTimeout(saveTimer);state.text=editor.value;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));q('#scriptSaveStatus').textContent='Saved on this browser'}catch{q('#scriptSaveStatus').textContent='Storage full · export JSON to keep your script'}}
function show(open){state.open=open;panel.hidden=splitter.hidden=!open;q('#openScriptWorkspace').setAttribute('aria-expanded',String(open));q('#editorView').classList.toggle('has-script-workspace',open);save()}
function setWidth(width){state.width=Math.max(240,Math.min(720,window.innerWidth-660,width));panel.style.width=state.width+'px';splitter.setAttribute('aria-valuenow',Math.round(state.width));save()}
function setZoom(value){state.zoom=Math.max(.6,Math.min(2.4,value));editor.style.fontSize=16*state.zoom+'px';q('#scriptZoomReset').textContent=Math.round(state.zoom*100)+'%';save()}
editor.value=state.text;q('#scriptFileName').textContent=state.name||'Untitled script';panel.style.width=state.width+'px';splitter.setAttribute('aria-valuenow',Math.round(state.width));editor.style.fontSize=16*state.zoom+'px';q('#scriptZoomReset').textContent=Math.round(state.zoom*100)+'%';panel.hidden=splitter.hidden=!state.open;q('#openScriptWorkspace').setAttribute('aria-expanded',String(state.open));q('#editorView').classList.toggle('has-script-workspace',state.open);
q('#openScriptWorkspace').onclick=()=>{show(!state.open);if(state.open)editor.focus()};q('#collapseScript').onclick=()=>show(false);
editor.oninput=()=>{q('#scriptSaveStatus').textContent='Saving…';clearTimeout(saveTimer);saveTimer=setTimeout(save,300)};
q('#clearScript').onclick=()=>{if(editor.value&&!confirm('Clear the script text and file name? Your story map will be kept.'))return;editor.value='';state.name='';q('#scriptFileName').textContent='Untitled script';message('');save()};
q('#scriptZoomIn').onclick=()=>setZoom(state.zoom+.1);q('#scriptZoomOut').onclick=()=>setZoom(state.zoom-.1);q('#scriptZoomReset').onclick=()=>setZoom(1);
editor.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();setZoom(state.zoom*Math.exp(-e.deltaY*.004))}},{passive:false});
let resizing=null;splitter.onpointerdown=e=>{e.preventDefault();resizing={x:e.clientX,width:panel.offsetWidth};splitter.setPointerCapture(e.pointerId)};splitter.onpointermove=e=>{if(resizing)setWidth(resizing.width+e.clientX-resizing.x)};splitter.onpointerup=splitter.onpointercancel=()=>resizing=null;
splitter.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setWidth(panel.offsetWidth+(e.key==='ArrowRight'?24:-24))}};
const viewport=q('#canvasViewport');viewport.addEventListener('wheel',e=>{
 if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const r=viewport.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top,x=(viewport.scrollLeft+px)/zoom,y=(viewport.scrollTop+py)/zoom;
 zoom=Math.max(.08,Math.min(2.5,zoom*Math.exp(-e.deltaY*.004)));render();viewport.scrollLeft=x*zoom-px;viewport.scrollTop=y*zoom-py;
},{passive:false});viewport.title='Pinch or Ctrl/⌘ + scroll to zoom at the pointer';editor.title='Pinch or Ctrl/⌘ + scroll to change text size';
q('#uploadScript').onclick=()=>q('#scriptFileInput').click();
q('#scriptFileInput').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;message('Reading file…');
 try{
  if(file.size>20*1024*1024)throw new Error('Choose a file smaller than 20 MB.');
  let text='';const ext=file.name.split('.').pop().toLowerCase();
  if(['txt','md'].includes(ext))text=await file.text();
  else if(ext==='docx'){
   const zip=await window.JSZip.loadAsync(await file.arrayBuffer()),part=zip.file('word/document.xml');if(!part)throw new Error('This is not a valid .docx file.');
   const xml=await part.async('string');if(xml.length>4000000)throw new Error('This Word document is too large.');
   const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw new Error('Could not read the Word document.');
   text=[...doc.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n\n');
  }else if(ext==='pdf'){
   const pdfjs=await import('./vendor/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
   const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true});const pdf=await task.promise;
   try{if(pdf.numPages>200)throw new Error('Choose a PDF with 200 pages or fewer.');const pages=[];for(let i=1;i<=pdf.numPages;i++){message(`Reading PDF · page ${i} of ${pdf.numPages}`);const content=await(await pdf.getPage(i)).getTextContent();let lastY=null,line='';for(const item of content.items){if(!('str'in item))continue;const y=item.transform[5];if(lastY!==null&&Math.abs(y-lastY)>3)line+='\n';line+=item.str+(item.hasEOL?'\n':' ');lastY=y}pages.push(line.trim())}text=pages.join('\n\n')}finally{await pdf.destroy()}
  }else throw new Error('Use TXT, .docx, or PDF. Save older .doc files as .docx first.');
  text=text.replace(/\u0000/g,'').trim();if(!text)throw new Error('No editable text found. Scanned PDFs need OCR before importing.');if(text.length>500000)throw new Error('This script is too long. Import a section under 500,000 characters.');
  if(editor.value.trim()&&!confirm('Replace the text in Script Workspace with this file?')){message('Import cancelled.');return}
  editor.value=text;state.name=file.name;q('#scriptFileName').textContent=file.name;save();message('Text imported. Review formatting before creating a map.');
 }catch(error){message(error.message||'Could not read this file. Paste the text instead.')}finally{e.target.value=''}
};
window.getScriptWorkspaceData=()=>({text:editor.value,name:state.name});
window.addEventListener('script-workspace-import',e=>{if(typeof e.detail?.text!=='string')return;editor.value=e.detail.text.slice(0,500000);state.name=String(e.detail.name||'');q('#scriptFileName').textContent=state.name||'Untitled script';save()});
q('#createMapAI').onclick=async()=>{
 if(busy)return;const text=editor.value.trim();if(!text){message('Paste or import a script first.');editor.focus();return}if(text.length>60000){message('For AI mapping, use a section of up to 60,000 characters. Your full script is still saved.');return}
 save();busy=true;const button=q('#createMapAI');button.disabled=true;button.textContent='Reading script…';message('Finding scenes, choices, endings, and connections…');
 try{const response=await fetch('/api/story-map',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({script:text}),signal:AbortSignal.timeout(100000)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not create the map.');reviewMap(data.nodes);message('Draft ready. Review it before adding nodes.')}
 catch(error){message(error.name==='TimeoutError'?'The request timed out. Your script and story map are safe.':error.message)}finally{busy=false;button.disabled=false;button.textContent='Create map with AI'}
};
function reviewMap(draft){
 if(!Array.isArray(draft)||!draft.length)throw new Error('AI returned an empty map.');
 const dialog=document.createElement('dialog');dialog.className='script-map-review';dialog.innerHTML='<header><h2>Review AI story map</h2><button class="button ghost" data-close aria-label="Close AI map review">×</button></header><p>Check the interpretation of your script. No canvas nodes have changed.</p><div class="script-map-nodes"></div><footer><button class="button ghost" data-replace>Replace current map</button><button class="button primary" data-add>Add to canvas</button></footer>';
 const list=dialog.querySelector('.script-map-nodes');for(const n of draft){const card=document.createElement('article'),kind=document.createElement('small'),title=document.createElement('h3'),text=document.createElement('p'),links=document.createElement('small');kind.textContent=n.type;title.textContent=n.title;text.textContent=n.text;links.textContent='Connects to: '+(n.targets.map(id=>draft.find(x=>x.id===id)?.title||id).join(', ')||'End');card.append(kind,title,text,links);list.append(card)}
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
 function apply(replace){if(replace&&nodes.length&&!confirm('Replace the current map? You can undo this change.'))return;pushUndo();const ids=new Map(draft.map(n=>[n.id,uid('n')])),offset=replace?0:Math.max(0,...nodes.map(n=>n.y+nodeSize(n).h))+100;
 const incoming=draft.map((n,i)=>({id:ids.get(n.id),type:n.type,title:n.title,text:n.text,image:'',x:60+(i%4)*326,y:offset+60+Math.floor(i/4)*320,frameColor:colorPrefs[n.type],choices:n.targets.map(id=>({id:uid('c'),text:'Continue',target:ids.get(id),lineColor:colorPrefs.line}))}));nodes=replace?incoming:[...nodes,...incoming];layoutFrame=null;selectedId=null;selectedNodes.clear();selectedEdges.clear();render();renderInspector();renderScript();fitGraph();dialog.close();toast('Story map added. Review connections in Playtest.');}
 dialog.querySelector('[data-add]').onclick=()=>apply(false);dialog.querySelector('[data-replace]').onclick=()=>apply(true);document.body.append(dialog);dialog.showModal();
}
