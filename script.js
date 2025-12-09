// ------------------ CONFIG + DOM ------------------
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const startBtn = document.getElementById('startBtn');
const retryBtn = document.getElementById('retryBtn');
const menu = document.getElementById('menu');
const gameArea = document.getElementById('gameArea');
const gameOverCard = document.getElementById('gameOver');
const backBtn = document.getElementById('backBtn');

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const gestureEl = document.getElementById('gesture');
const finalScoreEl = document.getElementById('finalScore');

// canvas logical size
const W = canvas.width = 900;
const H = canvas.height = 600;

// ------------------ GAME STATE ------------------
let running = false;
let puntaje = 0;
let vidas = 3;
let globos = [];
let ultimo_spawn = 0;
let tiempo_spawn = 1200; // ms inicial

// ✔ nuevo sistema de niveles
let nivel = 1;
let globos_reventados = 0;

let mano_x = -1, mano_y = -1;
let gesto_actual = 'NINGUNO';
let last_gesture = 'NINGUNO';
let lastLandmarks = null;

let slow_end = 0;
let powerup_double_end = 0;

// ------------------ ASSETS ------------------
const imgRed = new Image(); imgRed.src = 'globo_color.png';
const imgBlack = new Image(); imgBlack.src = 'globo_negro.png';

// ------------------ UTIL: creación y lógica globos ------------------
function crearGlobo(){
  const tipo = Math.random() < 0.7 ? 'red' : 'black';
  const x = 60 + Math.random() * (W - 120);
  const y = H + 60;
  const scale = 0.12 + Math.random() * 0.18;
  const w = Math.max(28, Math.floor((tipo==='red' ? (imgRed.width||120) : (imgBlack.width||120)) * scale));
  const h = Math.max(36, Math.floor((tipo==='red' ? (imgRed.height||160) : (imgBlack.height||160)) * scale));
  const speed = 1.4 + Math.random()*1.6;
  return {x,y,w,h,tipo,speed};
}

// ✔ YA NO SE USA CON PALMA — ahora solo niveles
function aumentarDificultad(){
  tiempo_spawn = Math.max(450, tiempo_spawn - 80);
  for (let g of globos) g.speed += 0.2;
}

// ✔ NUEVO SISTEMA DE NIVELES
function checkLevelUp(){
  if (globos_reventados >= 5){
    globos_reventados = 0;
    nivel++;

    // aumento real de dificultad
    tiempo_spawn = Math.max(400, tiempo_spawn - 120);
    for (let g of globos) g.speed += 0.35;

    console.log("SUBISTE A NIVEL:", nivel);
  }
}

// ------------------ GESTOS ------------------
function distLM(a,b) { return Math.hypot(a.x-b.x, a.y-b.y); }
function fingerUp(tip,dip,pip,mcp,lm){ return lm[tip].y < lm[dip].y && lm[dip].y < lm[pip].y && lm[pip].y < lm[mcp].y; }

function detectar_gesto(lm){
  const indexUp = fingerUp(8,7,6,5,lm);
  const middleUp = fingerUp(12,11,10,9,lm);
  const ringUp = fingerUp(16,15,14,13,lm);
  const pinkyUp = fingerUp(20,19,18,17,lm);

  const thumbExtended = lm[4].x < lm[3].x ? false : true;
  const palm = lm[9];
  let dedos_cerrados = 0;

  if (distLM(lm[8],palm) < 0.12) dedos_cerrados++;
  if (distLM(lm[12],palm) < 0.12) dedos_cerrados++;
  if (distLM(lm[16],palm) < 0.12) dedos_cerrados++;
  if (distLM(lm[20],palm) < 0.12) dedos_cerrados++;

  if (dedos_cerrados >= 3 && distLM(lm[4],palm) < 0.08) return 'PUNO';
  if (indexUp && middleUp && !ringUp && !pinkyUp) return 'ARRIBA';
  if (indexUp && thumbExtended && !middleUp && !ringUp && !pinkyUp) return 'L';
  if (indexUp && middleUp && ringUp && pinkyUp && thumbExtended) return 'PALMA';

  return 'NINGUNO';
}

// ------------------ DIBUJADO Y LOGICA GLOBOS ------------------
function dibujar_globos(){
  const now = performance.now();
  const velocidad_factor = now < slow_end ? 0.45 : 1.0;

  for (let i = globos.length-1; i>=0; i--){
    const g = globos[i];
    g.y -= g.speed * velocidad_factor;

    if (g.tipo === 'red'){
      if (imgRed.complete) ctx.drawImage(imgRed, g.x - g.w/2, g.y - g.h/2, g.w, g.h);
      else { ctx.beginPath(); ctx.fillStyle='#ff5b5b'; ctx.arc(g.x,g.y,24,0,2*Math.PI); ctx.fill(); }
    } else {
      if (imgBlack.complete) ctx.drawImage(imgBlack, g.x - g.w/2, g.y - g.h/2, g.w, g.h);
      else { ctx.beginPath(); ctx.fillStyle='#222'; ctx.arc(g.x,g.y,22,0,2*Math.PI); ctx.fill(); }
    }

    // colisiones
    if (mano_x !== -1 && mano_y !== -1){
      const dx = mano_x - g.x, dy = mano_y - g.y;
      const dpx = Math.sqrt(dx*dx + dy*dy);

      if (dpx < 36){
        if (gesto_actual === 'PUNO'){
          if (g.tipo === 'red') {
            puntaje += (performance.now() < powerup_double_end) ? 2 : 1;
            globos_reventados++;
            checkLevelUp();
          } else {
            vidas--;
          }
          globos.splice(i,1); continue;
        }

        if (gesto_actual === 'L' && g.tipo === 'black'){
          puntaje += 1;
          globos_reventados++;
          checkLevelUp();
          globos.splice(i,1); continue;
        }
      }
    }

    // palma: SOLO elimina negros, NO sube dificultad
    if (gesto_actual === 'PALMA' && g.tipo === 'black' && g.y > H*0.25 && g.y < H*0.7){
      puntaje += 2;
      globos_reventados++;
      checkLevelUp();
      globos.splice(i,1); continue;
    }

    if (gesto_actual === 'ARRIBA' && g.y < 140){
      g.y += 5;
    }

    if (g.y < -40 && g.tipo === 'red'){
      vidas--;
      globos.splice(i,1);
    }
  }
}

// ------------------ DRAW HUD + LANDMARKS ------------------
function drawHUD(){
  ctx.font = '18px Arial';
  ctx.fillStyle = 'white';
  ctx.fillText('Puntaje: ' + puntaje, 18, H - 20);
  ctx.fillText('Vidas: ' + vidas, W - 120, H - 20);
  ctx.fillText('Nivel: ' + nivel, W/2 - 40, H - 20);

  if (performance.now() < powerup_double_end){
    ctx.fillStyle = '#ffe78a';
    ctx.fillText('POWER: x2 activo', 18, 30);
  }
  if (performance.now() < slow_end){
    ctx.fillStyle = '#99f0ff';
    ctx.fillText('SLOW MODE', W/2 - 40, 30);
  }
}

// ------------------ MEDIAPIPE HANDS ------------------
const hands = new Hands({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.45,
  minTrackingConfidence: 0.45
});

hands.onResults((results) => {
  if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0){
    lastLandmarks = null;
    gesto_actual = 'NINGUNO';
    mano_x = -1; mano_y = -1;
    return;
  }

  const lm = results.multiHandLandmarks[0];
  lastLandmarks = lm;

  const nuevo = detectar_gesto(lm);

  if (nuevo !== last_gesture){
    if (nuevo === 'L') powerup_double_end = performance.now() + 5000;
    if (nuevo === 'ARRIBA') slow_end = performance.now() + 3000;
    // ✔ PALMA YA NO AUMENTA DIFICULTAD
    last_gesture = nuevo;
  }
  gesto_actual = nuevo;

  const pxRaw = lm[9].x * W;
  const py = lm[9].y * H;

  mano_x = W - pxRaw;
  mano_y = py;
});

// Camera util
const camera = new Camera(video, {
  onFrame: async () => {
    const tmp = document.createElement('canvas');
    tmp.width = video.videoWidth || W;
    tmp.height = video.videoHeight || H;
    const tctx = tmp.getContext('2d');
    tctx.filter = 'brightness(1.4) contrast(1.05)';
    tctx.drawImage(video, 0, 0, tmp.width, tmp.height);
    await hands.send({ image: tmp });
  },
  width: 1280,
  height: 720
});

// ------------------ MAIN LOOP ------------------
async function loop() {
  if (video.readyState >= 2) {
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(video, -W, 0, W, H);
    ctx.restore();
  } else {
    ctx.fillStyle = '#00131a';
    ctx.fillRect(0, 0, W, H);
  }

  if (lastLandmarks) {
    ctx.save();
    ctx.scale(-1, 1);
    ctx.translate(-W, 0);
    drawConnectors(ctx, lastLandmarks, HAND_CONNECTIONS, { color: '#00FFAA', lineWidth: 2 });
    drawLandmarks(ctx, lastLandmarks, { color: '#FF4060', lineWidth: 2 });
    ctx.restore();
  }

  const now = performance.now();
  if (running && now - ultimo_spawn > tiempo_spawn) {
    globos.push(crearGlobo());
    ultimo_spawn = now;
  }

  dibujar_globos();
  drawHUD();

  scoreEl.textContent = puntaje;
  livesEl.textContent = vidas;
  gestureEl.textContent = gesto_actual;

  if (vidas <= 0 && running) {
    running = false;
    gameOverCard.style.display = 'block';
    finalScoreEl.textContent = puntaje;
    retryBtn.style.display = 'none';
  }

  requestAnimationFrame(loop);
}

// ------------------ UI / Events ------------------
startBtn.addEventListener('click', async () => {
  menu.style.display = 'none';
  gameArea.style.display = 'block';
  gameOverCard.style.display = 'none';

  puntaje = 0;
  vidas = 3;
  nivel = 1;
  globos = [];
  globos_reventados = 0;

  ultimo_spawn = performance.now(); 
  running = true;

  tiempo_spawn = 1200;

  try {
    await camera.start();
  } catch (e) {
    alert('No se pudo iniciar la cámara. Revisa permisos.');
    console.error(e);
  }
});

retryBtn.addEventListener('click', () => location.reload());
backBtn.addEventListener('click', () => location.reload());

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !running) startBtn.click();
});

camera.start().then(() => {
  loop();
}).catch(e => {
  alert('No se pudo iniciar la cámara. Revisa permisos.');
  console.error(e);
});
