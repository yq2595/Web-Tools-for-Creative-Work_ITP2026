import { readFile } from 'node:fs/promises';
if(Number(process.versions.node.split('.')[0])<20){console.error('Use Node.js 20 or later.');process.exit(1)}
try{
 const text=await readFile(new URL('../.env',import.meta.url),'utf8');
 for(const line of text.split(/\r?\n/)){
  const match=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if(!match||line.trim().startsWith('#'))continue;
  let value=match[2];
  if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);else value=value.replace(/\s+#.*$/,'').trim();
  if(process.env[match[1]]===undefined)process.env[match[1]]=value;
 }
}catch(error){if(error.code!=='ENOENT')throw error}
process.env.PORT ||= '3000';
await import('./dev.mjs');
