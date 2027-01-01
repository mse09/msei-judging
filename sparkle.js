(function(){var c=document.getElementById("sparkle");if(!c)return;var x=c.getContext("2d"),W,H,P=[];
function size(){W=c.width=innerWidth;H=c.height=innerHeight;}size();addEventListener("resize",size);
for(var i=0;i<38;i++)P.push({x:Math.random(),y:Math.random(),r:Math.random()*2.2+.6,s:Math.random()*.004+.001,p:Math.random()*6.28});
if(matchMedia("(prefers-reduced-motion: reduce)").matches){draw(0);return}
function draw(t){x.clearRect(0,0,W,H);P.forEach(function(p){var a=.25+.75*Math.abs(Math.sin(t*p.s+p.p));x.globalAlpha=a*.5;x.fillStyle="#cfe2ff";var X=p.x*W,Y=(p.y*H+t*.004*p.r)%H,R=p.r*2;x.beginPath();x.moveTo(X,Y-R*2);x.lineTo(X+R*.35,Y-R*.35);x.lineTo(X+R*2,Y);x.lineTo(X+R*.35,Y+R*.35);x.lineTo(X,Y+R*2);x.lineTo(X-R*.35,Y+R*.35);x.lineTo(X-R*2,Y);x.lineTo(X-R*.35,Y-R*.35);x.closePath();x.fill()});x.globalAlpha=1;if(t)requestAnimationFrame(draw)}
requestAnimationFrame(draw)})();

(function(){var c=document.querySelector(".crown");if(!c)return;var i=new Image();i.onload=function(){i.className="logo-img";i.alt="Logo";c.replaceWith(i)};i.src="logo.png"})();
