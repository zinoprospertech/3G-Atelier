import{forms}from"../../src/schema";
export const onRequestPost:PagesFunction<{DB:D1Database;TURNSTILE_SECRET_KEY:string}>=async({request,env,params})=>{
const reply=(message:string,status=200)=>Response.json({message},{status});
const type=String(params.type);if(!Object.hasOwn(forms,type))return reply("Not found",404);
const text=await request.text();if(text.length>10000)return reply("Message is too long.",413);
let body:Record<string,unknown>;try{body=JSON.parse(text)??{}}catch{return reply("Invalid request.",400)}
if(body.website)return reply("Invalid request.",400);
const data:Record<string,string>={};
for(const[n,label,t,req,opts]of forms[type].fields){const v=String(body[n]??"").replace(/[\x00-\x08\x0B-\x1F]/g,"").trim();
if((req&&!v)||v.length>2000||(v&&opts&&!opts.includes(v))||(v&&t==="email"&&!/^\S+@\S+\.\S+$/.test(v))||(v&&t==="tel"&&!/^\+?[\d ()-]{7,19}$/.test(v))||(v&&t==="date"&&!/^\d{4}-\d\d-\d\d$/.test(v)))return reply("Check this field: "+label,400);data[n]=v}
const check=new FormData();check.set("secret",env.TURNSTILE_SECRET_KEY);check.set("response",String(body["cf-turnstile-response"]??""));
const ts=await(await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:check})).json() as{success:boolean};
if(!ts.success)return reply("Spam check failed. Please try again.",403);
const json=JSON.stringify(data),hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(json.toLowerCase())))].map(b=>b.toString(16).padStart(2,"0")).join("");
try{const r=await env.DB.prepare(`INSERT INTO ${type}(hash,data) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM ${type} WHERE hash=? AND created_at >= datetime('now','-5 minutes'))`).bind(hash,json,hash).run();return reply(r.meta.changes?"Thank you. We have received it.":"We already have this submission. Please wait a few minutes before sending it again.")}catch{return reply("We could not save that. Please try again later.",500)}};
