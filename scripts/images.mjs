import{writeFile}from"node:fs/promises";
const base="https://3gfashionatelier.wordpress.com/wp-content/uploads/2026/09/";
const f=["00000000886c81f4ad47f6e0e7fffd5e","0000000018e881f484f993334eb9edec","0000000006b48246a1162b18ebdecd00","00000000fec081f491f811bca4c9037a","00000000d9f882108a5c822ea6e33938","00000000b86c820da8ae69122ae84b69",0,"00000000a43482109a05c662e3337ade"];
const list=f.map((x,i)=>[`p${i+1}.png`,x?`file_${x}.png`:"17899152136971-1.png"]);
list.push(["about.jpg","gemini_generated_image_9rtyys9rtyys9rty.jpg"],["logo.png","screenshot-2025-12-30-133057.png"],...[4,6,8].map((n,i)=>[`m${i+1}.jpg`,`img-20260920-wa000${n}.jpg`]));
for(const[out,src]of list){const r=await fetch(base+src+"?w=900");if(r.ok)await writeFile("public/images/"+out,Buffer.from(await r.arrayBuffer()));else{console.error("FAILED",src,r.status);process.exitCode=1}}
