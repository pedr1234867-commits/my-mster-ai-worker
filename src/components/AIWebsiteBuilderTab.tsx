"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AgentAttachment, AgentSessionRecord, GeneratedFileItem, SavedBuilderKeyStatus } from "@/types/system";
import { Bot, Check, Code2, FileText, ImagePlus, Loader2, Paperclip, Plus, Rocket, Send, Settings2, X } from "lucide-react";

type PendingFile = AgentAttachment & { id: string; previewUrl?: string };
type WorkspaceMode = "PREVIEW" | "CODE";
const supported = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain", "text/csv", "application/json"]);
const maxBytes = 2_800_000;
const input = "w-full rounded-xl border border-slate-700 bg-[#070b13] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400";

function mimeForFile(file: File) {
  if (supported.has(file.type)) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  const byExt: Record<string, string> = { png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", webp:"image/webp", pdf:"application/pdf", txt:"text/plain", csv:"text/csv", json:"application/json" };
  return byExt[ext || ""] || "";
}
function readDataUrl(file: File) {
  return new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(new Error("Could not read file."));r.onload=()=>resolve(String(r.result||""));r.readAsDataURL(file);});
}

export default function AIWebsiteBuilderTab({ onNotify }: { onNotify: (type: "ok" | "warn" | "crit", text: string) => void }) {
  const [sessions,setSessions]=useState<AgentSessionRecord[]>([]);
  const [activeSessionId,setActiveSessionId]=useState<string|null>(null);
  const [prompt,setPrompt]=useState("");
  const [files,setFiles]=useState<PendingFile[]>([]);
  const [running,setRunning]=useState(false);
  const [selfUpgradeWorker,setSelfUpgradeWorker]=useState(false);
  const [workspaceMode,setWorkspaceMode]=useState<WorkspaceMode>("PREVIEW");
  const [selectedFileIndex,setSelectedFileIndex]=useState(0);
  const [showSettings,setShowSettings]=useState(false);
  const [provider,setProvider]=useState<"free_builtin"|"gemini">("free_builtin");
  const [geminiApiKey,setGeminiApiKey]=useState("");
  const [githubToken,setGithubToken]=useState("");
  const [savingKeys,setSavingKeys]=useState(false);
  const [keyStatus,setKeyStatus]=useState<SavedBuilderKeyStatus>({hasGeminiKey:false,hasOpenaiKey:false,hasGithubToken:false,githubDefaultOwner:null});
  const [chatError,setChatError]=useState("");
  const fileInput=useRef<HTMLInputElement|null>(null);
  const chatEnd=useRef<HTMLDivElement|null>(null);
  const textArea=useRef<HTMLTextAreaElement|null>(null);

  const loadAgentState=useCallback(async()=>{
    try{const r=await fetch("/api/agent/execute",{cache:"no-store"});if(!r.ok)return;const d=await r.json();if(d.keyStatus)setKeyStatus(d.keyStatus);if(Array.isArray(d.sessions)){setSessions(d.sessions);setActiveSessionId(prev=>prev||d.sessions[0]?.id||null);}}catch{/* retry on next render */}
  },[]);
  useEffect(()=>{void loadAgentState();},[loadAgentState]);
  useEffect(()=>{chatEnd.current?.scrollIntoView({behavior:"smooth"});},[sessions,activeSessionId,running]);

  const activeSession=sessions.find(s=>s.id===activeSessionId)||null;
  const activeFiles:GeneratedFileItem[]=activeSession?.files||[];
  const activeFile=activeFiles[selectedFileIndex];

  async function handleFilesChange(e:React.ChangeEvent<HTMLInputElement>){
    const chosen=Array.from(e.target.files||[]);e.target.value="";if(!chosen.length)return;
    if(files.length+chosen.length>5){onNotify("warn","Ek message mein zyada se zyada 5 files attach karein.");return;}
    const present=files.reduce((sum,f)=>sum+f.size,0);let total=present;
    const next:PendingFile[]=[];
    for(const f of chosen){
      const mimeType=mimeForFile(f);if(!mimeType){onNotify("warn",`${f.name}: PNG, JPG, WEBP, PDF, TXT, CSV, JSON supported hain.`);continue;}
      total+=f.size;if(total>maxBytes){onNotify("warn","Total attachment size 2.8 MB se kam rakhein.");break;}
      try{
        const id=`${f.name}-${f.lastModified}-${Math.random().toString(36).slice(2)}`;
        if(mimeType.startsWith("image/")){
          const dataUrl=await readDataUrl(f);next.push({id,name:f.name,mimeType,size:f.size,dataBase64:dataUrl.split(",")[1],previewUrl:URL.createObjectURL(f)});
        }else if(mimeType==="application/pdf"){
          const dataUrl=await readDataUrl(f);next.push({id,name:f.name,mimeType,size:f.size,dataBase64:dataUrl.split(",")[1]});
        }else{
          next.push({id,name:f.name,mimeType,size:f.size,textContent:(await f.text()).slice(0,22000)});
        }
      }catch{onNotify("warn",`${f.name} read nahi ho saki.`);}
    }
    setFiles(prev=>[...prev,...next]);
  }
  function removeFile(id:string){setFiles(prev=>{const item=prev.find(f=>f.id===id);if(item?.previewUrl)URL.revokeObjectURL(item.previewUrl);return prev.filter(f=>f.id!==id);});}

  function useStarter(kind:"BUILD"|"UPGRADE"|"ASK"){
    if(kind==="BUILD"){setSelfUpgradeWorker(false);setPrompt("Build a polished, responsive website for: ");}
    if(kind==="UPGRADE"){setSelfUpgradeWorker(true);setPrompt("Safely improve my dashboard with this feature, keeping all existing features and Owner Lock intact: ");}
    if(kind==="ASK"){setSelfUpgradeWorker(false);setPrompt("Help me think through this and give me a clear practical plan: ");}
    window.setTimeout(()=>textArea.current?.focus(),0);
  }

  async function handleSaveKeys(e:React.FormEvent){
    e.preventDefault();setSavingKeys(true);
    try{const r=await fetch("/api/builder",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"SAVE_KEYS",geminiApiKey:geminiApiKey||undefined,githubToken:githubToken||undefined})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Vault save failed.");if(d.keyStatus){setKeyStatus(d.keyStatus);setGeminiApiKey("");setGithubToken("");onNotify("ok","Keys encrypted and saved to the owner vault.");}}
    catch(err){onNotify("crit",err instanceof Error?err.message:"Could not save keys.");}finally{setSavingKeys(false);}
  }

  async function sendMessage(e?:React.FormEvent){
    e?.preventDefault();if(running||(!prompt.trim()&&!files.length))return;
    setRunning(true);setChatError("");
    try{
      const payloadFiles=files.map(({name,mimeType,size,dataBase64,textContent})=>({name,mimeType,size,dataBase64,textContent}));
      const res=await fetch("/api/agent/execute",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:activeSessionId||undefined,prompt:prompt.trim()||"Please analyze the attached file(s).",attachments:payloadFiles,selfUpgradeWorker,autoPushGithub:true,isPrivateRepo:false,provider,geminiApiKey:geminiApiKey.trim()||undefined,githubToken:githubToken.trim()||undefined})});
      const d=await res.json();if(!res.ok)throw new Error(d.error||"Agent request failed.");
      setSessions(Array.isArray(d.sessions)?d.sessions:[]);if(d.session?.id)setActiveSessionId(d.session.id);if(d.keyStatus)setKeyStatus(d.keyStatus);setPrompt("");files.forEach(f=>f.previewUrl&&URL.revokeObjectURL(f.previewUrl));setFiles([]);setSelectedFileIndex(0);setWorkspaceMode("PREVIEW");
      onNotify("ok",d.notice||"Your result is ready in the panel.");
    }catch(err){const message=err instanceof Error?err.message:"Agent request failed.";setChatError(message);onNotify("crit",message);}
    finally{setRunning(false);}
  }
  function newChat(){setActiveSessionId(null);setSelfUpgradeWorker(false);setWorkspaceMode("PREVIEW");setPrompt("");}
  function deployUrl(){
    if(activeSession?.vercelDeployUrl)return activeSession.vercelDeployUrl;
    const repo=activeSession?.targetRepo;
    return repo?`https://vercel.com/new/import?s=${encodeURIComponent(`https://github.com/${repo}`)}`:null;
  }

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-[#0c111d] px-5 py-4">
      <div><div className="text-xs font-bold uppercase tracking-widest text-indigo-300">Autonomous AI Master Agent</div><h2 className="mt-1 text-xl font-bold text-white">Aap kya banana ya samajhna chahte hain?</h2></div>
      <div className="flex items-center gap-2"><select value={activeSessionId||""} onChange={e=>setActiveSessionId(e.target.value||null)} className="max-w-48 rounded-lg border border-slate-700 bg-[#080c15] px-2 py-2 text-xs text-slate-200"><option value="">Nayi chat</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select><button onClick={newChat} title="New chat" className="rounded-lg border border-slate-700 p-2 text-slate-300"><Plus className="h-4 w-4"/></button><button onClick={()=>setShowSettings(v=>!v)} title="AI settings and keys" className="rounded-lg border border-slate-700 p-2 text-slate-300"><Settings2 className="h-4 w-4"/></button></div>
    </div>
    {showSettings&&<form onSubmit={handleSaveKeys} className="grid gap-3 rounded-2xl border border-slate-800 bg-[#0b0f17] p-4 md:grid-cols-3"><div><label className="mb-1 block text-xs text-slate-400">AI mode</label><select value={provider} onChange={e=>setProvider(e.target.value as "free_builtin"|"gemini")} className={input}><option value="free_builtin">Free built-in</option><option value="gemini">Gemini (optional free key)</option></select></div><div><label className="mb-1 block text-xs text-slate-400">Gemini key {keyStatus.hasGeminiKey?"· saved":""}</label><input type="password" value={geminiApiKey} onChange={e=>setGeminiApiKey(e.target.value)} placeholder={keyStatus.hasGeminiKey?"Saved securely":"Optional Google AI key"} className={input}/></div><div><label className="mb-1 block text-xs text-slate-400">GitHub key {keyStatus.hasGithubToken?"· saved":""}</label><div className="flex gap-2"><input type="password" value={githubToken} onChange={e=>setGithubToken(e.target.value)} placeholder={keyStatus.hasGithubToken?"Saved securely":"Needed for push / dashboard upgrade"} className={input}/><button disabled={savingKeys} className="rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white">{savingKeys?"Saving":"Save"}</button></div></div></form>}

    <div className="grid min-h-[660px] gap-4 xl:grid-cols-2">
      <div className="flex min-h-[660px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0b0f17]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3"><div className="flex items-center gap-2 text-sm font-semibold text-white"><Bot className="h-4 w-4 text-indigo-300"/>Chat</div>{selfUpgradeWorker&&<span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-200">Dashboard upgrade selected</span>}</div>
        <div className="flex flex-wrap gap-2 border-b border-slate-800 px-4 py-3"><button onClick={()=>useStarter("BUILD")} className="rounded-full border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/20">Build Website</button><button onClick={()=>useStarter("UPGRADE")} className="rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/20">Upgrade My Dashboard</button><button onClick={()=>useStarter("ASK")} className="rounded-full border border-slate-700 bg-[#080c15] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">Ask / Plan Anything</button></div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {(!activeSession||!activeSession.messages.length)&&<div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center"><Bot className="mx-auto h-8 w-8 text-indigo-300"/><p className="mt-3 text-base font-semibold text-white">Type in Urdu or English</p><p className="mt-1 text-sm text-slate-400">Build a site, upgrade your dashboard, ask a question, or attach a file.</p></div>}
          {activeSession?.messages.map((m,i)=><article key={m.id||`${i}`} className={`max-w-[95%] rounded-2xl px-4 py-3 ${m.role==="user"?"ml-auto bg-indigo-600/20 text-white":"mr-auto border border-slate-800 bg-[#080c15] text-slate-200"}`}><div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">{m.role==="user"?"You":"Master Agent"}</div><div className="whitespace-pre-wrap text-sm leading-6">{m.content}</div>{m.role==="assistant"&&(m.commitUrl||m.repoUrl||m.vercelDeployUrl)&&<div className="mt-3 flex flex-wrap gap-2">{m.commitUrl&&<a href={m.commitUrl} target="_blank" rel="noreferrer" className="text-xs text-amber-300 underline">GitHub commit</a>}{m.repoUrl&&<a href={m.repoUrl} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 underline">GitHub repo</a>}{m.vercelDeployUrl&&<a href={m.vercelDeployUrl} target="_blank" rel="noreferrer" className="text-xs text-emerald-300 underline">Deploy on Vercel</a>}</div>}</article>)}
          {running&&<div className="mr-auto flex items-center gap-2 rounded-2xl border border-slate-800 bg-[#080c15] px-4 py-3 text-sm text-slate-300"><Loader2 className="h-4 w-4 animate-spin text-indigo-300"/>Kaam ho raha hai…</div>}
          <div ref={chatEnd}/>
        </div>
        {chatError&&<div className="mx-4 mb-2 rounded-xl border border-rose-800/50 bg-rose-950/20 px-3 py-2 text-xs text-rose-200">{chatError}</div>}
        {files.length>0&&<div className="mx-4 mb-2 flex flex-wrap gap-2">{files.map(f=><div key={f.id} className="relative flex max-w-44 items-center gap-2 rounded-xl border border-slate-700 bg-[#080c15] p-2">{f.previewUrl?<img src={f.previewUrl} alt={f.name} className="h-12 w-12 rounded-lg object-cover"/>:<div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-800">{f.mimeType.startsWith("image/")?<ImagePlus className="h-5 w-5 text-cyan-300"/>:<FileText className="h-5 w-5 text-indigo-300"/>}</div>}<div className="min-w-0"><div className="truncate text-xs text-white">{f.name}</div><div className="text-[10px] text-slate-500">{f.mimeType.split("/").pop()?.toUpperCase()} · {(f.size/1024).toFixed(0)} KB</div>{f.textContent&&<div className="max-w-24 truncate text-[9px] text-slate-600">{f.textContent.slice(0,45)}</div>}</div><button type="button" onClick={()=>removeFile(f.id)} title="Remove file" className="absolute -right-2 -top-2 rounded-full bg-slate-700 p-1 text-white"><X className="h-3 w-3"/></button></div>)}</div>}
        <form onSubmit={sendMessage} className="border-t border-slate-800 bg-[#080c14] p-3">
          <textarea ref={textArea} rows={3} value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void sendMessage();}}} placeholder="Message likhein… Urdu ya English. Enter to send, Shift+Enter for new line." className="w-full resize-y rounded-xl border border-slate-700 bg-[#050811] px-4 py-3 text-base leading-6 text-white outline-none placeholder:text-slate-500 focus:border-indigo-400"/>
          <div className="mt-2 flex items-center justify-between gap-2"><input ref={fileInput} type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,text/csv,application/json,.txt,.csv,.json,.pdf,.png,.jpg,.jpeg,.webp" onChange={e=>void handleFilesChange(e)} className="hidden"/><button type="button" onClick={()=>fileInput.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"><Paperclip className="h-4 w-4"/>Attach photo / file</button><button type="submit" disabled={running||(!prompt.trim()&&!files.length)} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50">{running?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}Send</button></div>
          <div className="mt-2 text-[10px] text-slate-500">PNG/JPG/WEBP, PDF, TXT, CSV, JSON · Max 2.8 MB total. Gemini key enables image understanding; free mode reads text and accessible PDF content.</div>
        </form>
      </div>

      <div className="flex min-h-[660px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0b0f17]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#080c14] px-4 py-3"><div className="flex items-center gap-2"><button onClick={()=>setWorkspaceMode("PREVIEW")} className={`rounded-lg px-3 py-2 text-xs font-bold ${workspaceMode==="PREVIEW"?"bg-indigo-500/15 text-indigo-200":"text-slate-400"}`}>Live Screen</button><button onClick={()=>setWorkspaceMode("CODE")} className={`rounded-lg px-3 py-2 text-xs font-bold ${workspaceMode==="CODE"?"bg-indigo-500/15 text-indigo-200":"text-slate-400"}`}><Code2 className="mr-1 inline h-3.5 w-3.5"/>Code {activeFiles.length?`(${activeFiles.length})`:""}</button></div>{deployUrl()?<a href={deployUrl()||"#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-emerald-950 shadow-lg shadow-emerald-900/30 hover:bg-emerald-400"><Rocket className="h-4 w-4"/>Deploy Live</a>:<button onClick={()=>onNotify("warn",activeFiles.length?"Save a GitHub PAT in Settings and run again to create a repo, then deploy live.":"Send a request first to generate a live result. Add a GitHub PAT in Settings to publish it.")} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-emerald-950 shadow-lg shadow-emerald-900/30 hover:bg-emerald-400"><Rocket className="h-4 w-4"/>Deploy Live</button>}</div>
        {workspaceMode==="PREVIEW"?<div className="min-h-0 flex-1 bg-white">{activeSession?.previewHtml?<iframe title="Live result preview" sandbox="allow-scripts" srcDoc={activeSession.previewHtml} className="h-full min-h-[620px] w-full border-0"/>:<div className="flex h-full min-h-[620px] flex-col items-center justify-center bg-[#070b13] px-8 text-center"><div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-4"><Bot className="h-8 w-8 text-indigo-300"/></div><h3 className="mt-4 text-lg font-bold text-white">Your live result appears here</h3><p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">Start with a button or send a message. Generated websites and task results will show in this panel.</p></div>}</div>:<div className="flex min-h-[620px] flex-1 overflow-hidden">{activeFiles.length===0?<div className="m-auto text-sm text-slate-500">Code will show here after you send a request.</div>:<><aside className="w-1/3 overflow-y-auto border-r border-slate-800 p-2">{activeFiles.map((f,i)=><button key={f.path} onClick={()=>setSelectedFileIndex(i)} className={`mb-1 w-full truncate rounded-lg px-3 py-2 text-left font-mono text-xs ${i===selectedFileIndex?"bg-indigo-500/15 text-indigo-200":"text-slate-400 hover:bg-slate-900"}`}>{f.path}</button>)}</aside><pre className="flex-1 overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-5 text-emerald-200">{activeFile?.content}</pre></>}</div>}
      </div>
    </div>
  </section>;
}
