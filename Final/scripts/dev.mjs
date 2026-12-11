import http from 'node:http';
import {localSettings} from './local-settings.mjs';
import { readFile } from 'node:fs/promises';
import { handleApi } from '../server.mjs';
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.txt':'text/plain'};
const server = http.createServer(async (req,res)=>{
 try {
  const url=new URL(req.url,'http://'+req.headers.host);
  if(url.pathname.startsWith('/api/')){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const request=new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
   const response=url.pathname.startsWith('/api/local-settings')?await localSettings(request):await handleApi(request,process.env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  const path=url.pathname==='/'?'index.html':url.pathname==='/settings'?'settings.html':url.pathname.slice(1);
  if(!['index.html','settings.html','settings.js','style.css','app.js','studio.css','studio.js','script-workspace.js','vendor/jszip.min.js','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','vendor/PDFJS-LICENSE.txt','vendor/JSZIP-LICENSE.txt'].includes(path)){res.writeHead(404);res.end('Not found');return;}
  const content=await readFile(new URL('../public/'+path,import.meta.url));res.writeHead(200,{'Content-Type':types[path.slice(path.lastIndexOf('.'))]});res.end(content);
 }catch(error){res.writeHead(500);res.end('Could not load this page.');}
 });
let port = Number(process.env.PORT) || 3000;
const firstPort = port;
server.on('error', error => {
 if (error.code === 'EADDRINUSE' && port < firstPort + 10) {
  console.log(`Port ${port} is in use. Trying ${port + 1}…`);
  port += 1; server.listen(port, '127.0.0.1');
 } else { console.error('Could not start Narrative Lab:', error.code || 'server error'); process.exitCode = 1; }
});
server.on('listening', () => {
 console.log(`Narrative Lab: http://localhost:${port}`);
 console.log(`API settings: http://localhost:${port}/settings`);
});
server.listen(port, '127.0.0.1');
