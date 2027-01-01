(function(){
"use strict";
var C=window.JUDGING_CONFIG,db=window.supabase.createClient(C.supabaseUrl,C.supabaseKey);
var $=function(s,r){return (r||document).querySelector(s)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var app=$("#app"),shows=[],showId=localStorage.getItem("adminShow")||"",tab="setup",D={},stageSel="",segSel="";
var TABS=[["setup","Show setup"],["contestants","Contestants"],["stages","Stages & segments"],["judges","Judges & codes"],["scores","Scores & results"],["audit","Audit log"]];

function toast(m,ok){var t=document.createElement("div");t.className="toast"+(ok===false?" err":"");t.textContent=m;document.body.appendChild(t);setTimeout(function(){t.remove()},ok===false?6000:2600)}
async function ok(p){var r=await p;if(r.error)throw r.error;return r.data}
async function all(build){var out=[],i=0,r;for(;;){r=await build().range(i,i+999);if(r.error)throw r.error;out=out.concat(r.data);if(r.data.length<1000)break;i+=1000}return out}
function fail(e){console.error(e);toast((e&&e.message)||"Something went wrong",false)}
async function shrink(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error("Please choose a JPG, PNG or WebP image.");
  if(file.size<120*1024)return file;
  var b=await createImageBitmap(file),s=Math.min(1,900/Math.max(b.width,b.height)),cv=document.createElement("canvas");
  cv.width=Math.round(b.width*s);cv.height=Math.round(b.height*s);cv.getContext("2d").drawImage(b,0,0,cv.width,cv.height);
  var bl=await new Promise(function(r){cv.toBlob(r,"image/jpeg",.84)});return new File([bl],"p.jpg",{type:"image/jpeg"});
}
async function upload(file){
  file=await shrink(file);var path=crypto.randomUUID()+".jpg";
  var r=await db.storage.from("contestant-photos").upload(path,file,{contentType:file.type});
  if(r.error)throw new Error("Upload failed: "+r.error.message);
  return db.storage.from("contestant-photos").getPublicUrl(path).data.publicUrl;
}
function dropFile(u){var m=String(u||"").match(/\/object\/public\/([^/]+)\/(.+)$/);if(m)db.storage.from(m[1]).remove([decodeURIComponent(m[2])]).catch(function(){})}

/* ---------- login ---------- */
function login(note){
  app.innerHTML='<div class="hero"><p class="sub">Administrator</p><h1>Sign in</h1></div><div class="card codebox"><form id="lf"><label>Email</label><input type="email" name="e" required autocomplete="username"><label>Password</label><input type="password" name="p" required autocomplete="current-password"><div id="lm">'+(note?'<div class="msg err">'+esc(note)+'</div>':'')+'</div><p><button class="btn gold block">Sign in</button></p></form></div>';
  $("#lf").addEventListener("submit",async function(e){e.preventDefault();var f=e.target.elements;
    var r=await db.auth.signInWithPassword({email:f.e.value.trim(),password:f.p.value});
    if(r.error){$("#lm").innerHTML='<div class="msg err">Sign in failed: '+esc(r.error.message)+'</div>';return}
    start(r.data.session)});
}
async function start(session){
  var u=session&&session.user;if(!u)return login();
  if(!(u.app_metadata&&u.app_metadata.role==="admin")){await db.auth.signOut();return login("This account is not authorised for Admin Studio.")}
  await loadShows();
}

/* ---------- data ---------- */
async function loadShows(){
  try{shows=await ok(db.from("shows").select("*").order("created_at",{ascending:false}))}catch(e){return fail(e)}
  if(!shows.find(function(s){return s.id===showId}))showId=shows[0]?shows[0].id:"";
  await refresh();render();
}
async function refresh(){
  if(!showId){D={};return}
  localStorage.setItem("adminShow",showId);
  try{
  var show=shows.find(function(s){return s.id===showId});
  var q=await Promise.all([
    ok(db.from("contestants").select("*").eq("show_id",showId).order("number",{nullsFirst:false}).order("name")),
    ok(db.from("stages").select("*").eq("show_id",showId).order("position").order("created_at")),
    ok(db.from("judges").select("*").eq("show_id",showId).order("created_at"))]);
  var stageIds=q[1].map(function(s){return s.id});
  var segs=stageIds.length?await ok(db.from("segments").select("*").in("stage_id",stageIds).order("position")):[];
  var ents=stageIds.length?await all(function(){return db.from("stage_entries").select("*").in("stage_id",stageIds)}):[];
  D={show:show,contestants:q[0],stages:q[1],judges:q[2],segments:segs,entries:ents};
  if(!D.stages.find(function(s){return s.id===stageSel}))stageSel=D.stages[0]?D.stages[0].id:"";
  }catch(e){fail(e)}
}
function render(){
  var h='<div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:200px"><label style="margin-top:0">Show</label><select id="showSel">'+shows.map(function(s){return '<option value="'+s.id+'" '+(s.id===showId?'selected':'')+'>'+esc(s.name)+'</option>'}).join("")+'</select></div><button class="btn gold sm" data-act="newShow">＋ New show</button><button class="btn sm" data-act="chpw">Change password</button><button class="btn sm" data-act="signout">Sign out</button></div>';
  if(!showId){h+='<div class="card" style="text-align:center"><h2>Welcome</h2><p class="sub">Create your first show to begin.</p></div>';app.innerHTML=h;wire();return}
  h+='<div class="tabs">'+TABS.map(function(t){return '<button data-tab="'+t[0]+'" class="'+(tab===t[0]?'on':'')+'">'+t[1]+'</button>'}).join("")+'</div><div id="view"></div>';
  app.innerHTML=h;wire();
  var v={setup:vSetup,contestants:vContestants,stages:vStages,judges:vJudges,scores:vScores,audit:vAudit}[tab];
  Promise.resolve(v()).then(function(html){if(html!=null)$("#view").innerHTML=html;after()}).catch(fail);
}
function wire(){
  var s=$("#showSel");if(s)s.addEventListener("change",async function(){showId=s.value;await refresh();render()});
  app.querySelectorAll("[data-tab]").forEach(function(b){b.addEventListener("click",function(){tab=b.dataset.tab;render()})});
}
function after(){}

/* ---------- views ---------- */
function vSetup(){
  var s=D.show,opt=function(v,t,cur){return '<option value="'+v+'" '+(v===cur?'selected':'')+'>'+t+'</option>'};
  return '<div class="card"><h2>Show settings</h2><form class="form" data-form="show"><div><label>Show name</label><input name="name" required value="'+esc(s.name)+'"></div><div><label>Year</label><input name="year" type="number" value="'+esc(s.year)+'"></div><div><label>Host / location</label><input name="host" value="'+esc(s.host)+'"></div>'+
  '<div><label>Judges’ scores are</label><select name="score_mode">'+opt("average","Averaged",s.score_mode)+opt("sum","Added together",s.score_mode)+'</select></div>'+
  '<div><label>Status</label><select name="status">'+opt("setup","Setting up",s.status)+opt("live","Live",s.status)+opt("completed","Completed",s.status)+'</select></div>'+
  '<div><label>Tie-breaker segment</label><select name="tb"><option value="">None</option>'+D.segments.map(function(g){return opt(g.id,esc(g.name),s.tiebreak_segment_id)}).join("")+'</select></div>'+
  '<label class="chk wide"><input type="checkbox" name="drop_extremes" '+(s.drop_extremes?'checked':'')+'> Drop each contestant’s highest and lowest judge score (needs 3 or more judges)</label>'+
  '<label class="chk wide"><input type="checkbox" name="results_public" '+(s.results_public?'checked':'')+'> Publish the FINAL placings on the public Results page (only tick when you are ready to announce)</label>'+
  '<div class="wide"><label>Final placings, in order (comma separated)</label><input name="placings" value="'+esc((s.placings||[]).join(", "))+'"></div>'+
  '<div class="wide"><button class="btn gold">Save settings</button></div></form></div><div class="card"><button class="btn danger sm" data-act="delShow">Delete this show</button></div>';
}
function vContestants(){
  var rows=D.contestants.map(function(c){return '<div class="row" data-id="'+c.id+'">'+(c.photo_url?'<img src="'+esc(c.photo_url)+'" alt="">':'<div style="width:44px"></div>')+'<div class="t">'+(c.number!=null?'No. '+esc(c.number)+' · ':'')+'<b>'+esc(c.name)+'</b><small>'+esc(c.country)+'</small></div><button class="btn sm" data-act="editC">Edit</button><button class="btn danger sm" data-act="delC">Delete</button></div>'}).join("");
  return '<div class="card"><h2>Add a contestant</h2><form class="form" data-form="contestant"><div><label>Name</label><input name="name" required></div><div><label>Country</label><input name="country" required></div><div><label>Number (optional)</label><input name="number" type="number"></div><div><label>Photo</label><input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></div><div class="wide"><button class="btn gold">Add contestant</button></div></form></div>'+
  '<div class="card"><h2>Bulk add</h2><p class="sub" style="text-align:left;text-transform:none;letter-spacing:0">One per line: <b>Name, Country</b>. Photos can be added afterwards with Edit.</p><form data-form="bulk"><textarea name="t" placeholder="Ana Lima, Brazil&#10;Mia Chen, Singapore"></textarea><p><button class="btn">Add all</button></p></form></div>'+
  '<div class="card"><h2>Contestants ('+D.contestants.length+')</h2><div id="clist">'+(rows||'<p class="sub">None yet.</p>')+'</div></div>';
}
function vStages(){
  var o=function(v,t,c){return '<option value="'+v+'" '+(v===c?'selected':'')+'>'+t+'</option>'};
  var h='<div class="card"><h2>Add a stage</h2><form class="form" data-form="newStage"><div><label>Stage name (e.g. Top 15)</label><input name="name" required></div><div><button class="btn gold">Add stage</button></div></form></div>';
  D.stages.forEach(function(st,i){
    var segs=D.segments.filter(function(g){return g.stage_id===st.id}),ec=D.entries.filter(function(e){return e.stage_id===st.id}).length;
    h+='<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h2>'+(i+1)+'. '+esc(st.name)+'</h2><span class="pill '+(st.is_open?'done':'')+'">'+(st.is_open?'OPEN':'CLOSED')+'</span></div>'+
    '<form class="form" data-form="stage" data-id="'+st.id+'"><div><label>Name</label><input name="name" value="'+esc(st.name)+'"></div><div><label>Order</label><input name="position" type="number" value="'+st.position+'"></div><div><label>Advance top (to next stage)</label><input name="advance" type="number" value="'+esc(st.advance_count)+'"></div>'+
    '<div><label>Scores from earlier stages</label><select name="carry">'+o("fresh","Start fresh (ignore earlier)",st.carry_mode)+o("carry","Carry over and add",st.carry_mode)+o("weighted","Carry over, weighted %",st.carry_mode)+'</select></div><div><label>Earlier stages’ weight % (weighted only)</label><input name="weight" type="number" min="0" max="100" value="'+st.carry_weight+'"></div><div><button class="btn sm gold">Save stage</button></div></form>'+
    '<p><button class="btn sm" data-act="togStage" data-id="'+st.id+'">'+(st.is_open?'Close stage':'Open stage')+'</button> <button class="btn sm" data-act="addAll" data-id="'+st.id+'">Add all contestants</button> <button class="btn sm" data-act="entries" data-id="'+st.id+'">Manage entries ('+ec+')</button> <button class="btn sm" data-act="advance" data-id="'+st.id+'">Advance top '+(st.advance_count||'?')+' →</button> <button class="btn danger sm" data-act="delStage" data-id="'+st.id+'">Delete</button></p><div id="ent'+st.id+'"></div>'+
    '<h3 style="margin-top:14px">Segments</h3>'+segs.map(function(g){return '<form class="segform form" data-form="segment" data-id="'+g.id+'"><div><label>Name</label><input name="name" value="'+esc(g.name)+'"></div><div><label>Min</label><input name="min" type="number" step="any" value="'+g.min_score+'"></div><div><label>Max</label><input name="max" type="number" step="any" value="'+g.max_score+'"></div><div><label>Weight</label><input name="weight" type="number" step="any" min="0.01" value="'+g.weight+'"></div><label class="chk"><input type="checkbox" name="dec" '+(g.allow_decimals?'checked':'')+'> Decimals</label><div><button class="btn sm gold">Save</button> <button type="button" class="btn sm" data-act="togSeg" data-id="'+g.id+'">'+(g.is_open?'Close':'Open')+' ('+(g.is_open?'open':'closed')+')</button> <button type="button" class="btn danger sm" data-act="delSeg" data-id="'+g.id+'">✕</button></div></form>'}).join("")+
    '<form class="form segform" data-form="newSeg" data-id="'+st.id+'"><div><label>New segment name</label><input name="name" required></div><div><label>Min</label><input name="min" type="number" step="any" value="1"></div><div><label>Max</label><input name="max" type="number" step="any" value="10"></div><div><label>Weight</label><input name="weight" type="number" step="any" value="1"></div><label class="chk"><input type="checkbox" name="dec"> Decimals</label><div><button class="btn sm">＋ Add segment</button></div></form></div>';
  });
  return h;
}
async function vJudges(){
  var segIds=D.segments.map(function(g){return g.id}),scores=[],subs=[];
  if(segIds.length){scores=await all(function(){return db.from("scores").select("judge_id,segment_id,contestant_id").in("segment_id",segIds)});subs=await ok(db.from("segment_submissions").select("*").in("segment_id",segIds))}
  var cById={};D.contestants.forEach(function(c){cById[c.id]=c});
  var rows=D.judges.map(function(j){
    var prog=D.segments.filter(function(g){var st=D.stages.find(function(s){return s.id===g.stage_id});return g.is_open||subs.some(function(x){return x.judge_id===j.id&&x.segment_id===g.id})}).map(function(g){
      var elig=D.entries.filter(function(e){return e.stage_id===g.stage_id&&cById[e.contestant_id]&&j.conflict_countries.indexOf(cById[e.contestant_id].country)<0}).length;
      var done=scores.filter(function(s){return s.judge_id===j.id&&s.segment_id===g.id}).length,sub=subs.some(function(x){return x.judge_id===j.id&&x.segment_id===g.id});
      return '<small>'+esc(g.name)+': '+done+'/'+elig+(sub?' · <b style="color:var(--ok)">submitted</b> <a href="#" data-act="unlock" data-j="'+j.id+'" data-id="'+g.id+'" style="color:var(--g1)">unlock</a>':'')+'</small>'}).join("");
    return '<div class="row" data-id="'+j.id+'"><div class="t"><b>'+esc(j.name)+'</b> '+(j.active?'':'<span class="pill">OFF</span>')+'<div class="mono">'+esc(j.code)+'</div>'+(j.conflict_countries.length?'<small>Conflict: '+esc(j.conflict_countries.join(", "))+'</small>':'')+(j.expires_at?'<small>Expires '+esc(new Date(j.expires_at).toLocaleString())+'</small>':'')+prog+'</div><button class="btn sm" data-act="copy" data-code="'+esc(j.code)+'">Copy code</button><button class="btn sm" data-act="togJudge">'+(j.active?'Switch off':'Switch on')+'</button><button class="btn sm" data-act="regen">New code</button><button class="btn danger sm" data-act="delJudge">Delete</button></div>'}).join("");
  return '<div class="card"><h2>Add a judge</h2><form class="form" data-form="judge"><div><label>Judge name</label><input name="name" required></div><div><label>Cannot judge these countries (comma separated, optional)</label><input name="conf"></div><div><label>Code expires (optional)</label><input name="exp" type="datetime-local"></div><div><button class="btn gold">Create judge &amp; code</button></div></form></div><div class="card"><h2>Judges ('+D.judges.length+')</h2>'+(rows||'<p class="sub">None yet.</p>')+'</div>';
}
async function vScores(){
  if(!D.stages.length)return '<div class="card"><p class="sub">Create stages and segments first.</p></div>';
  var tab_=await ok(db.rpc("tabulate_show",{p_show:showId})),cById={};D.contestants.forEach(function(c){cById[c.id]=c});
  var st=D.stages.find(function(s){return s.id===stageSel})||D.stages[0],last=D.stages[D.stages.length-1].id===st.id;
  var rows=tab_.filter(function(r){return r.stage_id===st.id}).sort(function(a,b){return a.rank-b.rank});
  var segs=D.segments.filter(function(g){return g.stage_id===st.id});if(!segs.find(function(g){return g.id===segSel}))segSel=segs[0]?segs[0].id:"";
  var pl=D.show.placings||[];
  var h='<div class="card"><label style="margin-top:0">Stage</label><select id="stSel">'+D.stages.map(function(s){return '<option value="'+s.id+'" '+(s.id===st.id?'selected':'')+'>'+esc(s.name)+' ('+s.carry_mode+')</option>'}).join("")+'</select></div>';
  var anyTie=rows.some(function(r){return r.tied});
  h+='<div class="card"><h2>Ranking — '+esc(st.name)+'</h2>'+(anyTie?'<div class="msg err">Some contestants are tied. Check before advancing or announcing.</div>':'')+'<div class="scroll"><table><tr><th>#</th><th>Contestant</th><th>Country</th><th class="n">Stage score</th><th class="n">Combined</th><th class="n">%</th>'+(last?'<th>Placing</th>':'')+'</tr>'+
  rows.map(function(r){var c=cById[r.contestant_id]||{};return '<tr><td>'+r.rank+(r.tied?' ⚠':'')+'</td><td><b>'+esc(c.name)+'</b></td><td>'+esc(c.country)+'</td><td class="n">'+Number(r.stage_raw).toFixed(2)+'</td><td class="n">'+Number(r.combined_raw).toFixed(2)+' / '+Number(r.combined_max).toFixed(0)+'</td><td class="n">'+Number(r.combined_pct).toFixed(2)+'</td>'+(last?'<td>'+esc(pl[r.rank-1]||'')+'</td>':'')+'</tr>'}).join("")+'</table></div><p><button class="btn sm" data-act="csv">Download CSV</button> <button class="btn sm gold" data-act="advance" data-id="'+st.id+'">Advance top '+(st.advance_count||'?')+' →</button></p></div>';
  if(last){h+='<div class="card"><h2>Result graphics (PNG)</h2><p class="sub" style="text-align:left;text-transform:none;letter-spacing:0">Gold &amp; black graphics to share. They show placings only, never scores.</p><p><button class="btn sm" data-act="xp" data-k="winner">Winner</button> <button class="btn sm" data-act="xp" data-k="top3">Top 3</button> <button class="btn sm" data-act="xp" data-k="top5">Top 5</button> <button class="btn sm" data-act="xp" data-k="all">All placings</button></p><div style="text-align:center"><canvas id="xc" width="1080" height="1350" hidden style="max-width:100%;height:auto;max-height:640px;border:1px solid var(--line);border-radius:10px"></canvas><p><button class="btn gold" id="xdl" hidden data-act="xdl">⬇ Download PNG</button></p></div></div>';}
  if(segs.length){
    var jud=D.judges,sc=await all(function(){return db.from("scores").select("judge_id,contestant_id,score").eq("segment_id",segSel)});
    var ent=D.entries.filter(function(e){return e.stage_id===st.id}).map(function(e){return cById[e.contestant_id]}).filter(Boolean).sort(function(a,b){return (a.number||999)-(b.number||999)});
    h+='<div class="card"><h2>Judge-by-judge scores</h2><select id="sgSel">'+segs.map(function(g){return '<option value="'+g.id+'" '+(g.id===segSel?'selected':'')+'>'+esc(g.name)+'</option>'}).join("")+'</select><div class="scroll" style="margin-top:10px"><table><tr><th>Contestant</th>'+jud.map(function(j){return '<th class="n">'+esc(j.name)+'</th>'}).join("")+'<th class="n">Avg</th></tr>'+
    ent.map(function(c){var vals=jud.map(function(j){var s=sc.find(function(x){return x.judge_id===j.id&&x.contestant_id===c.id});return s?Number(s.score):null}),got=vals.filter(function(v){return v!=null}),avg=got.length?got.reduce(function(a,b){return a+b},0)/got.length:null;
      return '<tr><td>'+esc(c.name)+'</td>'+vals.map(function(v){return '<td class="n">'+(v==null?'–':v)+'</td>'}).join("")+'<td class="n"><b>'+(avg==null?'–':avg.toFixed(2))+'</b></td></tr>'}).join("")+'</table></div></div>';
  }
  window.__rows=rows;window.__cById=cById;return h;
}
async function vAudit(){
  var rows=await ok(db.from("audit_log").select("*").order("at",{ascending:false}).limit(200));
  return '<div class="card"><h2>Audit log (latest 200)</h2><div class="scroll"><table><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr>'+rows.map(function(r){return '<tr><td>'+esc(new Date(r.at).toLocaleString())+'</td><td>'+esc(r.actor)+'</td><td>'+esc(r.action)+'</td><td><small>'+esc(JSON.stringify(r.details))+'</small></td></tr>'}).join("")+'</table></div></div>';
}


/* ---------- result graphics (gold & black) ---------- */
function loadImg(src){return new Promise(function(r){if(!src)return r(null);var i=new Image();i.crossOrigin="anonymous";i.onload=function(){r(i)};i.onerror=function(){r(null)};i.src=src})}
function cover(x,img,px,py,w,h){if(!img){x.fillStyle="#161d3a";x.fillRect(px,py,w,h);x.fillStyle="#5d77a3";x.font="600 "+Math.round(h/4)+"px Cinzel,Georgia,serif";x.textAlign="center";x.fillText("★",px+w/2,py+h/2+h/12);return}
  var s=Math.max(w/img.width,h/img.height),sw=w/s,sh=h/s;x.drawImage(img,(img.width-sw)/2,(img.height-sh)/3,sw,sh,px,py,w,h)}
function sparkle(x,cx,cy,r,al){x.save();x.globalAlpha=al;x.fillStyle="#cfe2ff";x.beginPath();x.moveTo(cx,cy-r*2);x.lineTo(cx+r*.35,cy-r*.35);x.lineTo(cx+r*2,cy);x.lineTo(cx+r*.35,cy+r*.35);x.lineTo(cx,cy+r*2);x.lineTo(cx-r*.35,cy+r*.35);x.lineTo(cx-r*2,cy);x.lineTo(cx-r*.35,cy-r*.35);x.closePath();x.fill();x.restore()}
function crownShape(x,cx,cy,w,fill){var h=w*.66;x.save();x.translate(cx-w/2,cy-h/2);x.fillStyle=fill;x.beginPath();x.moveTo(0,h);x.lineTo(0,h*.22);x.lineTo(w*.24,h*.55);x.lineTo(w*.5,0);x.lineTo(w*.76,h*.55);x.lineTo(w,h*.22);x.lineTo(w,h);x.closePath();x.fill();x.restore()}
function tx(x,t,px,py,font,col,al,sp){x.font=font;x.fillStyle=col;x.textAlign=al||"left";x.letterSpacing=sp||"0px";x.fillText(t,px,py);x.letterSpacing="0px"}
function fit(x,t,max,f,px){var p=px;do{x.font=f.replace("{px}",p);p-=2}while(x.measureText(t).width>max&&p>14);return p+2}
async function drawResult(cv,kind){
  try{await document.fonts.load('600 40px Cinzel')}catch(e){}
  var rows=(window.__rows||[]).slice().sort(function(a,b){return a.rank-b.rank}),cb=window.__cById||{},pl=D.show.placings||[];
  var n=kind==="winner"?1:kind==="top3"?3:kind==="top5"?5:Math.max(1,pl.length);n=Math.min(n,rows.length);
  var logoI=await loadImg("logo.png");var list=rows.slice(0,n),imgs=await Promise.all(list.map(function(r){return loadImg((cb[r.contestant_id]||{}).photo_url)}));
  var x=cv.getContext("2d"),W=1080,H=1350;cv.width=W;cv.height=H;
  var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,"#03040a");g.addColorStop(.5,"#0e1330");g.addColorStop(1,"#03040a");x.fillStyle=g;x.fillRect(0,0,W,H);
  g=x.createRadialGradient(W/2,200,10,W/2,200,760);g.addColorStop(0,"rgba(110,140,230,.32)");g.addColorStop(1,"rgba(110,140,230,0)");x.fillStyle=g;x.fillRect(0,0,W,H);
  var seed=11,rnd=function(){return (seed=(seed*16807)%2147483647)/2147483647};for(var i=0;i<44;i++)sparkle(x,rnd()*W,rnd()*H,5+rnd()*13,.12+rnd()*.5);
  var gold=x.createLinearGradient(0,0,W,0);gold.addColorStop(0,"#ffffff");gold.addColorStop(.5,"#8da5c8");gold.addColorStop(1,"#5d77a3");
  x.strokeStyle=gold;x.lineWidth=3;x.strokeRect(30,30,W-60,H-60);x.lineWidth=1;x.strokeRect(44,44,W-88,H-88);
  if(logoI){var lw=430,lh=lw*logoI.height/logoI.width;x.drawImage(logoI,(W-lw)/2,40,lw,lh)}else crownShape(x,W/2,112,120,gold);
  var title=(D.show.name||"").toUpperCase(),tp=fit(x,title,W-200,'600 {px}px Cinzel,Georgia,serif',46);tx(x,title,W/2,250,'600 '+tp+'px Cinzel,Georgia,serif',gold,"center","5px");
  tx(x,"FINAL RESULTS",W/2,305,'500 24px Cinzel,Georgia,serif',"#eaf1fb","center","14px");
  var sub=[D.show.host,D.show.year].filter(Boolean).join("  ·  ");if(sub)tx(x,sub.toUpperCase(),W/2,342,'500 18px Arial,sans-serif',"#8f9bb3","center","6px");
  if(kind==="winner"&&list[0]){
    var r=list[0],c=cb[r.contestant_id]||{},pw=420,ph=525,px=(W-pw)/2,py=385;
    x.fillStyle=gold;x.fillRect(px-8,py-8,pw+16,ph+16);cover(x,imgs[0],px,py,pw,ph);
    tx(x,(pl[0]||"WINNER").toUpperCase(),W/2,py+ph+84,'600 34px Cinzel,Georgia,serif',gold,"center","12px");
    var p=fit(x,c.name||"",W-160,'600 {px}px Cinzel,Georgia,serif',84);tx(x,c.name||"",W/2,py+ph+180,'600 '+p+'px Cinzel,Georgia,serif',"#fff","center");
    tx(x,String(c.country||"").toUpperCase(),W/2,py+ph+228,'600 24px Arial,sans-serif',"#eaf1fb","center","9px");
  }else{
    var top=370,bottom=1235,gap=14,h=Math.min(230,(bottom-top-gap*(n-1))/n),x0=70,x1=W-70;
    list.forEach(function(r,i){var c=cb[r.contestant_id]||{},y=top+i*(h+gap),first=i===0;
      x.fillStyle=first?"#17203f":"rgba(8,12,26,.96)";x.fillRect(x0,y,x1-x0,h);x.strokeStyle=first?gold:"rgba(140,178,230,.5)";x.lineWidth=first?3:1.5;x.strokeRect(x0,y,x1-x0,h);
      var iw=(h-16)*.8;cover(x,imgs[i],x0+10,y+8,iw,h-16);var t=x0+iw+36,mw=x1-t-24;
      tx(x,(pl[r.rank-1]||("#"+r.rank)).toUpperCase(),t,y+h*.30,'600 '+Math.max(14,Math.round(h*.13))+'px Cinzel,Georgia,serif',gold,"left","6px");
      var p2=fit(x,c.name||"",mw,'600 {px}px Cinzel,Georgia,serif',Math.round(h*.34));tx(x,c.name||"",t,y+h*.60,'600 '+p2+'px Cinzel,Georgia,serif',"#fff");
      tx(x,String(c.country||"").toUpperCase(),t,y+h*.82,'600 '+Math.max(12,Math.round(h*.10))+'px Arial,sans-serif',"#eaf1fb","left","5px");
    });
  }
  tx(x,"CONGRATULATIONS",W/2,1290,'500 22px Cinzel,Georgia,serif',gold,"center","14px");
}

/* ---------- actions ---------- */
async function reload(t){await refresh();render();if(t)toast(t)}
app.addEventListener("change",function(e){
  if(e.target.id==="stSel"){stageSel=e.target.value;render()}
  if(e.target.id==="sgSel"){segSel=e.target.value;render()}
});
app.addEventListener("submit",async function(e){
  var f=e.target.dataset.form;if(!f)return;e.preventDefault();var el=e.target.elements,btn=e.submitter;if(btn)btn.disabled=true;
  try{
    if(f==="show"){await ok(db.from("shows").update({name:el.name.value.trim(),year:el.year.value?Number(el.year.value):null,host:el.host.value.trim()||null,score_mode:el.score_mode.value,status:el.status.value,drop_extremes:el.drop_extremes.checked,results_public:el.results_public.checked,tiebreak_segment_id:el.tb.value||null,placings:el.placings.value.split(",").map(function(s){return s.trim()}).filter(Boolean)}).eq("id",showId));await loadShows();toast("Saved ✓");return}
    if(f==="contestant"){var url=null;if(el.photo.files[0])url=await upload(el.photo.files[0]);
      await ok(db.from("contestants").insert({show_id:showId,name:el.name.value.trim(),country:el.country.value.trim(),number:el.number.value?Number(el.number.value):null,photo_url:url}));await reload("Contestant added ✓");return}
    if(f==="bulk"){var n=D.contestants.reduce(function(m,c){return Math.max(m,c.number||0)},0),rows=[];
      el.t.value.split("\n").forEach(function(l){var p=l.split(",");if(p.length<2||!p[0].trim())return;rows.push({show_id:showId,number:++n,name:p[0].trim(),country:p.slice(1).join(",").trim()})});
      if(!rows.length)throw new Error("Nothing to add. Use: Name, Country");await ok(db.from("contestants").insert(rows));await reload(rows.length+" contestants added ✓");return}
    if(f==="editC"){var id=e.target.dataset.id,c=D.contestants.find(function(x){return x.id===id}),patch={name:el.name.value.trim(),country:el.country.value.trim(),number:el.number.value?Number(el.number.value):null,bio:el.bio.value.trim()||null};
      if(el.photo.files[0]){patch.photo_url=await upload(el.photo.files[0]);if(c.photo_url)dropFile(c.photo_url)}
      await ok(db.from("contestants").update(patch).eq("id",id));await reload("Saved ✓");return}
    if(f==="newStage"){await ok(db.from("stages").insert({show_id:showId,name:el.name.value.trim(),position:D.stages.length+1}));await reload("Stage added ✓");return}
    if(f==="stage"){await ok(db.from("stages").update({name:el.name.value.trim(),position:Number(el.position.value)||1,advance_count:el.advance.value?Number(el.advance.value):null,carry_mode:el.carry.value,carry_weight:Number(el.weight.value)||0}).eq("id",e.target.dataset.id));await reload("Stage saved ✓");return}
    if(f==="segment"){var mn=Number(el.min.value),mx=Number(el.max.value);if(!(mx>mn))throw new Error("Max must be higher than min");
      await ok(db.from("segments").update({name:el.name.value.trim(),min_score:mn,max_score:mx,weight:Number(el.weight.value)||1,allow_decimals:el.dec.checked}).eq("id",e.target.dataset.id));await reload("Segment saved ✓");return}
    if(f==="newSeg"){var a=Number(el.min.value),b=Number(el.max.value);if(!(b>a))throw new Error("Max must be higher than min");var sid=e.target.dataset.id;
      await ok(db.from("segments").insert({stage_id:sid,name:el.name.value.trim(),min_score:a,max_score:b,weight:Number(el.weight.value)||1,allow_decimals:el.dec.checked,position:D.segments.filter(function(g){return g.stage_id===sid}).length+1}));await reload("Segment added ✓");return}
    if(f==="judge"){var cc=el.conf.value.split(",").map(function(s){return s.trim()}).filter(Boolean);
      var r=await ok(db.from("judges").insert({show_id:showId,name:el.name.value.trim(),conflict_countries:cc,expires_at:el.exp.value?new Date(el.exp.value).toISOString():null}).select());await reload("Judge created. Code: "+r[0].code);return}
  }catch(err){fail(err)}finally{if(btn)btn.disabled=false}
});
app.addEventListener("click",async function(e){
  var b=e.target.closest("[data-act]");if(!b)return;e.preventDefault();var a=b.dataset.act,id=b.dataset.id||(b.closest("[data-id]")||{dataset:{}}).dataset.id;
  try{
    if(a==="chpw"){var p1=prompt("Choose a new password (at least 10 characters):");if(!p1)return;if(p1.length<10)throw new Error("Password must be at least 10 characters.");var p2=prompt("Type the new password again:");if(p1!==p2)throw new Error("The two passwords did not match.");var r0=await db.auth.updateUser({password:p1});if(r0.error)throw r0.error;toast("Password changed ✓");return}
    if(a==="signout"){await db.auth.signOut();return login()}
    if(a==="newShow"){var n=prompt("Name of the new show (e.g. 4th MSEI Edition):");if(!n||!n.trim())return;var r=await ok(db.from("shows").insert({name:n.trim()}).select());showId=r[0].id;tab="setup";await loadShows();toast("Show created ✓");return}
    if(a==="delShow"){if(prompt('This deletes the show, its contestants, judges and ALL scores forever.\nType the show name to confirm:')!==D.show.name)return toast("Cancelled — name did not match.",false);await ok(db.from("shows").delete().eq("id",showId));showId="";await loadShows();toast("Show deleted");return}
    if(a==="editC"){var c=D.contestants.find(function(x){return x.id===id}),row=b.closest(".row");
      row.outerHTML='<form class="card form" data-form="editC" data-id="'+c.id+'"><div><label>Name</label><input name="name" value="'+esc(c.name)+'" required></div><div><label>Country</label><input name="country" value="'+esc(c.country)+'" required></div><div><label>Number</label><input name="number" type="number" value="'+esc(c.number)+'"></div><div><label>Replace photo</label><input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></div><div class="wide"><label>Short bio (optional, shown to judges)</label><textarea name="bio">'+esc(c.bio)+'</textarea></div><div class="wide"><button class="btn gold sm">Save</button></div></form>';return}
    if(a==="delC"){var c2=D.contestants.find(function(x){return x.id===id});if(!confirm("Delete "+c2.name+" and all their scores? This cannot be undone."))return;await ok(db.from("contestants").delete().eq("id",id));if(c2.photo_url)dropFile(c2.photo_url);await reload("Deleted");return}
    if(a==="togStage"){var s=D.stages.find(function(x){return x.id===id});await ok(db.from("stages").update({is_open:!s.is_open}).eq("id",id));await reload(s.is_open?"Stage closed":"Stage opened");return}
    if(a==="togSeg"){var g=D.segments.find(function(x){return x.id===id});await ok(db.from("segments").update({is_open:!g.is_open}).eq("id",id));await reload(g.is_open?"Segment closed":"Segment opened — judges can score it (its stage must be open too)");return}
    if(a==="delStage"){if(!confirm("Delete this stage, its segments and their scores?"))return;await ok(db.from("stages").delete().eq("id",id));await reload("Deleted");return}
    if(a==="delSeg"){if(!confirm("Delete this segment and its scores?"))return;await ok(db.from("segments").delete().eq("id",id));await reload("Deleted");return}
    if(a==="addAll"){var n2=await ok(db.rpc("admin_add_all_to_stage",{p_stage:id}));await reload(n2+" contestant(s) added to the stage");return}
    if(a==="advance"){var st=D.stages.find(function(x){return x.id===id});if(!confirm("Advance the top "+st.advance_count+" contestants from “"+st.name+"” to the next stage?"))return;
      var res=await ok(db.rpc("admin_advance",{p_stage:id}));if(!res.ok)throw new Error(res.error);await reload(res.advanced+" advanced to “"+res.next_stage+"”"+(res.tie_at_cutoff?" — ⚠ TIE at the cutoff, please check the entries":""));return}
    if(a==="entries"){var box=$("#ent"+id);if(box.innerHTML){box.innerHTML="";return}
      var inS={};D.entries.filter(function(x){return x.stage_id===id}).forEach(function(x){inS[x.contestant_id]=1});
      box.innerHTML='<div class="segform">'+D.contestants.map(function(c){return '<label class="chk" style="display:flex;gap:10px;align-items:center;margin:6px 0"><input type="checkbox" style="width:20px;height:20px" data-ent="'+id+'" value="'+c.id+'" '+(inS[c.id]?'checked':'')+'> '+esc(c.name)+' <small style="color:var(--muted)">'+esc(c.country)+'</small></label>'}).join("")+'</div>';return}
    if(a==="togJudge"){var j=D.judges.find(function(x){return x.id===id});await ok(db.from("judges").update({active:!j.active}).eq("id",id));await reload(j.active?"Code switched off":"Code switched on");return}
    if(a==="regen"){if(!confirm("Make a new code? The old code stops working immediately."))return;var nc=await ok(db.rpc("admin_regen_code",{p_judge:id}));await reload("New code: "+nc);return}
    if(a==="delJudge"){if(!confirm("Delete this judge and all their scores?"))return;await ok(db.from("judges").delete().eq("id",id));await reload("Deleted");return}
    if(a==="unlock"){if(!confirm("Unlock this segment for the judge so they can edit and re-submit?"))return;await ok(db.from("segment_submissions").delete().eq("judge_id",b.dataset.j).eq("segment_id",id));await reload("Unlocked");return}
    if(a==="copy"){try{await navigator.clipboard.writeText(b.dataset.code);toast("Code copied ✓")}catch(x){prompt("Copy this code:",b.dataset.code)}return}
    if(a==="xp"){b.disabled=true;try{await drawResult($("#xc"),b.dataset.k);$("#xc").hidden=false;$("#xdl").hidden=false;$("#xdl").dataset.k=b.dataset.k}finally{b.disabled=false}return}
    if(a==="xdl"){$("#xc").toBlob(function(bl){var l=document.createElement("a");l.href=URL.createObjectURL(bl);l.download=(D.show.name.replace(/[^a-z0-9]+/gi,"-")+"-"+b.dataset.k+".png").toLowerCase();l.click();setTimeout(function(){URL.revokeObjectURL(l.href)},4000)},"image/png");return}
    if(a==="csv"){var rows=window.__rows||[],cb=window.__cById||{},q='"';var csv=["Rank,Contestant,Country,Stage score,Combined score,Combined max,Percent"].concat(rows.map(function(r){var c=cb[r.contestant_id]||{};return [r.rank,q+String(c.name).replace(/"/g,'""')+q,q+String(c.country).replace(/"/g,'""')+q,r.stage_raw,r.combined_raw,r.combined_max,r.combined_pct].join(",")})).join("\n");
      var l=document.createElement("a");l.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));l.download="results.csv";l.click();return}
  }catch(err){fail(err)}
});
app.addEventListener("change",async function(e){
  var c=e.target;if(!c.dataset||!c.dataset.ent)return;
  try{if(c.checked)await ok(db.from("stage_entries").insert({stage_id:c.dataset.ent,contestant_id:c.value}));else await ok(db.from("stage_entries").delete().eq("stage_id",c.dataset.ent).eq("contestant_id",c.value));
    var i=D.entries.findIndex(function(x){return x.stage_id===c.dataset.ent&&x.contestant_id===c.value});if(c.checked&&i<0)D.entries.push({stage_id:c.dataset.ent,contestant_id:c.value});if(!c.checked&&i>=0)D.entries.splice(i,1);toast("Updated ✓")}catch(err){c.checked=!c.checked;fail(err)}
});
db.auth.getSession().then(function(r){start(r.data.session)});
})();
