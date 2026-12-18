// Synthetic fixtures only. Local ephemeral HTTP server; no application or database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {spawn} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const esbuild = require('./frontend-runtime.cjs').dependency('esbuild');
const dir = process.env.FRONTEND_TEST_OUTPUT || root+'/var/codex-frontend-team/stage4-experience-interactions';
fs.mkdirSync(dir,{recursive:true});
const raw = 'Traceback (most recent call last):\n File "/srv/private/worker.py"\nSECRET_TOKEN=synthetic-secret\nunknown failure';
const job = {id:84,ticker:'MOCK',tradeDate:'2026-10-14',language:'Chinese',depth:1,status:'failed',errorMessage:raw,createdAt:'2026-10-14T00:00:00Z',updatedAt:'2026-10-14T00:00:00Z',reportCount:0};
async function build(before){
  return (await esbuild.build({stdin:{contents:`import React from 'react';import {SWRConfig} from 'swr';import {MarkdownRenderer} from './components/markdown-renderer';import {createRoot} from 'react-dom/client';import AnalysisClient from './app/(dashboard)/dashboard/analysis/analysis-client';import {ErrorPresentation} from './components/error-presentation';import {AnalysisUsage} from './components/analysis-usage';import {AnalysisProgress} from './components/analysis-progress';import {RecentlyDeletedJobs} from './components/recently-deleted-jobs';import {parseProgress,toolLabel,resultSummary} from '@/features/analysis/progress-events';import {presentError} from '@/features/analysis/error-presentation';window.presentError=presentError;window.parseProgress=parseProgress;window.toolLabel=toolLabel;window.resultSummary=resultSummary;window.fixture=${JSON.stringify(job)};const r=createRoot(document.getElementById('root'));window.showMarkdown=(content)=>r.render(<MarkdownRenderer content={content}/>);window.showPayload=(payload)=>r.render(<SWRConfig key={Date.now()} value={{provider:()=>new Map()}}><AnalysisClient initialPayload={payload}/></SWRConfig>);window.showAnalysis=()=>r.render(<AnalysisClient initialPayload={{credits:100,models:[],jobs:[window.fixture]}}/>);window.showProgress=(props)=>r.render(<AnalysisProgress {...props}/>);window.showDeleted=()=>r.render(<RecentlyDeletedJobs/>);window.showUsage=(props)=>r.render(<AnalysisUsage {...props}/>);window.showErrors=(values)=>r.render(<div>{values.map((error,i)=><ErrorPresentation key={i} error={error} jobId={84}/>)}</div>);r.render(<AnalysisClient initialPayload={{credits:100,models:[],jobs:[window.fixture]}}/>);`,resolveDir:root+'/apps/web',loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',tsconfig:root+'/apps/web/tsconfig.json',define:{'process.env':'{}'},plugins:[{name:'baseline-and-dynamic',setup(b){b.onLoad({filter:/analysis-client\.tsx$/},args=>before?{contents:fs.readFileSync(root+'/var/codex-frontend-team/stage4-experience-before/apps/web/app/(dashboard)/dashboard/analysis/analysis-client.tsx','utf8'),loader:'tsx'}:undefined);b.onLoad({filter:/(analysis-progress|recently-deleted-jobs)\.(tsx|ts)$/},args=>before?{contents:fs.readFileSync(root+'/var/codex-frontend-team/stage4-experience-before/'+path.relative(root,args.path),'utf8'),loader:args.path.endsWith('.tsx')?'tsx':'ts'}:undefined);b.onLoad({filter:/analysis-usage\.tsx$/},()=>before?{contents:fs.readFileSync(root+'/var/codex-frontend-team/stage4-experience-before/apps/web/components/analysis-usage.tsx','utf8'),loader:'tsx'}:undefined);b.onLoad({filter:/error-presentation\.tsx$/},args=>before?{contents:fs.readFileSync(root+'/var/codex-frontend-team/stage4-experience-before/'+path.relative(root,args.path),'utf8'),loader:'tsx'}:undefined);b.onResolve({filter:/^next\/dynamic$/},()=>({path:'dynamic',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`import React,{lazy,Suspense} from 'react';export default loader=>{const C=lazy(()=>loader().then(defaultExport=>({default:defaultExport})));return props=>React.createElement(Suspense,{fallback:null},React.createElement(C,props));}`,loader:'js',resolveDir:root+'/apps/web'}));}}]})).outputFiles[0].text;
}
(async()=>{
  const postcss=require('./frontend-runtime.cjs').dependency('postcss');
  const tw=require('./frontend-runtime.cjs').dependency('@tailwindcss/postcss');
  const css=(await postcss([tw({base:root+'/apps/web'})]).process(fs.readFileSync(root+'/apps/web/app/globals.css','utf8'),{from:root+'/apps/web/app/globals.css'})).css;
  let bundle=await build(false), fail=false, restoreFail=false, reportMode=true, race=false, empty=false, posts=0, deletes=0;
  const long='SyntheticLongText'.repeat(100);
  const report={id:1,reportKey:'final',title:'Synthetic report',content:'# Synthetic report\n\n'+long+'\n\n```json\n'+long+'\n```\n\n| A | B |\n| --- | --- |\n| '+long+' | value |',updatedAt:'2026-10-14T00:00:00Z'};
  const server=http.createServer((req,res)=>{
    if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(bundle);}
    else if(req.url==='/style.css'){res.setHeader('Content-Type','text/css');res.end(css);}
    else if(req.url.startsWith('/api/')){if(req.method==='GET'&&req.url==='/api/analysis/jobs'&&(race||empty)){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({credits:100,models:[],jobs:empty?[]:[{...job,ticker:'OLD'},{...job,id:85,ticker:'NEW'}]}));return;}if(req.method==='DELETE'){deletes++;res.setHeader('Content-Type','application/json');res.end('{}');return;}if(req.method==='POST'&&req.url==='/api/analysis/jobs'){posts++;setTimeout(()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({job}));},1200);return;}if(req.method==='POST'){assert.equal(req.url,'/api/analysis/jobs/84/restore');res.setHeader('Content-Type','application/json');res.statusCode=restoreFail?503:200;res.end(JSON.stringify(restoreFail?{error:raw}:{ok:true}));return;}assert.equal(req.method,'GET');if(race && /\/jobs\/(84|85)/.test(req.url)){const id=Number(req.url.match(/jobs\/(\d+)/)[1]);setTimeout(()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({job:{...job,id,ticker:id===84?'OLD':'NEW'},reports:[{...report,content:id===84?'OLD_CONTENT':('NEW_CONTENT\n\n'+'Synthetic line.\n\n'.repeat(100))}],report:{...report,content:id===84?'OLD_CONTENT':('NEW_CONTENT\n\n'+'Synthetic line.\n\n'.repeat(100))},calls:[]}));},id===84?650:60);return;}res.setHeader('Content-Type','application/json');if(fail){res.statusCode=503;res.end(JSON.stringify({error:raw}));return;}res.end(JSON.stringify(req.url==='/api/analysis/jobs/deleted'?{jobs:[{id:84,ticker:'MOCK',tradeDate:'2026-10-14',status:'completed',hiddenAt:'2026-10-14T00:00:00Z'}]}:req.url==='/api/analysis/jobs'?{credits:100,models:[],jobs:[job]}:{job,reports:reportMode?[report]:[],report:reportMode?report:undefined,calls:[]}));}
    else res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=spawn(require('./frontend-runtime.cjs').chromium(),['--headless','--no-sandbox','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+fs.mkdtempSync(dir+'/browser-profile-'),'about:blank'],{stdio:['ignore','ignore','pipe']});
  let socket;
  try{
    const wsURL=await new Promise((resolve,reject)=>{let stderr='';browser.stderr.on('data',x=>{stderr+=x;const m=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m)resolve(m[1]);});browser.on('exit',()=>reject(new Error('Chromium exited')));});
    socket=new WebSocket(wsURL);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
    let id=0;const pending=new Map(),errors=[];
    socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(JSON.stringify(m.params.args));});
    const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params,...(sessionId?{sessionId}:{})}));});
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const c=(m,p)=>call(m,p,sessionId);await c('Runtime.enable');await c('Page.enable');
    const evaluate=async expression=>(await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
    const pause=()=>new Promise(r=>setTimeout(r,900));
    const waitFor=async expression=>{const deadline=Date.now()+10000;while(Date.now()<deadline){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,50));}throw new Error('Fixture not ready: '+expression);};
    await c('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await c('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});await pause();
    const models=[{id:1,name:'MOCK Model',modelName:'MOCK',provider:'hidden',isDefault:true,quickEnabled:true,deepEnabled:true}];
    await evaluate(`window.showPayload(${JSON.stringify({credits:100,models,jobs:[job]})})`);await pause();
    await evaluate(`document.querySelector('[aria-controls="analysis-form"]').click()`);await pause();
    assert(await evaluate(`!document.getElementById('analysis-form').hidden`));
    await evaluate(`document.getElementById('ticker').value='';document.getElementById('ticker').dispatchEvent(new Event('invalid',{bubbles:true}))`);await pause();
    assert.equal(await evaluate(`document.getElementById('ticker').getAttribute('aria-describedby')`),'analysis-field-error');
    await evaluate(`const form=document.querySelector('form');form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));`);
    await new Promise(r=>setTimeout(r,100));const pendingShot=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(dir+'/after-pending.png',Buffer.from(pendingShot.data,'base64'));assert.equal(posts,1);assert(await evaluate(`document.body.innerText.includes('Queueing…')`));await new Promise(r=>setTimeout(r,1600));assert(await evaluate(`document.body.innerText.includes('Analysis queued.')`));
    race=true;
    await evaluate(`window.showPayload(${JSON.stringify({credits:100,models,jobs:[{...job,ticker:'OLD'},{...job,id:85,ticker:'NEW'}]})})`);
    await new Promise(r=>setTimeout(r,40));
    await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('NEW')&&b.hasAttribute('aria-pressed')).click()`);await pause();
    await waitFor(`document.querySelector('article')?.textContent.includes('NEW_CONTENT')`);assert(!await evaluate(`document.querySelector('article').textContent.includes('OLD_CONTENT')`));
    await evaluate(`document.querySelector('[aria-label="Increase text size"]').click()`);await pause();
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.report-prose')).fontSize`),'18px');
    assert.equal(await evaluate(`localStorage.getItem('stockdepth.readingSize')`),'18');
    await evaluate(`document.querySelector('[aria-label="Decrease text size"]').click()`);await pause();
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.report-prose')).fontSize`),'16px');
    await evaluate(`document.querySelector('article').scrollTop=100;document.querySelector('[aria-label="Enter report fullscreen"]').focus();document.querySelector('[aria-label="Enter report fullscreen"]').click()`);await pause();
    const fullShot=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(dir+'/after-fullscreen.png',Buffer.from(fullShot.data,'base64'));assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')`),'Exit report fullscreen');
    await evaluate(`const buttons=Array.from(document.querySelector('[role=dialog]').querySelectorAll('button:not(:disabled)'));buttons.at(-1).focus()`);
    await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab'});assert(await evaluate(`document.querySelector('[role=dialog]').contains(document.activeElement)`));
    await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await pause();assert.equal(await evaluate(`document.body.style.overflow`),'');assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')`),'Enter report fullscreen');assert.equal(await evaluate(`document.querySelectorAll('[inert]').length`),0);assert.equal(await evaluate(`document.querySelector('article').scrollTop`),100);
    await evaluate(`window.confirm=()=>{window.confirmCount=(window.confirmCount||0)+1;return false};document.querySelector('[aria-label="NEW job actions"]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerType:'mouse'}))`);await pause();
    await evaluate(`Array.from(document.querySelectorAll('[role=menuitem]')).find(b=>b.textContent.includes('Delete')).click()`);await pause();assert.equal(deletes,0);assert.equal(await evaluate('window.confirmCount'),1);
    empty=true;
    await evaluate(`window.showPayload(${JSON.stringify({credits:100,models:[],jobs:[]})})`);await pause();assert(await evaluate(`document.body.innerText.includes('No jobs yet.')`));
    const emptyShot=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(dir+'/after-empty.png',Buffer.from(emptyShot.data,'base64'));
    assert.deepEqual(errors,[]);fs.writeFileSync(dir+'/results.json',JSON.stringify({status:'passed',duplicatePosts:posts,pendingSuccess:true,associatedInvalidField:true,delayedOldTaskDiscarded:true,fullscreenFocusTabEscapeRestore:true,deleteConfirmationCancel:true,emptyState:true,consoleErrors:errors},null,2));console.log('PASS Phase4 interactions');
  }finally{if(socket)socket.close();browser.kill();await new Promise(r=>browser.exitCode!==null||browser.signalCode!==null?r():browser.once('close',r));await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
