const SEED = {"version": 0, "categories": [{"id": "businesses", "name": "Businesses", "kicker": "Shops & services", "color": "green", "cards": [{"id": "card-1", "name": "MaryJaneMornings", "url": "https://www.etsy.com/shop/maryjanemornings", "type": "Etsy shop", "description": "Cannabis-themed drinkware & gifts", "label": "VISIT ETSY SHOP", "icon": "coffee"}, {"id": "card-2", "name": "GreenSteam Marketing", "url": "https://greensteam-marketing.hunnaswaggins.workers.dev/", "type": "Marketing agency", "description": "Instagram growth, advertisement creation & website development", "label": "VISIT WEBSITE", "icon": "chart"}]}, {"id": "websites", "name": "Websites", "kicker": "Interactive projects", "color": "blue", "cards": [{"id": "card-3", "name": "GreenXAuto", "url": "https://greenxauto.hunnaswaggins.workers.dev/", "type": "Automotive customization", "description": "Automotive decals, graphics & free interactive Simulated Build studio", "label": "VISIT WEBSITE", "icon": "car"}, {"id": "card-4", "name": "CharacterX", "url": "https://characterx.hunnaswaggins.workers.dev/home", "type": "Interactive software", "description": "Four-view character customization studio with adjustable proportions, clothing colors, a tattoo editor and saved builds.", "label": "LAUNCH CHARACTERX", "icon": "person"}, {"id": "card-5", "name": "GreenFlow", "url": "https://greenflow.hunnaswaggins.workers.dev/", "type": "Financial tool", "description": "An interactive financial tool to help organize and understand your finances.", "label": "LAUNCH GREENFLOW", "icon": "chart"}, {"id": "card-6", "name": "BorediVerse", "url": "https://borediverse.hunnaswaggins.workers.dev/", "type": "Discovery platform", "description": "Explore browser games, interactive experiences and fun web tools, all in one place.", "label": "EXPLORE BOREDIVERSE", "icon": "grid"}]}, {"id": "fidget-tools", "name": "Games & Fidget Tools", "kicker": "Play & unwind", "color": "purple", "cards": [{"id": "card-7", "name": "PCB Clicker", "url": "https://pcbclicker.hunnaswaggins.workers.dev/", "type": "Fidget tool", "description": "A circuit board-inspired interactive fidget tool for satisfying, casual clicking.", "label": "PLAY PCB CLICKER", "icon": "chip"}]}]};
const crypto = require('node:crypto');
const KEY='greenhub:directory:v1';
const colors=['green','blue','purple','orange','pink','teal','gray'];
const icons=['coffee','chart','car','person','grid','chip','game','link','globe','star','tool','shop'];
const fail=(status,message)=>Object.assign(new Error(message),{status});
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const secret=()=>process.env.GREENHUB_ADMIN_TOKEN||'';
// Accept Vercel's project-prefixed Upstash integration variables as a pair.
function redisConfig(){
 const e=process.env;
 const pairs=[[e.GREENMEDIA_KV_REST_API_URL,e.GREENMEDIA_KV_REST_API_TOKEN],[e.UPSTASH_REDIS_REST_URL,e.UPSTASH_REDIS_REST_TOKEN],[e.KV_REST_API_URL,e.KV_REST_API_TOKEN]];
 return pairs.find(([url,token])=>url&&token)||[];
}
const configured=()=>redisConfig().length===2;
async function redis(...cmd){
 const [url,token]=redisConfig();
 if(!url||!token)throw fail(503,'Connect the Redis database in Vercel first.');
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
 const j=await r.json();if(!r.ok||j.error)throw fail(503,'Database temporarily unavailable.');return j.result;
}
const sessionKey=t=>'greenhub:session:'+hash(secret()+':'+t);
function cookie(req){return (req.headers.cookie||'').match(/(?:^|;\s*)__Host-gh_session=([a-f0-9]{64})(?:;|$)/)?.[1];}
async function authorized(req){const t=cookie(req);return secret().length>=32&&!!t&&String(await redis('GET',sessionKey(t)))==='1';}
function setCookie(res,t,age){res.setHeader('Set-Cookie',`__Host-gh_session=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`);}
function validOrigin(req){return req.headers.origin===`https://${req.headers.host}`;}
function cleanText(v,max,required=true){if(typeof v!=='string'||v.length>max|| (required&&!v.trim()))throw fail(400,'Invalid or missing field.');return v.trim();}
function validate(cats){
 if(!Array.isArray(cats)||cats.length>30)throw fail(400,'Maximum 30 categories.');let total=0;const ids=new Set();
 const id=v=>{if(typeof v!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(v)||ids.has(v))throw fail(400,'Invalid or duplicate ID.');ids.add(v);return v;};
 return cats.map(c=>{if(!c||!colors.includes(c.color)||!Array.isArray(c.cards))throw fail(400,'Invalid category.');total+=c.cards.length;if(total>500)throw fail(400,'Maximum 500 cards.');return {id:id(c.id),name:cleanText(c.name,80),kicker:cleanText(c.kicker,100,false),color:c.color,cards:c.cards.map(p=>{if(!p||!icons.includes(p.icon))throw fail(400,'Invalid card icon.');const url=cleanText(p.url,2048);let u;try{u=new URL(url)}catch{throw fail(400,'Enter a full https:// website URL.');}if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw fail(400,'Only HTTP or HTTPS URLs without credentials are allowed.');return {id:id(p.id),name:cleanText(p.name,100),url:u.href,type:cleanText(p.type,100,false),description:cleanText(p.description,500,false),label:cleanText(p.label,80,false),icon:p.icon};})};});
}
async function read(){const raw=await redis('GET',KEY);if(raw===null)return SEED;return JSON.parse(raw);}
const CAS=`local raw=redis.call('GET',KEYS[1]); local v=0; if raw then v=cjson.decode(raw).version end; if v~=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1`;
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(status,data)=>res.status(status).json(data);
 try{
 const action=new URL(req.url,'https://local.invalid').searchParams.get('action')||'';
 if(req.method==='GET'&&!action){return send(200,await read());}
 if(req.method==='GET'&&action==='session'){if(!configured()||secret().length<32)return send(503,{error:'Set GREENHUB_ADMIN_TOKEN (32+ characters) and connect Redis in Vercel.'});return send(200,{authenticated:await authorized(req)});}
 if(req.method!=='POST' || !['login','logout','publish'].includes(action))return send(405,{error:'Method not allowed.'});
 if(!validOrigin(req))return send(403,{error:'Invalid request origin.'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return send(415,{error:'JSON required.'});
 if(!configured()||secret().length<32)throw fail(503,'Admin setup is incomplete.');
 let body=req.body;if(typeof body==='string'){if(body.length>400000)throw fail(413,'Request too large.');try{body=JSON.parse(body)}catch{throw fail(400,'Invalid JSON.')}}if(!body||typeof body!=='object'||JSON.stringify(body).length>400000)throw fail(400,'Invalid request.');
 if(action==='login'){
  const pass=typeof body.password==='string'?body.password:'';
  // Atomic fixed-window rate limit shared across serverless instances.
  const n=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],600) end; return n",1,'greenhub:login-rate');
  if(Number(n)>30)return send(429,{error:'Too many login attempts. Try again in 10 minutes.'});
  if(pass.length>1024||!crypto.timingSafeEqual(Buffer.from(hash(pass)),Buffer.from(hash(secret()))))return send(401,{error:'Incorrect admin password.'});
  const t=crypto.randomBytes(32).toString('hex');await redis('SET',sessionKey(t),'1','EX',28800);setCookie(res,t,28800);return send(200,{authenticated:true});
 }
 if(action==='logout'){const t=cookie(req);if(t)await redis('DEL',sessionKey(t));setCookie(res,'',0);return send(200,{authenticated:false});}
 if(!await authorized(req))return send(401,{error:'Sign in again before publishing.'});
 if(!Number.isSafeInteger(body.version)||body.version<0)throw fail(400,'Invalid directory version.');
 const next={version:body.version+1,categories:validate(body.categories)};
 if(!await redis('EVAL',CAS,1,KEY,String(body.version),JSON.stringify(next)))return send(409,{error:'Another edit was published. Export your draft, then reload before editing again.'});
 return send(200,next);
 }catch(e){return send(e.status||503,{error:e.status?e.message:'Directory service temporarily unavailable.'});}
};
