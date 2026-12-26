import{useEffect,useRef,useState,FormEvent}from"react";import{forms}from"../schema";
declare global{interface Window{turnstile?:any}}
export default function Form({type,initial={}}:{type:string;initial?:Record<string,string>}){
const f=forms[type],box=useRef<HTMLDivElement>(null),id=useRef<string>(undefined),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
useEffect(()=>{const t=setInterval(()=>{if(window.turnstile&&box.current){clearInterval(t);id.current=window.turnstile.render(box.current,{sitekey:import.meta.env.VITE_TURNSTILE_SITE_KEY||"1x00000000000000000000AA"})}},200);return()=>clearInterval(t)},[]);
async function send(e:FormEvent<HTMLFormElement>){e.preventDefault();const el=e.currentTarget;setBusy(true);setMsg("");
try{const r=await fetch("/api/"+type,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(el)))});const j=await r.json() as{message:string};setMsg(j.message);if(r.ok)el.reset()}catch{setMsg("Not sent. Check your connection and try again, or message us on WhatsApp.")}
window.turnstile?.reset(id.current);setBusy(false)}
return <form onSubmit={send} className="max-w-xl space-y-3"><h2>{f.title}</h2><p>{f.intro}</p>
{f.fields.map(([n,l,t="text",req,opts])=>t==="stars"?<fieldset key={n}><legend>{l}</legend><div className="flex gap-3">{opts!.map(o=><label key={o}><input type="radio" name={n} value={o} required={req}/> {o}★</label>)}</div></fieldset>:<label key={n} className="block">{l}{req&&" (required)"}{t==="select"?<select name={n} className="field">{opts!.map(o=><option key={o}>{o}</option>)}</select>:t==="textarea"?<textarea name={n} required={req} maxLength={2000} className="field"/>:<input name={n} type={t} required={req} maxLength={200} defaultValue={initial[n]} className="field"/>}</label>)}
<input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden"/><div ref={box}/><button className="btn" disabled={busy}>{busy?"Sending…":f.button}</button><p role="status">{msg}</p></form>}
