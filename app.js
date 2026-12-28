(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = { level:$('level'), score:$('score'), stamp:$('stageStamp'), best:$('bestLabel'), power:$('powerText'), fill:$('powerFill'), accuracy:$('accuracyText'), needle:$('needle'), aimName:$('aimName'), aimCursor:$('aimCursor'), launch:$('launchBtn'), prompt:$('centerPrompt'), toast:$('toast'), tip:$('tipText') };
  const W=1000,H=600, startX=128, laneNames=['HIGH','CENTER','LOW'];
  let level=1, score=0, best=Number(localStorage.getItem('hillHavocBest')||0), lane=0, charging=false, chargeStart=0, charge=0, shot=null, targets=[], debris=[], particles=[], last=performance.now(), toastTimer=0, transitionTimer=0, sound=true, audio=null;
  let needlePos=0.5, shotAccuracy=1, stageComplete=false;
  const palette=['#ff7651','#ffc85a','#5eb6a1','#7e9be8','#d978aa','#9acb59'];
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const hillY=(x)=>178+(x-80)*.365+Math.sin((x-80)/250)*5;
  const roundRect=(c,x,y,w,h,r)=>{c.beginPath();c.roundRect(x,y,w,h,r)};

  function buildTargets(){
    targets=[]; debris=[]; particles=[]; shot=null; stageComplete=false;
    const cols=3+(level%2), rows=3+Math.min(2,Math.floor((level-1)/2));
    const spacing=46, first=650;
    for(let col=0;col<cols;col++){
      const x=first+col*spacing;
      const count=rows-(col%3===2&&rows>3?1:0);
      for(let row=0;row<count;row++){
        const type=(col+row+level)%4;
        const w=type===1?34:39, h=type===1?29:31;
        targets.push({x:x+(row%2?7:-5),y:hillY(x)-h/2-2-row*(h-2),w,h,type,hp:1,alive:true,vx:0,vy:0,spin:0,angle:(Math.random()-.5)*.045,seed:Math.random()});
      }
    }
    ui.level.textContent=String(level).padStart(2,'0');
    const names=['THE STARTER SLOPE','CITRUS CLIFF','TIN CAN RIDGE','THE BIG DROP','CRATE EXPECTATIONS'];
    const name=names[(level-1)%names.length]; ui.stamp.innerHTML=`STAGE ${String(level).padStart(2,'0')}<br><span>${name}</span>`;
    ui.prompt.classList.remove('hidden');
  }
  function updateScore(){ui.score.textContent=String(score).padStart(4,'0');ui.best.innerHTML=`BEST&nbsp; ${String(best).padStart(4,'0')}`}
  function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),1050)}
  function aim(delta){if(charging||shot)return;lane=clamp(lane+delta,-1,1);ui.aimName.textContent=laneNames[lane+1];ui.aimCursor.style.left=`${50+lane*35}%`}
  function beginCharge(e){if(e)e.preventDefault();if(shot||stageComplete)return;if(!charging){charging=true;chargeStart=performance.now();ui.launch.classList.add('charging');ui.launch.querySelector('.button-overline').textContent='RELEASE IN THE GREEN';ui.launch.querySelector('.launch-main').innerHTML='<span class="launch-icon">⤵</span> CHARGING…';ui.prompt.classList.add('hidden');soundTap(170,.045)}}
  function releaseCharge(e){if(e)e.preventDefault();if(!charging)return;charging=false;ui.launch.classList.remove('charging');const accuracy=1-Math.min(1,Math.abs(needlePos-.5)*2);const power=Math.max(.22,charge);const miss=(needlePos-.5)*154;shotAccuracy=accuracy;shot={x:startX,y:hillY(startX)-24+lane*5,vx:325+power*280,progress:0,power,miss,laneShift:lane*34,spin:0,hitCount:0};ui.launch.querySelector('.button-overline').textContent='PRESS + HOLD';ui.launch.querySelector('.launch-main').innerHTML='<span class="launch-icon">⤵</span> ROLL IT!';ui.accuracy.textContent=accuracy>.88?'BULLSEYE!':accuracy>.58?'NICE TIMING':'OFF THE MARK';ui.tip.textContent=accuracy>.88?'Dead on. Let gravity do its thing.':accuracy>.58?'Good release — watch that stack wobble.':'A little off. Try to catch the green next time.';soundTap(115,.08);}
  function soundTap(freq=130,dur=.08){if(!sound)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(45,freq*.48),audio.currentTime+dur);g.gain.setValueAtTime(.065,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+dur)}catch{}}
  function burst(x,y,color,n=8){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=45+Math.random()*190;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-35,life:.45+Math.random()*.55,max:.8,size:2+Math.random()*4,color})}}
  function smash(t,b){if(!t.alive)return;t.alive=false;const force=190+b.power*230;t.vx=(t.x-b.x)*1.5+force*.44;t.vy=-90-Math.random()*130-b.power*40;t.spin=(Math.random()-.5)*9;t.angle+=(Math.random()-.5)*.5;const pts=Math.round(60+shotAccuracy*55+b.power*35);score+=pts;if(score>best){best=score;localStorage.setItem('hillHavocBest',best)}updateScore();burst(t.x,t.y,palette[t.type%palette.length],6);soundTap(190+Math.random()*80,.055);}
  function drawBackground(t){
    const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#9ccbd4');sky.addColorStop(.45,'#d7e6d4');sky.addColorStop(1,'#f0dfb6');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    const glow=ctx.createRadialGradient(844,103,4,844,103,155);glow.addColorStop(0,'rgba(255,235,164,.75)');glow.addColorStop(1,'rgba(255,235,164,0)');ctx.fillStyle=glow;ctx.fillRect(680,0,330,270);
    ctx.fillStyle='#ffe6a0';ctx.beginPath();ctx.arc(844,103,34,0,Math.PI*2);ctx.fill();
    drawCloud(200+Math.sin(t*.00012)*16,102,.8);drawCloud(540+Math.sin(t*.00009)*20,78,.58);drawCloud(728+Math.sin(t*.00007)*12,157,.42);
    ctx.fillStyle='#91b6b3';ctx.beginPath();ctx.moveTo(0,299);ctx.lineTo(115,188);ctx.lineTo(198,267);ctx.lineTo(330,145);ctx.lineTo(469,280);ctx.lineTo(572,201);ctx.lineTo(703,296);ctx.lineTo(840,183);ctx.lineTo(1000,292);ctx.lineTo(1000,H);ctx.lineTo(0,H);ctx.fill();
    ctx.fillStyle='#a7c7b5';ctx.beginPath();ctx.moveTo(0,341);ctx.lineTo(151,252);ctx.lineTo(259,328);ctx.lineTo(386,220);ctx.lineTo(536,343);ctx.lineTo(682,256);ctx.lineTo(831,355);ctx.lineTo(940,270);ctx.lineTo(1000,310);ctx.lineTo(1000,H);ctx.lineTo(0,H);ctx.fill();
    // Soft forest silhouettes make the valley feel distant and deep.
    for(let i=0;i<23;i++){const x=i*49-12,y=318+(i%4)*9,r=9+(i*7%11);ctx.fillStyle=i%2?'#789f8a':'#83aa91';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.arc(x+r*.75,y+5,r*.8,0,Math.PI*2);ctx.fill()}
    const meadow=ctx.createLinearGradient(0,280,0,H);meadow.addColorStop(0,'#95c475');meadow.addColorStop(.52,'#82b368');meadow.addColorStop(1,'#679755');
    ctx.beginPath();ctx.moveTo(0,hillY(80));ctx.lineTo(1000,hillY(1000));ctx.lineTo(1000,H);ctx.lineTo(0,H);ctx.closePath();ctx.fillStyle=meadow;ctx.fill();
    ctx.beginPath();ctx.moveTo(0,hillY(80)+32);ctx.lineTo(1000,hillY(1000)+32);ctx.lineTo(1000,H);ctx.lineTo(0,H);ctx.closePath();ctx.fillStyle='#507f4c';ctx.globalAlpha=.18;ctx.fill();ctx.globalAlpha=1;
    // Low contour bands give the hillside a broad, sculpted 3D form.
    for(let band=0;band<4;band++){const offset=88+band*51;ctx.beginPath();ctx.moveTo(-20,hillY(60)+offset);ctx.bezierCurveTo(270,hillY(300)+offset-15,660,hillY(680)+offset+18,1030,hillY(1000)+offset+8);ctx.strokeStyle=band%2?'rgba(207,231,157,.13)':'rgba(53,105,66,.10)';ctx.lineWidth=17;ctx.stroke()}
    // Track shadow, raised ochre shoulder, and lit rolling surface.
    const path=()=>{ctx.beginPath();ctx.moveTo(72,hillY(72));for(let x=80;x<=1030;x+=12)ctx.lineTo(x,hillY(x))};
    ctx.save();ctx.lineCap='round';path();ctx.lineWidth=102;ctx.strokeStyle='rgba(43,69,55,.26)';ctx.translate(0,9);ctx.stroke();ctx.translate(0,-9);
    path();ctx.lineWidth=94;ctx.strokeStyle='#ad916a';ctx.stroke();
    path();ctx.lineWidth=82;const track=ctx.createLinearGradient(0,160,0,550);track.addColorStop(0,'#dfc59a');track.addColorStop(.52,'#c9aa7e');track.addColorStop(1,'#ad8d65');ctx.strokeStyle=track;ctx.stroke();
    path();ctx.lineWidth=3;ctx.setLineDash([2,10]);ctx.strokeStyle='rgba(250,237,204,.76)';ctx.stroke();ctx.setLineDash([]);
    path();ctx.lineWidth=1;ctx.strokeStyle='rgba(255,255,255,.25)';ctx.translate(0,-33);ctx.stroke();ctx.restore();
    // Perspective lip and timber posts make the rolling lane read as a raised 3D course.
    ctx.save();ctx.lineCap='round';
    for(let x=145;x<930;x+=105){
      const y=hillY(x), laneWidth=46;
      for(const side of [-1,1]){
        const px=x+side*laneWidth*.78, py=y+side*laneWidth*.12;
        ctx.fillStyle='rgba(55,72,54,.18)';ctx.beginPath();ctx.ellipse(px+4,py+13,11,4,.16,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#74563c';ctx.fillRect(px-3,py-17,6,20);
        ctx.fillStyle='#b58b5c';ctx.fillRect(px-3,py-19,6,5);
        ctx.fillStyle='#dcb56f';ctx.beginPath();ctx.arc(px,py-18,4,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.restore();
    // Stable, seeded-looking grass and stones outside the track.
    for(let i=0;i<62;i++){const x=(i*127+43)%1000,y=hillY(x)+63+(i%4)*28;if(Math.abs(y-hillY(x))<57)continue;ctx.strokeStyle=i%2?'#5c9658':'#b0cf7e';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-3,y-7);ctx.moveTo(x,y);ctx.lineTo(x+4,y-9);ctx.stroke();if(i%7===0){ctx.fillStyle='rgba(76,99,75,.38)';ctx.beginPath();ctx.ellipse(x+12,y+7,5,2, -.2,0,Math.PI*2);ctx.fill()}}
  }
  function drawCloud(x,y,s){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.fillStyle='#f6f5e5';ctx.globalAlpha=.8;ctx.beginPath();ctx.arc(0,10,20,0,Math.PI*2);ctx.arc(23,0,27,0,Math.PI*2);ctx.arc(52,12,19,0,Math.PI*2);ctx.arc(27,17,25,0,Math.PI*2);ctx.fill();ctx.restore()}
  function drawTarget(t){
    const depth=.82+(t.x-610)/430*.22;
    ctx.save();ctx.translate(t.x,t.y);ctx.rotate(t.angle);ctx.scale(depth,depth);const col=palette[t.type%palette.length];
    ctx.fillStyle='rgba(38,57,45,.24)';ctx.beginPath();ctx.ellipse(5,t.h*.52,t.w*.55,5,0,0,Math.PI*2);ctx.fill();
    if(t.type===1){ // lacquered tin can
      const g=ctx.createLinearGradient(-t.w/2,0,t.w/2,0);g.addColorStop(0,'#527d70');g.addColorStop(.2,col);g.addColorStop(.55,'#d7e3bb');g.addColorStop(.78,col);g.addColorStop(1,'#476b60');
      roundRect(ctx,-t.w/2,-t.h/2,t.w,t.h,8);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='rgba(40,71,62,.42)';ctx.lineWidth=1.5;ctx.stroke();
      ctx.fillStyle='rgba(245,248,213,.75)';roundRect(ctx,-t.w/2+4,-t.h/2+3,3,t.h-6,2);ctx.fill();
      ctx.fillStyle='#e7e9c8';ctx.beginPath();ctx.ellipse(0,-t.h/2+2,t.w*.42,3,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(67,87,72,.5)';ctx.beginPath();ctx.ellipse(0,t.h/2-2,t.w*.42,3,0,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle='rgba(35,64,55,.72)';ctx.font='bold 8px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('POP',0,1);
    }else if(t.type===2){ // beveled timber crate with a visible side face
      const l=-t.w/2,r=t.w/2,top=-t.h/2,bottom=t.h/2,depth=5;
      ctx.fillStyle='#98653e';ctx.beginPath();ctx.moveTo(r,top);ctx.lineTo(r+depth,top+3);ctx.lineTo(r+depth,bottom+3);ctx.lineTo(r,bottom);ctx.closePath();ctx.fill();
      ctx.fillStyle='#bd7d43';ctx.beginPath();ctx.moveTo(l,top);ctx.lineTo(l+depth,top-3);ctx.lineTo(r+depth,top+3);ctx.lineTo(r,top);ctx.closePath();ctx.fill();
      const wood=ctx.createLinearGradient(0,top,0,bottom);wood.addColorStop(0,'#e8b56e');wood.addColorStop(1,'#c27b3e');roundRect(ctx,l,top,t.w,t.h,4);ctx.fillStyle=wood;ctx.fill();ctx.strokeStyle='#8c5934';ctx.lineWidth=2;ctx.stroke();
      ctx.strokeStyle='rgba(255,221,157,.82)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(l+5,top+5);ctx.lineTo(r-5,bottom-5);ctx.moveTo(r-5,top+5);ctx.lineTo(l+5,bottom-5);ctx.stroke();
      ctx.fillStyle='#f2cd88';ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#a76e3e';ctx.lineWidth=1;ctx.stroke();
    }else if(t.type===3){ // wrapped parcel
      const g=ctx.createLinearGradient(0,-t.h/2,0,t.h/2);g.addColorStop(0,'#ffe27c');g.addColorStop(1,col);roundRect(ctx,-t.w/2,-t.h/2,t.w,t.h,6);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='rgba(151,111,53,.35)';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#fff0ae';ctx.fillRect(-3,-t.h/2+1,6,t.h-2);ctx.fillRect(-t.w/2+1,-2,t.w-2,5);ctx.fillStyle='#fff7d6';ctx.beginPath();ctx.ellipse(0,-t.h/2+3,5,3,0,0,Math.PI*2);ctx.fill();
    }else{ // polished fruit stone
      const g=ctx.createRadialGradient(-8,-9,2,2,2,t.w*.58);g.addColorStop(0,'#fff0bd');g.addColorStop(.28,col);g.addColorStop(1,'#5b7354');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,t.w*.48,t.h*.49,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.52)';ctx.beginPath();ctx.ellipse(-7,-5,4,8,-.35,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#527b4a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-t.h*.4);ctx.quadraticCurveTo(2,-t.h*.62,8,-t.h*.57);ctx.stroke();
    }
    ctx.restore();
  }
  function drawBoulder(x,y,r,spin,alpha=1){
    const depth=.88+(x-100)/850*.26;
    ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);ctx.rotate(spin);ctx.scale(depth,depth);
    ctx.fillStyle='rgba(36,51,48,.3)';ctx.beginPath();ctx.ellipse(6,r*.77,r*.98,r*.25,0,0,Math.PI*2);ctx.fill();
    const rock=()=>{ctx.beginPath();ctx.moveTo(-r*.85,-r*.15);ctx.lineTo(-r*.6,-r*.72);ctx.lineTo(-r*.13,-r);ctx.lineTo(r*.52,-r*.79);ctx.lineTo(r*.9,-r*.28);ctx.lineTo(r*.82,r*.48);ctx.lineTo(r*.3,r*.89);ctx.lineTo(-r*.45,r*.77);ctx.lineTo(-r*.9,r*.3);ctx.closePath()};
    const g=ctx.createRadialGradient(-r*.34,-r*.4,2,r*.08,r*.12,r*1.12);g.addColorStop(0,'#c4c9b8');g.addColorStop(.28,'#87958c');g.addColorStop(.68,'#596962');g.addColorStop(1,'#303f43');rock();ctx.fillStyle=g;ctx.fill();
    ctx.save();rock();ctx.clip();
    ctx.fillStyle='rgba(218,224,205,.18)';ctx.beginPath();ctx.moveTo(-r*.62,-r*.68);ctx.lineTo(-r*.13,-r);ctx.lineTo(r*.13,-r*.54);ctx.lineTo(-r*.25,-r*.31);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(24,43,47,.2)';ctx.beginPath();ctx.moveTo(r*.15,-r*.55);ctx.lineTo(r*.52,-r*.79);ctx.lineTo(r*.9,-r*.28);ctx.lineTo(r*.43,-r*.18);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(28,43,44,.26)';ctx.beginPath();ctx.moveTo(-r*.04,r*.14);ctx.lineTo(r*.43,-r*.18);ctx.lineTo(r*.82,r*.48);ctx.lineTo(r*.3,r*.89);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(229,232,208,.42)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-r*.55,-r*.48);ctx.lineTo(-r*.15,-r*.76);ctx.lineTo(r*.17,-r*.63);ctx.moveTo(-r*.15,-r*.76);ctx.lineTo(-r*.02,-r*.42);ctx.lineTo(r*.27,-r*.26);ctx.stroke();
    ctx.fillStyle='rgba(232,232,210,.48)';ctx.beginPath();ctx.ellipse(r*.2,-r*.2,r*.18,r*.1,-.4,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.strokeStyle='rgba(30,46,48,.52)';ctx.lineWidth=1;rock();ctx.stroke();ctx.restore();
  }
  function drawAim(){if(shot)return;const x=120,y=hillY(x)-22;const endX=735,endY=hillY(endX)-10+lane*34;ctx.save();ctx.globalAlpha=.42;ctx.setLineDash([4,8]);ctx.strokeStyle='#fffef0';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x+23,y-3);ctx.quadraticCurveTo(390,245+lane*18,endX,endY);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#fffce4';ctx.beginPath();ctx.arc(endX,endY,5,0,Math.PI*2);ctx.fill();ctx.restore()}

  function draw(t){drawBackground(t);drawAim();
    // flying debris and chunks
    for(const d of debris){ctx.save();ctx.translate(d.x,d.y);ctx.rotate(d.angle);ctx.fillStyle=d.color;roundRect(ctx,-d.w/2,-d.h/2,d.w,d.h,3);ctx.fill();ctx.restore()}
    for(const target of targets)if(target.alive)drawTarget(target);
    if(shot)drawBoulder(shot.x,shot.y,34,shot.spin);
    else drawBoulder(startX,hillY(startX)-22,34,0);
    for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
    // motion streaks
    if(shot&&shot.vx>430){ctx.globalAlpha=.24;for(let i=1;i<=3;i++){ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(shot.x-36-i*11,shot.y-13+i*8);ctx.lineTo(shot.x-55-i*15,shot.y-13+i*8);ctx.stroke()}ctx.globalAlpha=1}
  }
  function update(dt,now){
    if(charging){charge=clamp((now-chargeStart)/1650,0,1);needlePos=.5+.46*Math.sin((now-chargeStart)/335);ui.fill.style.width=`${Math.round(charge*100)}%`;ui.power.textContent=`${Math.round(charge*100)}%`;ui.needle.style.left=`${needlePos*100}%`;ui.accuracy.textContent=Math.abs(needlePos-.5)<.055?'RELEASE NOW!':'WAIT FOR THE GREEN';ui.accuracy.style.color=Math.abs(needlePos-.5)<.055?'#79a532':'';}
    else if(!shot){charge=0;ui.fill.style.width='0%';ui.power.textContent='0%';ui.accuracy.style.color='';ui.accuracy.textContent='WAIT FOR THE GREEN';ui.needle.style.left=`${(0.5+.46*Math.sin(now/335))*100}%`}
    if(shot){shot.x+=shot.vx*dt;shot.progress=clamp((shot.x-startX)/650,0,1);const base=hillY(shot.x)-24;shot.y=base+shot.laneShift*shot.progress+shot.miss*shot.progress;shot.spin+=shot.vx*dt/34;
      for(const t of targets){if(!t.alive)continue;const dx=t.x-shot.x,dy=t.y-shot.y;const inX=Math.abs(dx)<t.w*.52+27,inY=Math.abs(dy)<t.h*.5+30;if(inX&&inY)smash(t,shot);}
      if(shot.x>1020){shot=null;ui.accuracy.textContent='READY FOR ANOTHER?';ui.tip.textContent='Choose a lane and take another run at the stack.';ui.launch.querySelector('.button-overline').textContent='PRESS + HOLD';ui.launch.querySelector('.launch-main').innerHTML='<span class="launch-icon">⤵</span> ROLL IT!';}
      if(targets.every(t=>!t.alive)&&!stageComplete){stageComplete=true;score+=250+Math.round(shot.power*250);if(score>best){best=score;localStorage.setItem('hillHavocBest',best)}updateScore();showToast('STACK SMASHED  + BONUS');transitionTimer=now+1450;}
    }
    for(let i=debris.length-1;i>=0;i--){const d=debris[i];d.vy+=560*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.angle+=d.spin*dt;if(d.y>H+30)debris.splice(i,1)}
    for(const t of targets){if(!t.alive)continue;t.vy+=220*dt;t.x+=t.vx*dt;t.y+=t.vy*dt;t.angle+=t.spin*dt;t.vx*=Math.pow(.985,dt*60);if(t.y>hillY(t.x)-t.h/2-1){t.y=hillY(t.x)-t.h/2-1;if(t.vy>130){const color=palette[t.type%palette.length];for(let q=0;q<3;q++)debris.push({x:t.x+(Math.random()-.5)*t.w,y:t.y,vx:(Math.random()-.5)*150,vy:-30-Math.random()*120,w:6+Math.random()*9,h:5+Math.random()*8,angle:Math.random(),spin:(Math.random()-.5)*9,color});burst(t.x,t.y,color,3);}t.vy*=-.34;t.vx*=.77;if(Math.abs(t.vy)<30)t.vy=0}}
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=240*dt;if(p.life<=0)particles.splice(i,1)}
    if(stageComplete&&now>transitionTimer){level++;lane=0;ui.aimName.textContent='CENTER';ui.aimCursor.style.left='50%';buildTargets();showToast('NEXT SLOPE!');}
  }
  function frame(now){const dt=Math.min(.034,(now-last)/1000||0);last=now;update(dt,now);draw(now);requestAnimationFrame(frame)}

  ui.launch.addEventListener('pointerdown',beginCharge);window.addEventListener('pointerup',releaseCharge);window.addEventListener('pointercancel',releaseCharge);
  ui.launch.addEventListener('contextmenu',e=>e.preventDefault());
  $('aimLeft').addEventListener('click',()=>aim(-1));$('aimRight').addEventListener('click',()=>aim(1));
  window.addEventListener('keydown',e=>{if(['Space','ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='Space')beginCharge(e);if(e.code==='ArrowLeft'||e.code==='KeyA')aim(-1);if(e.code==='ArrowRight'||e.code==='KeyD')aim(1)});
  window.addEventListener('keyup',e=>{if(e.code==='Space')releaseCharge(e)});
  function toggleSound(){sound=!sound;document.querySelectorAll('#soundBtn,#soundFloating').forEach(b=>{b.textContent=sound?'♫':'×';b.setAttribute('aria-label',`Turn sound ${sound?'off':'on'}`)})}
  $('soundBtn').addEventListener('click',toggleSound);$('soundFloating').addEventListener('click',toggleSound);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&charging)releaseCharge()});
  buildTargets();updateScore();requestAnimationFrame(frame);
})();
