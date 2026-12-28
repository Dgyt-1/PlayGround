(() => {
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.querySelector('#score');
  const bestEl = document.querySelector('#best-score');
  const livesEl = document.querySelector('#lives');
  const statusEl = document.querySelector('#status-text');
  const flipButton = document.querySelector('#flip-button');
  const flipLabel = document.querySelector('#flip-label');
  const hintEl = document.querySelector('#scene-hint');
  const toastEl = document.querySelector('#toast');
  const gameOverEl = document.querySelector('#game-over');
  const soundButton = document.querySelector('#sound-toggle');
  const W = 1000, H = 570, BASE_Y = 465, START_X = 590;
  const patties = [];
  let score = 0, slips = 3, aimX = START_X, flight = null, gameOver = false;
  let toastUntil = 0, messageUntil = 0, message = '', particles = [], lastFrame = 0;
  let soundOn = true, audio = null, hoverOnCanvas = false;
  const bestKey = 'patty-stack-best';
  let best = Number(localStorage.getItem(bestKey) || 0);
  bestEl.textContent = String(best).padStart(2, '0');

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  function roundedRect(c, x, y, w, h, r) {
    c.beginPath(); c.roundRect(x, y, w, h, r);
  }
  function sound(type) {
    if (!soundOn) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type === 'miss' ? 'triangle' : 'sine';
      const now = audio.currentTime;
      osc.frequency.setValueAtTime(type === 'miss' ? 230 : type === 'flip' ? 420 : 620, now);
      if (type === 'land') osc.frequency.exponentialRampToValueAtTime(880, now + .11);
      if (type === 'miss') osc.frequency.exponentialRampToValueAtTime(110, now + .19);
      gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.07, now + .015); gain.gain.exponentialRampToValueAtTime(.0001, now + (type === 'miss' ? .21 : .15));
      osc.connect(gain); gain.connect(audio.destination); osc.start(now); osc.stop(now + .23);
    } catch (_) {}
  }
  function notify(text, duration = 1250) {
    toastEl.textContent = text; toastEl.classList.add('show'); toastUntil = performance.now() + duration;
  }
  function setMessage(text, duration = 1200) { message = text; messageUntil = performance.now() + duration; }
  function updateUI() {
    scoreEl.textContent = String(score).padStart(2, '0');
    livesEl.innerHTML = [0,1,2].map(i => `<span class="${i >= slips ? 'lost' : ''}">✦</span>`).join('');
    livesEl.setAttribute('aria-label', `${slips} slips left`);
    statusEl.textContent = gameOver ? 'SHIFT COMPLETE' : flight ? 'PATTY IN THE AIR' : messageUntil > performance.now() ? message : 'GRIDDLE\'S HOT';
    statusEl.style.color = gameOver ? '#95897a' : flight ? '#b8793d' : messageUntil > performance.now() ? '#b8793d' : '';
    flipButton.disabled = Boolean(flight || gameOver);
    flipLabel.textContent = flight ? 'IN THE AIR…' : 'FLIP THAT PATTY';
  }
  function getStackTop() {
    return BASE_Y - 24 - patties.length * 21;
  }
  function getTopWidth() { return patties.length ? patties[patties.length - 1].w : 166; }
  function getTopX() { return patties.length ? patties[patties.length - 1].x : START_X; }
  function launch() {
    if (flight || gameOver) return;
    sound('flip');
    flight = { x0: 172, y0: 384, x1: aimX, y1: getStackTop() - 8, t: 0, duration: 820, w: rand(104, 122), rotation: 0 };
    setMessage('NICE AND HOT!', 800); updateUI();
  }
  function miss() {
    slips--; sound('miss');
    notify(slips ? 'OOPS! FIND YOUR CENTER.' : 'LAST SLIP!', 1500);
    setMessage('A LITTLE OFF THE MARK', 1400);
    if (slips <= 0) finishGame();
    updateUI();
  }
  function finishGame() {
    gameOver = true;
    document.querySelector('#final-score').textContent = score;
    gameOverEl.hidden = false;
    hintEl.style.display = 'none';
    updateUI();
  }
  function landPatty(incoming) {
    const prevX = getTopX(), prevW = getTopWidth(), x = incoming.x1, w = incoming.w;
    const overlap = Math.min(prevX + prevW / 2, x + w / 2) - Math.max(prevX - prevW / 2, x - w / 2);
    const needed = Math.min(prevW, w) * .43;
    if (overlap < needed) { miss(); return; }
    const clean = Math.abs(x - prevX) < 12;
    const visibleW = Math.min(w, prevW, Math.max(48, overlap + 7));
    const center = clamp((Math.max(prevX - prevW/2, x - w/2) + Math.min(prevX + prevW/2, x + w/2)) / 2, 320, 830);
    patties.push({ x: center, w: visibleW, y: BASE_Y - 37 - score * 21, landed: performance.now() });
    score++; sound('land');
    if (score > best) { best = score; localStorage.setItem(bestKey, String(best)); bestEl.textContent = String(best).padStart(2, '0'); }
    const p = patties[patties.length - 1];
    for (let i = 0; i < 13; i++) particles.push({ x: p.x + rand(-p.w/2, p.w/2), y: p.y - 4, vx: rand(-1.9,1.9), vy: rand(-3.7,-1), life: rand(28,48), max: 48, color: ['#e9aa46','#c94331','#78936a','#f5d885'][i%4], size: rand(2,4) });
    notify(clean ? 'PERFECT FLIP!  +1' : 'STACKED!  +1', 1100);
    setMessage(clean ? 'PERFECT FLIP!' : 'STACKED!', 1100);
    if (score % 5 === 0) setTimeout(() => { if (!gameOver) notify(`${score} PATTIES HIGH! KEEP IT UP!`, 1400); }, 450);
    updateUI();
  }
  function restart() {
    score = 0; slips = 3; patties.length = 0; particles = []; flight = null; gameOver = false; aimX = START_X;
    gameOverEl.hidden = true; hintEl.style.display = ''; toastEl.classList.remove('show');
    setMessage('READY WHEN YOU ARE!', 1300); updateUI();
  }
  function pointerX(event) {
    const r = canvas.getBoundingClientRect();
    return (event.clientX - r.left) / r.width * W;
  }
  canvas.addEventListener('pointermove', e => { hoverOnCanvas = true; aimX = clamp(pointerX(e), 350, 830); });
  canvas.addEventListener('pointerleave', () => { hoverOnCanvas = false; });
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); aimX = clamp(pointerX(e), 350, 830); canvas.focus?.(); });
  flipButton.addEventListener('click', launch);
  document.querySelector('#again-button').addEventListener('click', restart);
  soundButton.addEventListener('click', () => {
    soundOn = !soundOn;
    soundButton.querySelector('.sound-label').textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';
    soundButton.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
    soundButton.classList.toggle('sound-off', !soundOn);
    if (soundOn) sound('land');
  });
  window.addEventListener('keydown', e => {
    if (['ArrowLeft','ArrowRight',' ','Spacebar'].includes(e.key)) e.preventDefault();
    if (gameOver && (e.key === 'Enter' || e.key === ' ')) { restart(); return; }
    if (e.key === 'ArrowLeft') aimX = clamp(aimX - 22, 350, 830);
    if (e.key === 'ArrowRight') aimX = clamp(aimX + 22, 350, 830);
    if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') launch();
  });

  function drawBackground() {
    const g = ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'#f7ead4'); g.addColorStop(.68,'#f1dfc1'); g.addColorStop(.69,'#d9ae78'); g.addColorStop(1,'#c9945e');
    ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
    const glow = ctx.createRadialGradient(580,240,30,580,240,480);
    glow.addColorStop(0,'#fff8e4aa'); glow.addColorStop(1,'#f2d9b900'); ctx.fillStyle=glow; ctx.fillRect(0,0,W,H);
    // Soft tiled diner wall
    ctx.strokeStyle='#cfae7b28'; ctx.lineWidth=1;
    for(let x=18; x<W; x+=100){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,337);ctx.stroke();}
    for(let y=60; y<340; y+=62){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    for(let row=0;row<4;row++){const offset=row%2?50:0;for(let x=offset+18;x<W;x+=100){ctx.beginPath();ctx.moveTo(x,yForRow(row));ctx.lineTo(x,yForRow(row)+62);ctx.stroke();}}
    function yForRow(row){return 0;}
    // Diner window with sunny panes
    ctx.save(); ctx.shadowColor='#8e683520';ctx.shadowBlur=16;
    roundedRect(ctx,60,57,190,176,8);ctx.fillStyle='#f9f2df';ctx.fill();
    roundedRect(ctx,68,65,174,160,4);ctx.fillStyle='#d9e3d4';ctx.fill();
    ctx.fillStyle='#f5d99e';ctx.beginPath();ctx.arc(196,106,23,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#e9e4c9';ctx.fillRect(68,151,174,74);
    ctx.fillStyle='#f5f0df';ctx.fillRect(149,65,7,160);ctx.fillRect(68,147,174,7);
    ctx.restore();
    // Hanging chalkboard menu
    ctx.save(); ctx.translate(835,75);ctx.rotate(.035);ctx.fillStyle='#806346';ctx.fillRect(-4,-5,118,96);roundedRect(ctx,0,0,110,84,4);ctx.fillStyle='#34473b';ctx.fill();
    ctx.fillStyle='#f1dcae';ctx.font='500 9px "DM Mono",monospace';ctx.textAlign='center';ctx.fillText('TODAY\'S SPECIAL',55,20);
    ctx.strokeStyle='#8da184';ctx.beginPath();ctx.moveTo(22,28);ctx.lineTo(88,28);ctx.stroke();
    ctx.font='700 17px Georgia,serif';ctx.fillStyle='#fff5d9';ctx.fillText('STACK',55,52);ctx.font='9px "DM Mono",monospace';ctx.fillStyle='#e5ae5b';ctx.fillText('IT TALL!',55,69);ctx.restore();
    // counter front and wood grain
    ctx.fillStyle='#a86c43';ctx.fillRect(0,426,W,144);
    ctx.fillStyle='#c28a57';ctx.fillRect(0,426,W,20);
    ctx.fillStyle='#d29b66';ctx.fillRect(0,427,W,6);
    ctx.strokeStyle='#75482e36';ctx.lineWidth=2;
    for(let i=0;i<8;i++){const y=455+i*19;ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(240,y-6,480,y+6,710,y-1);ctx.bezierCurveTo(820,y-4,915,y+5,1000,y);ctx.stroke();}
    // subtle tile/check detail across front
    ctx.fillStyle='#6f432822';for(let i=0;i<6;i++)ctx.fillRect(0,451+i*22,W,1);
    // bolts
    ctx.fillStyle='#e2b27b';[28,972].forEach(x=>{ctx.beginPath();ctx.arc(x,439,3,0,Math.PI*2);ctx.fill();});
    // little countertop sparkle motifs
    ctx.fillStyle='#ffffff44';for(const [x,y] of [[350,115],[743,275],[295,309],[777,130]]){ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();}
  }
  function drawFlame(x,y,scale=1) {
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    for(let i=0;i<3;i++){ctx.fillStyle=i===1?'#ef9b3e':'#dc6236';ctx.beginPath();ctx.moveTo((i-1)*13,0);ctx.bezierCurveTo((i-1)*17,-12,(i-1)*6,-18,(i-1)*9,-31);ctx.bezierCurveTo((i+1)*5,-24,(i+1)*15,-12,(i-1)*13,0);ctx.fill();}
    ctx.fillStyle='#f4cf70';ctx.beginPath();ctx.ellipse(0,-5,7,10,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function drawPan(now) {
    // burner and flame
    ctx.fillStyle='#7b563a';roundedRect(ctx,86,407,171,24,10);ctx.fill();
    ctx.fillStyle='#4d473c';roundedRect(ctx,96,405,148,14,7);ctx.fill();
    const pulse=1+Math.sin(now/160)*.05; drawFlame(165,408,pulse);
    // pan handle
    ctx.save();ctx.translate(202,412);ctx.rotate(-.07);roundedRect(ctx,0,-5,105,13,6);ctx.fillStyle='#403e38';ctx.fill();ctx.fillStyle='#817365';ctx.beginPath();ctx.arc(91,1,3,0,Math.PI*2);ctx.fill();ctx.restore();
    // cast iron pan
    ctx.fillStyle='#493f35';ctx.beginPath();ctx.ellipse(162,400,75,21,0,0,Math.PI*2);ctx.fill();
    const panGrad=ctx.createLinearGradient(0,384,0,418);panGrad.addColorStop(0,'#675a4c');panGrad.addColorStop(1,'#302c27');
    ctx.fillStyle=panGrad;ctx.beginPath();ctx.ellipse(162,395,72,22,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#91806c';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(162,392,63,15,0,Math.PI,Math.PI*2);ctx.stroke();
    // raw-toasty waiting patty
    ctx.fillStyle='#382b22';ctx.beginPath();ctx.ellipse(160,388,43,11,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#8e4c2e';ctx.beginPath();ctx.ellipse(160,384,43,11,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#c27442';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(160,382,31,6,0,0,Math.PI);ctx.stroke();
    // little heat waves
    ctx.strokeStyle='#fff8e58c';ctx.lineWidth=2;ctx.lineCap='round';
    for(let i=0;i<3;i++){const sx=138+i*20;ctx.beginPath();ctx.moveTo(sx,366);ctx.bezierCurveTo(sx-6,360+Math.sin(now/220+i)*2,sx+6,355,sx,348);ctx.stroke();}
  }
  function drawBun(x,baseY,w=174) {
    const h=w*.24;
    ctx.save();ctx.shadowColor='#76503245';ctx.shadowBlur=8;ctx.shadowOffsetY=5;
    roundedRect(ctx,x-w/2,baseY-h*.65,w,h*.66,13);ctx.fillStyle='#d58a3f';ctx.fill();ctx.restore();
    ctx.fillStyle='#efb45f';ctx.beginPath();ctx.ellipse(x,baseY-h*.68,w/2,h*.49,0,Math.PI,Math.PI*2);ctx.fill();
    ctx.fillStyle='#e8a653';roundedRect(ctx,x-w/2,baseY-h*.55,w,h*.48,8);ctx.fill();
    ctx.fillStyle='#f6c779';ctx.beginPath();ctx.ellipse(x,baseY-h*.57,w/2,h*.43,0,0,Math.PI);ctx.fill();
    ctx.strokeStyle='#b36f36';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x,baseY-h*.55,w/2-5,h*.34,0,.12,Math.PI-.12);ctx.stroke();
    // sesame seeds
    ctx.fillStyle='#fff0c8';for(const [dx,dy,a] of [[-34,-27,-.3],[-9,-33,.2],[19,-28,-.4],[43,-21,.3],[-48,-19,.1]]){ctx.save();ctx.translate(x+dx,baseY+dy);ctx.rotate(a);ctx.beginPath();ctx.ellipse(0,0,3.2,1.4,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  }
  function drawPatty(x,y,w,scale=1,rotation=0,alpha=1) {
    ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(scale,scale);
    const h=19;
    ctx.fillStyle='#5b3022';roundedRect(ctx,-w/2,-h/2,w,h,8);ctx.fill();
    const grad=ctx.createLinearGradient(0,-h/2,0,h/2);grad.addColorStop(0,'#a75d35');grad.addColorStop(.36,'#824329');grad.addColorStop(1,'#542b20');
    roundedRect(ctx,-w/2,-h/2,w,h-3,8);ctx.fillStyle=grad;ctx.fill();
    ctx.fillStyle='#c07745';ctx.beginPath();ctx.ellipse(0,-h/2+1,w/2-1,6.5,0,Math.PI,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#da9360';ctx.globalAlpha*=.7;ctx.lineWidth=1.3;
    for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(i*w*.19,-h/2-1);ctx.lineTo(i*w*.19+6,h/2-5);ctx.stroke();}
    ctx.globalAlpha=alpha;ctx.fillStyle='#edbd84';ctx.beginPath();ctx.ellipse(-w*.27,-h/2+1,7,1.3,-.1,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function drawSpatula(x,y,angle=0) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.strokeStyle='#423a32';ctx.lineCap='round';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-2,8);ctx.lineTo(15,37);ctx.stroke();
    ctx.strokeStyle='#82786d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-3,7);ctx.lineTo(14,34);ctx.stroke();
    ctx.fillStyle='#aaa397';ctx.beginPath();ctx.moveTo(-16,0);ctx.lineTo(15,-4);ctx.lineTo(12,10);ctx.quadraticCurveTo(-1,16,-15,10);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#d9d0c1';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-10,2);ctx.lineTo(10,1);ctx.stroke();ctx.restore();
  }
  function drawStack(now) {
    const baseX=START_X;
    // soft elliptical grounding shadow
    ctx.fillStyle='#6a482727';ctx.beginPath();ctx.ellipse(baseX,BASE_Y+1,111,10,0,0,Math.PI*2);ctx.fill();
    drawBun(baseX,BASE_Y,174);
    patties.forEach((p,i)=>{
      const bob=i===patties.length-1&&performance.now()-p.landed<220?Math.sin((performance.now()-p.landed)/220*Math.PI)*4:0;
      drawPatty(p.x,p.y-bob,p.w,1,0);
      if(i===patties.length-1&&i>0){ctx.fillStyle='#77a05e';ctx.beginPath();ctx.ellipse(p.x, p.y+1, Math.min(12,p.w*.1),2,0,0,Math.PI*2);ctx.fill();}
    });
  }
  function drawAim(now) {
    if(gameOver||flight) return;
    const top=getStackTop(), x=aimX, topX=getTopX();
    ctx.save();ctx.globalAlpha=.38;
    ctx.setLineDash([4,7]);ctx.strokeStyle='#a97044';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,128);ctx.lineTo(x,top-12);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#79573c22';ctx.beginPath();ctx.ellipse(x,top-2,Math.min(63,flight?.w/2||56),8,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=.72;ctx.strokeStyle='#bd8857';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x,top-4,48,6,0,0,Math.PI*2);ctx.stroke();
    // target brackets
    ctx.strokeStyle='#b87545';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-13,top-21);ctx.lineTo(x-13,top-27);ctx.lineTo(x-7,top-27);ctx.moveTo(x+13,top-21);ctx.lineTo(x+13,top-27);ctx.lineTo(x+7,top-27);ctx.stroke();
    ctx.restore();
    if(!hoverOnCanvas){ctx.save();ctx.globalAlpha=.8;drawSpatula(216,376,-.4);ctx.restore();}
  }
  function drawFlight(dt) {
    if(!flight)return;
    flight.t+=dt;const p=clamp(flight.t/flight.duration,0,1),e=p*p*(3-2*p);
    let x=flight.x0+(flight.x1-flight.x0)*e;
    let y=flight.y0+(flight.y1-flight.y0)*e-Math.sin(p*Math.PI)*155;
    if(flight.x1<getTopX()-getTopWidth()*.55||flight.x1>getTopX()+getTopWidth()*.55){y+=p*p*170;}
    flight.rotation=p*Math.PI*2.15;
    drawSpatula(x-1,y+12,Math.sin(p*Math.PI*2)*.42-.2);
    drawPatty(x,y,flight.w,1,flight.rotation);
    if(p>=1){const current=flight;flight=null;landPatty(current);}
  }
  function drawParticles(dt) {
    particles=particles.filter(p=>p.life>0);
    particles.forEach(p=>{p.x+=p.vx*dt/16;p.y+=p.vy*dt/16;p.vy+=.08*dt/16;p.life-=dt/16;ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;
    const now=performance.now();
    if(toastUntil&&now>toastUntil){toastEl.classList.remove('show');toastUntil=0;}
  }
  function draw(now) {
    const dt=Math.min(40,now-(lastFrame||now));lastFrame=now;
    ctx.clearRect(0,0,W,H);
    drawBackground();drawPan(now);drawStack(now);drawAim(now);drawFlight(dt);drawParticles(dt);
    // warm gleam on the counter lip
    ctx.fillStyle='#ffe0a94c';ctx.fillRect(0,426,W,2);
    updateUI();
    requestAnimationFrame(draw);
  }
  updateUI();requestAnimationFrame(draw);
})();
