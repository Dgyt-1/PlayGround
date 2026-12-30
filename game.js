(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const weapons = {
    longsword: { name: 'WAYFARER LONGSWORD', label: 'Wayfarer', range: 112, damage: 1, cooldown: .39, arc: .68 },
    rapier: { name: 'NEEDLE RAPIER', label: 'Needle', range: 135, damage: 1, cooldown: .27, arc: .48 },
    greatsword: { name: 'OATHBREAKER GREATSWORD', label: 'Oathbreaker', range: 126, damage: 2, cooldown: .72, arc: 1.12 }
  };
  const difficulties = {
    pilgrim: { name: 'PILGRIM', desc: 'A moment to read each foe. A fair first oath.', windup: 1.5, speed: 36, parry: .31, count: 1 },
    veteran: { name: 'VETERAN', desc: 'Quicker tells. More than one blade may find you.', windup: 1.12, speed: 47, parry: .23, count: 2 },
    wraith: { name: 'WRAITH', desc: 'The court gives no warning and no quarter.', windup: .84, speed: 59, parry: .17, count: 3 }
  };
  const enemyTypes = [
    { name: 'Cinder Wretch', type: 'I · HOLLOWED', symbol: '♟', desc: 'A slow, smoldering thing. It draws back before each lunge.', color: '#b86449', hp: 1, speed: .82, wind: 1.18, radius: 16, score: 100 },
    { name: 'Gloam Stalker', type: 'II · FLANKER', symbol: '♟', desc: 'It circles wide, then darts in with a sudden, hungry strike.', color: '#a78ab9', hp: 2, speed: 1.24, wind: .76, radius: 15, score: 175 },
    { name: 'Hollow Knight', type: 'III · ARMORED', symbol: '♜', desc: 'An iron-bound sentinel. Heavy blows, but a readable tell.', color: '#aeb6a1', hp: 3, speed: .65, wind: 1.35, radius: 21, score: 275 }
  ];
  let W = 960, H = 620, dpr = 1, last = 0, elapsed = 0;
  let player, enemies = [], particles = [], state = 'ready', selectedWeapon = 'longsword', selectedRelic = 'thread', selectedDifficulty = 'pilgrim';
  let score = 0, streak = 0, wave = 1, run = 1, spawnRemaining = 0, spawnTimer = 0, attackCooldown = 0, parryCooldown = 0, parryAnim = 0, attackAnim = 0;
  let keys = {}, soundOn = true, audio = null, shake = 0, arenaDust = [];
  const movementKeys = ['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'];

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
    W = 960; H = Math.max(560, W * rect.height / rect.width);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    if (!arenaDust.length) arenaDust = Array.from({length: 95}, () => ({x:rand(0,W), y:rand(0,H), r:rand(.5,2), a:rand(.04,.19), p:rand(0,7)}));
  }
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);

  function audioBeep(freq=180, duration=.08, type='sine', volume=.035) {
    if (!soundOn) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const o=audio.createOscillator(), g=audio.createGain(); o.type=type; o.frequency.setValueAtTime(freq,audio.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(35,freq*.55),audio.currentTime+duration); g.gain.setValueAtTime(volume,audio.currentTime); g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration); o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime+duration);
    } catch (_) {}
  }
  function initPlayer() { player={x:W/2,y:H*.61, faceX:0,faceY:-1, moving:0, hit:0, invuln:0}; }
  function beginRun() {
    state='playing'; elapsed=0; wave=1; score=0; streak=0; enemies=[]; particles=[]; spawnRemaining=0; spawnTimer=.7; attackCooldown=0; parryCooldown=0; shake=0; initPlayer();
    $('center-message').classList.add('hidden'); $('death-overlay').classList.add('hidden'); $('game-status').className='game-status'; $('status-text').textContent='THE BELL HAS TOLLED';
    $('score').textContent='0000'; $('wave-number').textContent=String(wave).padStart(2,'0'); $('streak-count').textContent='00'; $('run-number').textContent=String(run).padStart(3,'0');
    const diff=difficulties[selectedDifficulty]; spawnRemaining=diff.count; spawnTimer=.7; setEnemyNote(null); syncEquipment();
  }
  function syncEquipment(){ $('weapon-readout').textContent=weapons[selectedWeapon].name; }
  function spawnEnemy() {
    const typeIndex=wave<2?0:Math.min(2, Math.random()<.28+wave*.03?2:Math.random()<.42?1:0);
    const type=enemyTypes[typeIndex], angle=rand(0,Math.PI*2), margin=54;
    const cx=W/2,cy=H/2, rx=Math.min(W*.39,350),ry=Math.min(H*.36,250);
    let x=cx+Math.cos(angle)*rx, y=cy+Math.sin(angle)*ry;
    x=clamp(x,margin,W-margin); y=clamp(y,margin,H-margin);
    const hp=type.hp+(wave>=5&&typeIndex===0?1:0);
    const e={x,y,type,typeIndex,hp,maxHp:hp,state:'approach',timer:0,wind:difficulties[selectedDifficulty].windup*type.wind*Math.max(.78,1-(wave-1)*.025), angle:0,phase:rand(0,5),attackDir:0,stagger:0,flash:0,id:Math.random()};
    enemies.push(e); setEnemyNote(typeIndex); burst(x,y,type.color,8,.8); audioBeep(100+typeIndex*30,.16,'triangle',.018);
  }
  function setEnemyNote(index) {
    if(index===null){$('enemy-type').textContent='— ENCOUNTER —';$('enemy-symbol').textContent='✷';$('enemy-name').innerHTML='The court is<br><em>quiet.</em>';$('enemy-description').textContent='Something stirs beyond the veil. When the bell tolls, stay light on your feet.';return;}
    const t=enemyTypes[index]; $('enemy-type').textContent='— '+t.type+' —'; $('enemy-symbol').textContent=t.symbol; $('enemy-symbol').style.color=t.color; $('enemy-name').innerHTML=t.name.split(' ').slice(0,-1).join(' ')+'<br><em>'+t.name.split(' ').slice(-1)+'</em>'; $('enemy-description').textContent=t.desc;
  }
  function nextWave(){wave++; $('wave-number').textContent=String(wave).padStart(2,'0'); spawnRemaining=Math.min(5,difficulties[selectedDifficulty].count+Math.floor((wave-1)/2)); spawnTimer=1.35; $('status-text').textContent='WAVE '+String(wave).padStart(2,'0')+' · ANOTHER TEST'; $('game-status').className='game-status safe'; setTimeout(()=>{if(state==='playing')$('game-status').className='game-status'},1100);}
  function burst(x,y,color,count=10,power=1){for(let i=0;i<count;i++){const a=rand(0,Math.PI*2),v=rand(20,100)*power;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:rand(1,3),life:rand(.22,.6),max:.6,color});}}
  function showFlash(text){const el=$('victory-flash');el.innerHTML=text;el.classList.remove('show');void el.offsetWidth;el.classList.add('show');}
  function nearestEnemy(filter=()=>true){let nearest=null,best=Infinity;for(const e of enemies){if(!filter(e))continue;const d=Math.hypot(e.x-player.x,e.y-player.y);if(d<best){best=d;nearest=e;}}return nearest;}
  function parry(){
    if(state!=='playing'||parryCooldown>0)return;
    parryCooldown=.36; parryAnim=.28;
    const diff=difficulties[selectedDifficulty], bonus=selectedRelic==='thread'?.12:0;
    const target=nearest(e=>e.state==='windup'&&e.timer<=(diff.parry+bonus)&&e.timer>-.04&&Math.hypot(e.x-player.x,e.y-player.y)<180);
    if(target){
      target.state='stagger';target.stagger=selectedRelic==='bell'?2.0:1.52;target.timer=0;target.flash=.35;target.hp=Math.max(1,target.hp); streak++; score+=100+(selectedRelic==='ash'?50:0); $('score').textContent=String(score).padStart(4,'0'); $('streak-count').textContent=String(streak).padStart(2,'0');
      burst((player.x+target.x)/2,(player.y+target.y)/2,'#f4d88c',22,1.4); shake=5; showFlash('PERFECT PARRY <span>+'+(100+(selectedRelic==='ash'?50:0))+'</span>'); audioBeep(520,.17,'triangle',.045); $('game-status').className='game-status safe'; $('status-text').textContent='PERFECT BEAT · STRIKE NOW';
      target.x += (target.x-player.x)*.08; target.y += (target.y-player.y)*.08;
    } else { audioBeep(145,.07,'sine',.018); }
  }
  function attack(){
    if(state!=='playing'||attackCooldown>0)return;
    const weapon=weapons[selectedWeapon]; attackCooldown=weapon.cooldown; attackAnim=.25;
    const target=nearest(e=>e.state==='stagger'&&Math.hypot(e.x-player.x,e.y-player.y)<weapon.range+e.type.radius);
    if(target){
      target.hp-=weapon.damage; target.flash=.2; const dx=target.x-player.x,dy=target.y-player.y, d=Math.hypot(dx,dy)||1; target.x+=dx/d*20;target.y+=dy/d*20;
      burst(target.x,target.y,target.type.color,8,.75); audioBeep(selectedWeapon==='greatsword'?105:280,.12,selectedWeapon==='greatsword'?'sawtooth':'triangle',.04);
      if(target.hp<=0){score+=target.type.score+(selectedRelic==='ash'?50:0);$('score').textContent=String(score).padStart(4,'0');burst(target.x,target.y,'#d9be7d',18,1.1); enemies=enemies.filter(e=>e!==target);if(!enemies.length&&!spawnRemaining)nextWave();}
      else { target.stagger=Math.max(.55,target.stagger-.27); }
    } else { audioBeep(selectedWeapon==='greatsword'?115:250,.09,'triangle',.02); }
  }
  function die(e){state='dead'; streak=0; $('streak-count').textContent='00'; $('death-overlay').classList.remove('hidden'); $('death-title').textContent=wave>1?'The vigil claims you.':'Ashes to ashes.'; $('death-copy').textContent='You reached wave '+String(wave).padStart(2,'0')+'. A single strike. A final silence.'; $('game-status').className='game-status danger';$('status-text').textContent='OATH BROKEN';shake=13;audioBeep(90,.6,'sawtooth',.055);}

  function update(dt){
    elapsed+=dt; attackCooldown=Math.max(0,attackCooldown-dt);parryCooldown=Math.max(0,parryCooldown-dt);parryAnim=Math.max(0,parryAnim-dt);attackAnim=Math.max(0,attackAnim-dt);shake=Math.max(0,shake-dt*22);
    if(state==='playing'){
      const x=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0), y=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0), mag=Math.hypot(x,y);
      if(mag){const nx=x/mag,ny=y/mag;player.faceX=nx;player.faceY=ny;player.x+=nx*205*dt;player.y+=ny*205*dt;player.moving=1;}else player.moving*=.8;
      player.x=clamp(player.x,34,W-34);player.y=clamp(player.y,34,H-34);player.hit=Math.max(0,player.hit-dt);player.invuln=Math.max(0,player.invuln-dt);
      if(spawnRemaining>0){spawnTimer-=dt;if(spawnTimer<=0){spawnEnemy();spawnRemaining--;spawnTimer=.9;}}
      let threat=false;
      for(const e of [...enemies]){
        e.phase+=dt*2;e.flash=Math.max(0,e.flash-dt);
        const dx=player.x-e.x,dy=player.y-e.y,dist=Math.hypot(dx,dy)||1,dirx=dx/dist,diry=dy/dist;
        if(e.state==='approach'){
          const tx=player.x+Math.cos(elapsed*1.7+e.phase)*8,ty=player.y+Math.sin(elapsed*1.7+e.phase)*8;
          if(dist>78+e.type.radius){e.x+=dirx*difficulties[selectedDifficulty].speed*e.type.speed*dt;e.y+=diry*difficulties[selectedDifficulty].speed*e.type.speed*dt;}
          else {e.state='windup';e.timer=e.wind;e.attackDir=Math.atan2(dy,dx);}
        } else if(e.state==='windup'){
          threat=true;e.timer-=dt;
          if(e.timer<=0){
            if(Math.hypot(player.x-e.x,player.y-e.y)<112+e.type.radius){die(e);break;}
            e.state='recovery';e.timer=.58; burst(e.x+Math.cos(e.attackDir)*28,e.y+Math.sin(e.attackDir)*28,'#d56755',8,.7);
          }
        } else if(e.state==='stagger'){e.stagger-=dt;if(e.stagger<=0){e.state='approach';}}
        else if(e.state==='recovery'){e.timer-=dt;if(e.timer<=0){e.state='approach';}}
      }
      const active=enemies.find(e=>e.state==='windup');
      if(active&&active.timer<.45){$('game-status').className='game-status danger';$('status-text').textContent=active.timer<=difficulties[selectedDifficulty].parry+.12?'FLASH · PARRY NOW':'ATTACK INCOMING';}
      else if(!active&&state==='playing'&&$('status-text').textContent!=='PERFECT BEAT · STRIKE NOW'){$('game-status').className='game-status';$('status-text').textContent='THE BELL HAS TOLLED';}
      for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.05,dt);p.vy*=Math.pow(.05,dt);p.life-=dt;}
    } else { for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;} }
    particles=particles.filter(p=>p.life>0);
  }

  function draw(){
    ctx.save(); if(shake>0)ctx.translate(rand(-shake,shake),rand(-shake,shake));
    const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#282a20');bg.addColorStop(.5,'#202219');bg.addColorStop(1,'#292a20');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    // ancient stone floor
    ctx.save();ctx.strokeStyle='#c1b6810b';ctx.lineWidth=1;
    for(let i=-5;i<12;i++){ctx.beginPath();ctx.moveTo(i*120+(elapsed%120)*.025,0);ctx.lineTo(i*120+260,H);ctx.stroke();}
    for(let i=0;i<9;i++){const y=(i*92+36)%H;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y+rand(-.5,.5));ctx.stroke();}
    ctx.restore();
    // circular court markings
    ctx.save();ctx.translate(W/2,H/2);ctx.strokeStyle='#cfbd7d12';ctx.lineWidth=1;
    [110,165,222,294].forEach((r,i)=>{ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.setLineDash(i%2?[3,8]:[]);ctx.stroke();});ctx.setLineDash([]);
    for(let i=0;i<12;i++){let a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(Math.cos(a)*295,Math.sin(a)*295);ctx.lineTo(Math.cos(a)*310,Math.sin(a)*310);ctx.stroke();}
    ctx.restore();
    // worn cracks and debris
    for(let i=0;i<14;i++){const x=((i*239+67)%W),y=((i*173+22)%H);ctx.strokeStyle='#10120d48';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+10+(i%3)*5,y+8);ctx.lineTo(x+7+(i%3)*10,y+19);ctx.stroke();}
    arenaDust.forEach(d=>{ctx.globalAlpha=d.a*(.7+.3*Math.sin(elapsed+d.p));ctx.fillStyle='#f1d998';ctx.beginPath();ctx.arc(d.x, d.y+Math.sin(elapsed*.3+d.p)*5,d.r,0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;
    // pillars / braziers around perimeter
    for(let i=0;i<8;i++){const a=i*Math.PI/4+.2,x=W/2+Math.cos(a)*Math.min(W*.43,420),y=H/2+Math.sin(a)*Math.min(H*.41,260);drawBrazier(x,y,elapsed+i);}
    enemies.forEach(drawEnemy);drawPlayer();
    particles.forEach(p=>{ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r*clamp(p.life/p.max,.2,1),0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;
    // subtle border with amber corners
    ctx.strokeStyle='#d0bb7633';ctx.lineWidth=1;ctx.strokeRect(1,1,W-2,H-2);
    ctx.restore();
    requestAnimationFrame(frame);
  }
  function drawBrazier(x,y,t){ctx.save();ctx.translate(x,y);ctx.fillStyle='#171812';ctx.beginPath();ctx.ellipse(0,7,17,7,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#4a4634';ctx.fillRect(-8,-8,16,13);ctx.fillStyle='#777052';ctx.fillRect(-10,-10,20,4);const glow=ctx.createRadialGradient(0,-15,1,0,-15,35);glow.addColorStop(0,'#e8a85755');glow.addColorStop(1,'#d8752b00');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,-15,35,0,Math.PI*2);ctx.fill();ctx.fillStyle='#edaa58';ctx.beginPath();ctx.moveTo(-5,-10);ctx.quadraticCurveTo(-9,-24,1,-31);ctx.quadraticCurveTo(2,-22,8,-27);ctx.quadraticCurveTo(14,-14,4,-10);ctx.fill();ctx.restore();}
  function drawPlayer(){if(!player)return;const moving=player.moving;ctx.save();ctx.translate(player.x,player.y);const angle=Math.atan2(player.faceY,player.faceX);ctx.rotate(angle+Math.PI/2);
    // ground shadow
    ctx.fillStyle='#0008';ctx.beginPath();ctx.ellipse(0,11,15,7,0,0,Math.PI*2);ctx.fill();
    // cloak sway
    ctx.fillStyle=player.hit>0?'#c26552':'#39372b';ctx.beginPath();ctx.moveTo(-8,-5);ctx.quadraticCurveTo(-15,6+Math.sin(elapsed*12)*moving*3,-9,18);ctx.lineTo(0,14);ctx.lineTo(9,18);ctx.quadraticCurveTo(14,5,8,-5);ctx.closePath();ctx.fill();
    ctx.fillStyle='#c2a66b';ctx.fillRect(-6,-7,12,13);ctx.fillStyle='#dbccaa';ctx.beginPath();ctx.arc(0,-8,6.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#282820';ctx.fillRect(-5,-10,10,4);ctx.fillStyle='#171915';ctx.fillRect(-4,-1,8,6);
    // blade pivots forward
    ctx.rotate(-Math.PI/2);let swing=attackAnim>0?Math.sin((.25-attackAnim)/.25*Math.PI)*1.7:parryAnim>0?-.8:0;ctx.rotate(swing);
    ctx.strokeStyle='#c1a45e';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(2,3);ctx.lineTo(13,3);ctx.stroke();ctx.strokeStyle='#ddd7c2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(13,3);ctx.lineTo(selectedWeapon==='greatsword'?34:29,3);ctx.stroke();ctx.fillStyle='#d3bc7b';ctx.beginPath();ctx.moveTo(selectedWeapon==='greatsword'?34:29,3);ctx.lineTo(selectedWeapon==='greatsword'?24:21,1.5);ctx.lineTo(selectedWeapon==='greatsword'?24:21,4.5);ctx.fill();
    if(parryAnim>0){ctx.rotate(-swing);ctx.strokeStyle=`rgba(239,211,134,${parryAnim/.28*.75})`;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,35,-1.6,1.6);ctx.stroke();ctx.strokeStyle=`rgba(255,246,198,${parryAnim/.28*.35})`;ctx.lineWidth=8;ctx.beginPath();ctx.arc(0,0,37,-1.2,1.2);ctx.stroke();}
    if(attackAnim>0){ctx.rotate(-swing);ctx.strokeStyle=`rgba(238,223,178,${attackAnim/.25*.55})`;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,selectedWeapon==='greatsword'?55:43,-1.15,1.15);ctx.stroke();}
    ctx.restore();}
  function drawEnemy(e){ctx.save();ctx.translate(e.x,e.y);const danger=e.state==='windup';const pulse=danger?.5+.5*Math.sin(elapsed*15):.3;ctx.fillStyle='#0009';ctx.beginPath();ctx.ellipse(0,e.type.radius*.75,e.type.radius*1.1,e.type.radius*.42,0,0,Math.PI*2);ctx.fill();
    // tell ring on floor
    if(danger){ctx.strokeStyle=`rgba(214,83,66,${.22+pulse*.32})`;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,e.type.radius+8+pulse*2,0,Math.PI*2);ctx.stroke();ctx.fillStyle=`rgba(184,55,43,${.08+pulse*.07})`;ctx.beginPath();ctx.arc(0,0,e.type.radius+7,0,Math.PI*2);ctx.fill();}
    if(e.state==='stagger'){ctx.strokeStyle='#edcc78';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,e.type.radius+9+Math.sin(elapsed*13)*2,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#edd58e';ctx.font='12px serif';ctx.textAlign='center';ctx.fillText('✦',0,-e.type.radius-11);}
    // body
    const col=e.flash>0?'#fff4d1':e.type.color;ctx.fillStyle=col;
    if(e.typeIndex===2){ctx.fillRect(-12,-17,24,31);ctx.fillStyle='#d0c9ad';ctx.fillRect(-10,-23,20,11);ctx.fillStyle='#252620';ctx.fillRect(-7,-20,3,2);ctx.fillRect(4,-20,3,2);ctx.fillStyle=col;ctx.fillRect(-17,-10,6,18);ctx.fillRect(11,-10,6,18);ctx.fillRect(-10,12,7,8);ctx.fillRect(4,12,7,8);}
    else {ctx.beginPath();ctx.moveTo(0,-e.type.radius);ctx.lineTo(e.type.radius*.9,-3);ctx.lineTo(e.type.radius*.68,e.type.radius);ctx.lineTo(-e.type.radius*.68,e.type.radius);ctx.lineTo(-e.type.radius*.9,-3);ctx.closePath();ctx.fill();ctx.fillStyle='#24211f';ctx.beginPath();ctx.arc(0,-3,5,0,Math.PI*2);ctx.fill();ctx.fillStyle=e.typeIndex===1?'#d9afd9':'#f0b87b';ctx.fillRect(-4,-4,2,2);ctx.fillRect(2,-4,2,2);}
    if(e.maxHp>1){ctx.fillStyle='#171815';ctx.fillRect(-15,-e.type.radius-12,30,3);ctx.fillStyle='#d6bd7b';ctx.fillRect(-15,-e.type.radius-12,30*e.hp/e.maxHp,3);}
    // weapon windup indicator: white spark at the parry beat
    if(danger&&e.timer<difficulties[selectedDifficulty].parry+.13){ctx.fillStyle='#fff0c3';ctx.shadowBlur=16;ctx.shadowColor='#fff0c3';ctx.beginPath();ctx.arc(0,-e.type.radius-19,3.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
    ctx.restore();}
  function frame(now){const dt=Math.min(.04,(now-last)/1000||0);last=now;update(dt);draw();}

  document.querySelectorAll('#weapon-choices .choice').forEach(b=>b.addEventListener('click',()=>{if(state==='playing')return;document.querySelectorAll('#weapon-choices .choice').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');selectedWeapon=b.dataset.weapon;syncEquipment();}));
  document.querySelectorAll('#relic-choices .relic').forEach(b=>b.addEventListener('click',()=>{if(state==='playing')return;document.querySelectorAll('#relic-choices .relic').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');selectedRelic=b.dataset.relic;}));
  document.querySelectorAll('#difficulty-choices button').forEach(b=>b.addEventListener('click',()=>{if(state==='playing')return;document.querySelectorAll('#difficulty-choices button').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');selectedDifficulty=b.dataset.difficulty;$('difficulty-desc').textContent=difficulties[selectedDifficulty].desc;}));
  $('begin-run').addEventListener('click',()=>{beginRun();}); $('overlay-start').addEventListener('click',()=>{beginRun();}); $('retry-button').addEventListener('click',()=>{run++;beginRun();});
  $('sound-toggle').addEventListener('click',()=>{soundOn=!soundOn;$('sound-label').textContent=soundOn?'SOUND ON':'SOUND OFF';$('sound-icon').textContent=soundOn?'♫':'♪';});
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(movementKeys.includes(k)||k===' '||k==='j'||k==='k')e.preventDefault();keys[k]=true;if(k===' '||k==='k')parry();if(k==='j')attack();if(k==='enter'&&(state==='ready'||state==='dead')){state==='dead'?run++:null;beginRun();}});
  window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});window.addEventListener('blur',()=>{keys={};});
  canvas.addEventListener('pointerdown',e=>{if(e.button===0){if(state==='ready')beginRun();else attack();}});
  $('touch-parry').addEventListener('pointerdown',e=>{e.preventDefault();parry();});$('touch-attack').addEventListener('pointerdown',e=>{e.preventDefault();attack();});
  document.querySelectorAll('[data-move]').forEach(b=>{const keyMap={up:'w',down:'s',left:'a',right:'d'},key=keyMap[b.dataset.move];b.addEventListener('pointerdown',e=>{e.preventDefault();keys[key]=true;b.setPointerCapture(e.pointerId);});const end=e=>{keys[key]=false;};b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end);b.addEventListener('lostpointercapture',end);});
  resize(); initPlayer(); syncEquipment(); requestAnimationFrame(frame);
})();
