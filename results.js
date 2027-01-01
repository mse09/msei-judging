(function(){
"use strict";
var C=window.JUDGING_CONFIG,db=window.supabase.createClient(C.supabaseUrl,C.supabaseKey),app=document.getElementById("app");
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var safe=function(u){return /^https?:\/\//i.test(u||"")?esc(u):""};
async function list(){
  var r=await db.rpc("public_shows");
  if(r.error){app.innerHTML='<div class="card" style="text-align:center"><p class="sub">Results are unavailable right now.</p></div>';return}
  var d=r.data||[];
  if(!d.length){app.innerHTML='<div class="hero"><h1>Results</h1></div><div class="card" style="text-align:center"><p class="sub">No results have been announced yet.</p></div>';return}
  if(d.length===1&&!location.hash)return show(d[0].id);
  app.innerHTML='<div class="hero"><p class="sub">Choose a show</p><h1>Results</h1></div>'+d.map(function(s){return '<div class="card seg" data-id="'+s.id+'"><div><h2 style="margin:0">'+esc(s.name)+'</h2><small>'+esc([s.host,s.year].filter(Boolean).join(" · "))+'</small></div><span class="pill">VIEW</span></div>'}).join("");
  app.querySelectorAll("[data-id]").forEach(function(e){e.addEventListener("click",function(){show(e.dataset.id)})});
}
async function show(id){
  var r=await db.rpc("public_results",{p_show:id});
  if(r.error||!r.data){app.innerHTML='<div class="card" style="text-align:center"><p class="sub">Results are not available.</p></div>';return}
  var d=r.data,res=d.results||[];
  var h='<div class="hero"><p class="sub">'+esc([d.host,d.year].filter(Boolean).join(" · "))+'</p><h1>'+esc(d.show)+'</h1></div>';
  if(!res.length)h+='<div class="card" style="text-align:center"><p class="sub">Final placings will appear here.</p></div>';
  res.forEach(function(x,i){
    var win=i===0;
    h+='<div class="card" style="text-align:center;'+(win?'border-color:#e0bb68;box-shadow:0 0 40px rgba(224,187,104,.35)':'')+'"><div class="pill" style="margin-bottom:10px">'+esc(String(x.placing||("#"+x.rank)).toUpperCase())+'</div>'+
    (safe(x.photo_url)?'<div><img alt="'+esc(x.name)+'" src="'+safe(x.photo_url)+'" loading="lazy" style="width:'+(win?'240px':'150px')+';aspect-ratio:4/5;object-fit:cover;border-radius:12px;border:2px solid #e0bb68"></div>':'')+
    '<h2 style="margin:12px 0 0;'+(win?'font-size:30px':'')+'">'+esc(x.name)+'</h2><div class="sub" style="margin-top:4px">'+esc(x.country)+'</div></div>';
  });
  app.innerHTML=h+'<p style="text-align:center"><a class="btn sm" href="results.html#all" onclick="location.hash=\'all\';location.reload()">All shows</a></p>';
}
list();
})();
