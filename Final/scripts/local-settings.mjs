import {readFile,writeFile,lstat} from 'node:fs/promises';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function localSettings(request){
 const url=new URL(request.url);if(!['localhost','127.0.0.1'].includes(url.hostname))return reply({error:'Use localhost.'},403);
 if(request.method==='GET')return reply({configured:Boolean(process.env.OPENAI_API_KEY),model:process.env.OPENAI_MODEL||'gpt-6-luna'});
 if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return reply({error:'Invalid local request.'},403);
 if(url.pathname.endsWith('/test')){if(!process.env.OPENAI_API_KEY)return reply({error:'Save your API key first.'},400);try{const r=await fetch('https://api.openai.com/v1/models',{headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`},signal:AbortSignal.timeout(20000)});if(!r.ok)return reply({error:r.status===401?'The key was rejected. Check your key.':'Connection failed. Check API account and key permissions.'},400);const d=await r.json();return reply({ok:true,modelAvailable:(d.data||[]).some(m=>m.id===process.env.OPENAI_MODEL)})}catch{return reply({error:'Could not reach OpenAI. Check your network.'},502)}}
 try{const raw=await request.text();if(raw.length>5000)return reply({error:'Request too large.'},400);const {key,model}=JSON.parse(raw);
 if(typeof key!=='string'||!/^sk-[A-Za-z0-9_-]{10,}$/.test(key))return reply({error:'Paste the complete key beginning with sk-.'},400);
 if(typeof model!=='string'||!/^[-a-zA-Z0-9._:]{1,100}$/.test(model))return reply({error:'Enter a valid model name.'},400);
 const path=new URL('../.env',import.meta.url);let text='';try{if((await lstat(path)).isSymbolicLink())return reply({error:'Cannot save to a linked .env file.'},400);text=await readFile(path,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
 text=text.split(/\r?\n/).filter(line=>!/^\s*(?:export\s+)?OPENAI_(API_KEY|MODEL)\s*=/.test(line)).join('\n').trim();
 await writeFile(path,(text?text+'\n':'')+`OPENAI_API_KEY=${key}\nOPENAI_MODEL=${model}\n`,{mode:0o600});process.env.OPENAI_API_KEY=key;process.env.OPENAI_MODEL=model;return reply({ok:true,configured:true,model});
 }catch{return reply({error:'Could not save. Check project folder permissions.'},500)}
}
