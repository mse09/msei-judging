(function(){
"use strict";
var C=window.JUDGING_CONFIG,db=window.supabase.createClient(C.supabaseUrl,C.supabaseKey);
var $=function(s,r){return (r||document).querySelector(s)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var safeUrl=function(u){return /^https?:\/\//i.test(u||"")?esc(u):""};
var app=$("#app"),CODE=localStorage.getItem("judgeCode")||"",S=null,curSeg=null,pollT=null,saving=0;

function fmtCode(v){var a=String(v).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,12);return a.replace(/(.{4})(?=.)/g,"$1-")}

function loginView(err){
  clearInterval(pollT);curSeg=null;
  app.innerHTML='<div class="hero"><p class="sub">Welcome, esteemed judge</p><h1>Enter your access code</h1></div><div class="card codebox"><label for="code">Your private code</label><input id="code" class="code-in" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" inputmode="text" maxlength="14"><div id="lmsg">'+(err?'<div class="msg err">'+esc(err)+'</div>':'')+'</div><p style="margin-top:14px"><button id="go" class="btn gold block">Enter</button></p><p class="sub" style="font-size:10px;margin-top:14px">Your code is personal. Do not share it.</p></div>';
  var inp=$("#code");inp.value=CODE?fmtCode(CODE):"";
  inp.addEventListener("input",function(){inp.value=fmtCode(inp.value)});
  inp.addEventListener("keydown",function(e){if(e.key==="Enter")enter()});
  $("#go").addEventListener("click",enter);
}
async function enter(){
  var v=fmtCode($("#code").value);if(v.length<14){$("#lmsg").innerHTML='<div class="msg err">Please enter your full code.</div>';return}
  var b=$("#go");b.disabled=true;b.textContent="Checking…";CODE=v;
  var ok=await load();
  if(!ok){b.disabled=false;b.textContent="Enter";}
}
async function load(){
  var r=await db.rpc("judge_session",{p_code:CODE});
  if(r.error){ $("#lmsg")?($("#lmsg").innerHTML='<div class="msg err">Could not connect. Check your internet and try again.</div>'):0;return false}
  if(r.data&&r.data.error){localStorage.removeItem("judgeCode");var m=r.data.error;CODE="";loginView(m);return false}
  localStorage.setItem("judgeCode",CODE);S=r.data;
  if(curSeg&&!S.segments.some(function(s){return s.id===curSeg}))curSeg=null;
  curSeg?scoreView():homeView();return true;
}
function counts(s){var n=s.contestants.length,d=s.contestants.filter(function(c){return c.score!=null}).length;return{n:n,d:d}}

function homeView(){
  clearInterval(pollT);pollT=setInterval(function(){if(!curSeg&&!document.hidden)load()},15000);
  var h='<div class="hero"><p class="sub">'+esc(S.show)+'</p><h1>Welcome, '+esc(S.judge)+'</h1></div>';
  if(!S.segments.length)h+='<div class="card" style="text-align:center"><h2>Please stand by</h2><p class="sub">No segment is open for judging yet.<br>This page updates automatically.</p></div>';
  else h+='<p class="sub">Choose a segment to judge</p>'+S.segments.map(function(s){var c=counts(s),p=c.n?Math.round(c.d/c.n*100):0;
    return '<div class="card seg" data-seg="'+s.id+'"><div style="flex:1"><h2 style="margin:0">'+esc(s.name)+'</h2><small>'+esc(s.stage)+' · scores '+s.min+'–'+s.max+'</small><div class="bar"><i style="width:'+p+'%"></i></div><small>'+c.d+' of '+c.n+' scored</small></div><span class="pill '+(s.submitted?'done':'')+'">'+(s.submitted?'SUBMITTED ✓':c.d?'IN PROGRESS':'START')+'</span></div>'}).join("");
  h+='<p style="text-align:center;margin-top:24px"><button class="btn sm" id="out">Sign out</button></p>';
  app.innerHTML=h;
  app.querySelectorAll("[data-seg]").forEach(function(e){e.addEventListener("click",function(){curSeg=e.dataset.seg;scoreView();scrollTo(0,0)})});
  $("#out").addEventListener("click",function(){localStorage.removeItem("judgeCode");CODE="";S=null;loginView()});
}

function ctl(s,c){
  var locked=s.submitted,v=c.score,h="";
  var whole=!s.decimals&&(s.max-s.min)<=19&&Math.floor(s.min)===s.min&&Math.floor(s.max)===s.max;
  if(whole){h='<div class="nums">';for(var i=s.min;i<=s.max;i++)h+='<button data-cid="'+c.id+'" data-v="'+i+'" class="'+(v!=null&&Number(v)===i?'on':'')+'" '+(locked?'disabled':'')+'>'+i+'</button>';h+='</div>'}
  else h='<div style="display:flex;gap:8px;margin-top:10px"><input type="number" inputmode="decimal" data-cid="'+c.id+'" data-num step="'+(s.decimals?'0.1':'1')+'" min="'+s.min+'" max="'+s.max+'" value="'+(v!=null?v:'')+'" placeholder="'+s.min+' – '+s.max+'" '+(locked?'disabled':'')+'></div>';
  return h;
}
function scoreView(){
  clearInterval(pollT);
  var s=S.segments.find(function(x){return x.id===curSeg});if(!s){curSeg=null;return homeView()}
  var c=counts(s),locked=s.submitted;
  var h='<button class="back" id="bk">← All segments</button><div class="hero" style="padding-top:6px"><p class="sub">'+esc(s.stage)+'</p><h1>'+esc(s.name)+'</h1><p class="sub">Score each contestant from '+s.min+' to '+s.max+(s.decimals?' (decimals allowed)':'')+'</p></div>';
  h+=locked?'<div class="msg ok">✓ You have submitted this segment. It is locked. Contact the admin if a change is needed.</div>':'<div class="card" style="padding:12px"><div class="bar"><i id="pb" style="width:'+(c.n?c.d/c.n*100:0)+'%"></i></div><small id="pt" style="color:var(--muted)">'+c.d+' of '+c.n+' scored · scores save automatically</small></div>';
  h+=s.contestants.map(function(k){return '<div class="card" id="c'+k.id+'"><div class="cc">'+(safeUrl(k.photo_url)?'<img loading="lazy" src="'+safeUrl(k.photo_url)+'" alt="'+esc(k.name)+'">':'<div class="ph">'+esc((k.number!=null?k.number:'★'))+'</div>')+'<div>'+(k.number!=null?'<div class="no">No. '+esc(k.number)+'</div>':'')+'<h3>'+esc(k.name)+'</h3><div class="ct">'+esc(k.country)+'</div>'+(k.bio?'<small style="color:var(--muted)">'+esc(k.bio)+'</small>':'')+'</div></div>'+ctl(s,k)+'<div class="stat" id="st'+k.id+'"></div><details><summary>Private notes</summary><textarea data-note="'+k.id+'" placeholder="Only you can see this">'+esc(k.note||'')+'</textarea></details></div>'}).join("");
  if(!locked)h+='<div class="sticky"><button class="btn gold block" id="sub">Review & submit</button></div>';
  app.innerHTML=h;
  $("#bk").addEventListener("click",function(){curSeg=null;load()});
  app.querySelectorAll(".nums button").forEach(function(b){b.addEventListener("click",function(){setScore(s,b.dataset.cid,b.dataset.v,true)})});
  app.querySelectorAll("[data-num]").forEach(function(i){i.addEventListener("change",function(){setScore(s,i.dataset.cid,i.value===""?null:i.value)})});
  app.querySelectorAll("[data-note]").forEach(function(t){t.addEventListener("blur",function(){saveNote(t.dataset.note,t.value,t)})});
  if($("#sub"))$("#sub").addEventListener("click",function(){confirmSubmit(s)});
}
function stat(id,t,cls){var e=$("#st"+id);if(e){e.className="stat "+(cls||"");e.textContent=t}}
function prog(s){var c=counts(s),pb=$("#pb"),pt=$("#pt");if(pb)pb.style.width=(c.n?c.d/c.n*100:0)+"%";if(pt)pt.textContent=c.d+" of "+c.n+" scored · scores save automatically"}
async function setScore(s,cid,val,btn){
  var k=s.contestants.find(function(x){return x.id===cid}),prev=k.score,num=val===null?null:Number(val);
  if(btn&&prev!=null&&Number(prev)===num)num=null;               // tap the same number again to clear
  if(num!==null&&(isNaN(num)||num<s.min||num>s.max)){stat(cid,"Score must be between "+s.min+" and "+s.max,"err");return}
  k.score=num;stat(cid,"Saving…");refreshBtns(s,k);prog(s);saving++;
  try{
    var r=await db.rpc("judge_save_score",{p_code:CODE,p_segment:s.id,p_contestant:cid,p_score:num});
    if(r.error||!r.data||!r.data.ok)throw new Error((r.data&&r.data.error)||"Could not save. Check your connection.");
    stat(cid,num===null?"Cleared":"Saved ✓","ok");
  }catch(e){k.score=prev;refreshBtns(s,k);prog(s);stat(cid,e.message+" — tap again to retry","err")}
  saving--;
}
function refreshBtns(s,k){var card=$("#c"+k.id);if(!card)return;card.querySelectorAll(".nums button").forEach(function(b){b.classList.toggle("on",k.score!=null&&Number(b.dataset.v)===Number(k.score))});var i=card.querySelector("[data-num]");if(i&&document.activeElement!==i)i.value=k.score!=null?k.score:""}
async function saveNote(cid,text,el){
  var r=await db.rpc("judge_save_note",{p_code:CODE,p_contestant:cid,p_note:text});
  if(r.error||!r.data||!r.data.ok)stat(cid,"Note not saved — check connection","err");
  else{var k=S.segments.find(function(x){return x.id===curSeg}).contestants.find(function(x){return x.id===cid});k.note=text}
}
function confirmSubmit(s){
  var c=counts(s),m=document.createElement("div");m.className="modal";
  var miss=c.n-c.d;
  m.innerHTML='<div class="card"><div class="crown" style="font-size:34px">♛</div><h2>Submit your scores?</h2>'+(miss?'<div class="msg err">'+miss+' contestant(s) still have no score.</div>':'<p>You have scored all '+c.n+' contestants.</p>')+'<p class="sub" style="font-size:11px">After submitting, you cannot change them.</p><div id="mm"></div><p><button class="btn gold block" id="yes" '+(miss?'disabled':'')+'>Yes, submit</button></p><p><button class="btn block" id="no">Go back</button></p></div>';
  document.body.appendChild(m);
  $("#no",m).addEventListener("click",function(){m.remove()});
  $("#yes",m).addEventListener("click",async function(){
    var b=this;b.disabled=true;b.textContent="Submitting…";
    while(saving>0)await new Promise(function(r){setTimeout(r,150)});
    var r=await db.rpc("judge_submit",{p_code:CODE,p_segment:s.id});
    if(r.error||!r.data||!r.data.ok){$("#mm",m).innerHTML='<div class="msg err">'+esc((r.data&&r.data.error)||"Could not submit. Try again.")+'</div>';b.disabled=false;b.textContent="Yes, submit";return}
    m.remove();await load();scrollTo(0,0);
  });
}
if(CODE){app.innerHTML='<div class="hero"><p class="sub">One moment…</p></div>';load().then(function(ok){if(!ok&&!$("#code"))loginView()})}else loginView();
document.addEventListener("visibilitychange",function(){if(!document.hidden&&S&&!curSeg)load()});
})();
