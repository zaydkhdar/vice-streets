const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const body = document.body;

document.getElementById('start-btn').addEventListener('click', async () => {
    try {
        if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch (err) {}
    document.getElementById('start-screen').style.display = 'none';
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    initGame();
    requestAnimationFrame(loop);
});

let W, H;
window.addEventListener('resize', () => { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; });

const TILE_SIZE = 100;
const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 3000;

const map = [];
for (let y = 0; y < WORLD_HEIGHT / TILE_SIZE; y++) {
    let row = [];
    for (let x = 0; x < WORLD_WIDTH / TILE_SIZE; x++) {
        if (x % 4 === 0 || x % 4 === 1 || y % 4 === 0 || y % 4 === 1) row.push(0);
        else row.push(1);
    }
    map.push(row);
}

// --- STORY DATA ---
let cash = 0;
let missionStage = 0;
const dinerLocation = { x: 2200, y: 1200 }; // Target for mission 1

const player = {
    x: 1650, y: 1650, radius: 15, 
    speed: 3.5, angle: 0, 
    hp: 100, maxHp: 100, 
    isDriving: false, activeVehicle: null
};

let cars = [];
let peds = [];
let police = [];
let bullets = [];
let particles = [];
const camera = { x: 0, y: 0 };

let wantedLevel = 0;
let lastShotTime = 0;
let muzzleFlash = 0;
let policeSpawnTimer = 0; // Controls spawn rate

function initGame() {
    cars = [
        { x: 1800, y: 1650, w: 50, h: 25, angle: 0, speed: 0, color: '#ff0055' },
        { x: 1650, y: 1400, w: 50, h: 25, angle: Math.PI/2, speed: 0, color: '#00e5ff' }
    ];
    for(let i=0; i<30; i++) spawnPed();
    updateHUD();
}

function spawnPed() {
    let px = Math.random() * WORLD_WIDTH; let py = Math.random() * WORLD_HEIGHT;
    if (map[Math.floor(py/TILE_SIZE)] && map[Math.floor(py/TILE_SIZE)][Math.floor(px/TILE_SIZE)] === 0) {
        peds.push({ x: px, y: py, radius: 10, hp: 20, angle: Math.random() * Math.PI * 2, speed: 1 });
    }
}

function spawnPolice() {
    let px = player.x + (Math.random() > 0.5 ? 600 : -600);
    let py = player.y + (Math.random() > 0.5 ? 600 : -600);
    police.push({ x: px, y: py, radius: 12, hp: 50, speed: 5, lastShot: 0 });
}

let joyActive = false; let joyStart = {x: 0, y: 0}; let joyMove = {x: 0, y: 0};
let isBraking = false;
const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');
const btnEnter = document.getElementById('btn-enter');
const btnBrake = document.getElementById('btn-brake');
const btnShoot = document.getElementById('btn-shoot');

joyBase.addEventListener('touchstart', (e) => { e.preventDefault(); joyActive = true; const r = joyBase.getBoundingClientRect(); joyStart = { x: r.left + r.width/2, y: r.top + r.height/2 }; });
window.addEventListener('touchmove', (e) => { if (!joyActive) return; e.preventDefault(); const t = e.touches[0]; let dx = t.clientX - joyStart.x; let dy = t.clientY - joyStart.y; let d = Math.hypot(dx, dy); if (d > 50) { dx = (dx/d)*50; dy = (dy/d)*50; } joyKnob.style.transform = `translate(${dx}px, ${dy}px)`; joyMove = { x: dx/50, y: dy/50 }; }, {passive: false});
window.addEventListener('touchend', () => { joyActive = false; joyMove = { x: 0, y: 0 }; joyKnob.style.transform = `translate(0px, 0px)`; });
btnEnter.addEventListener('touchstart', (e) => { e.preventDefault(); toggleCar(); });
btnBrake.addEventListener('touchstart', (e) => { e.preventDefault(); isBraking = true; });
btnBrake.addEventListener('touchend', (e) => { e.preventDefault(); isBraking = false; });
btnShoot.addEventListener('touchstart', (e) => { e.preventDefault(); shoot(); });

function toggleCar() {
    if (player.isDriving) {
        player.isDriving = false;
        player.x = player.activeVehicle.x + Math.cos(player.activeVehicle.angle + Math.PI/2) * 50;
        player.y = player.activeVehicle.y + Math.sin(player.activeVehicle.angle + Math.PI/2) * 50;
        player.activeVehicle = null; btnBrake.style.display = 'none'; btnEnter.innerText = 'ENTER';
    } else {
        let nearestCar = null; let minDist = 80;
        for (let c of cars) { let d = Math.hypot(c.x - player.x, c.y - player.y); if (d < minDist) { minDist = d; nearestCar = c; } }
        if (nearestCar) {
            player.isDriving = true; player.activeVehicle = nearestCar;
            btnBrake.style.display = 'block'; btnEnter.innerText = 'EXIT';
        }
    }
}

function shoot() {
    if (Date.now() - lastShotTime < 200) return;
    lastShotTime = Date.now(); muzzleFlash = 3;
    body.classList.remove('shake'); void body.offsetWidth; body.classList.add('shake');
    bullets.push({ x: player.x + Math.cos(player.angle) * 25, y: player.y + Math.sin(player.angle) * 25, vx: Math.cos(player.angle) * 18, vy: Math.sin(player.angle) * 18, life: 50 });
}

function createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) particles.push({ x: x, y: y, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, life: 1, color: color });
}

function isColliding(x, y, radius) {
    if (x < radius || x > WORLD_WIDTH - radius || y < radius || y > WORLD_HEIGHT - radius) return true;
    let checkX = Math.floor(x / TILE_SIZE); let checkY = Math.floor(y / TILE_SIZE);
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            if (map[checkY + j] && map[checkY + j][checkX + i] === 1) {
                let bx = (checkX + i) * TILE_SIZE; let by = (checkY + j) * TILE_SIZE;
                let cX = Math.max(bx, Math.min(x, bx + TILE_SIZE)); let cY = Math.max(by, Math.min(y, by + TILE_SIZE));
                let dX = x - cX; let dY = y - cY;
                if ((dX * dX + dY * dY) < (radius * 0.5) * (radius * 0.5)) return true;
            }
        }
    }
    return false;
}

function updateHUD() {
    document.getElementById('money').innerText = `$${cash}`;
    document.getElementById('health-fill').style.width = Math.max(0, (player.hp / player.maxHp * 100)) + '%';
    document.getElementById('wanted').innerText = '★'.repeat(wantedLevel) + '☆'.repeat(5 - wantedLevel);
    
    let obj = document.getElementById('objective');
    if (missionStage === 0) obj.innerText = "MISSION: Go to Neon Diner";
    if (missionStage === 1) obj.innerText = "MISSION: Completed. Roam free.";
}

function update(dt) {
    if (muzzleFlash > 0) muzzleFlash -= 1 * (dt / 16);

    // MISSION CHECK
    if (missionStage === 0) {
        let distToDiner = Math.hypot(player.x - dinerLocation.x, player.y - dinerLocation.y);
        if (distToDiner < 100) {
            missionStage = 1;
            cash += 500;
            alert("JJ: 'I made it to the diner. +$500.'");
            updateHUD();
        }
    }

    if (player.isDriving) {
        let car = player.activeVehicle;
        let joyMag = Math.hypot(joyMove.x, joyMove.y);
        
        // FIXED CAR PHYSICS (Slower, smoother)
        if (joyMag > 0.1) {
            let targetAngle = Math.atan2(joyMove.y, joyMove.x);
            let angleDiff = targetAngle - car.angle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            
            car.angle += angleDiff * 0.12 * (dt / 16); 
            car.speed += 0.2 * (dt / 16); 
        } else { 
            car.speed *= 0.97; 
        }
        
        if (isBraking) car.speed *= 0.85;
        
        // MAX SPEED FIXED
        car.speed = Math.max(-3, Math.min(9, car.speed)); 
        
        let nextX = car.x + Math.cos(car.angle) * car.speed * (dt / 16);
        let nextY = car.y + Math.sin(car.angle) * car.speed * (dt / 16);
        if (!isColliding(nextX, nextY, 40)) { car.x = nextX; car.y = nextY; } else { car.speed *= -0.4; }
        
        player.x = car.x; player.y = car.y; player.angle = car.angle;
    } else {
        let dx = joyMove.x * player.speed * (dt / 16); let dy = joyMove.y * player.speed * (dt / 16);
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
            player.angle = Math.atan2(dy, dx);
            let nextX = player.x + dx; let nextY = player.y + dy;
            if (!isColliding(nextX, player.y, player.radius)) player.x = nextX;
            if (!isColliding(player.x, nextY, player.radius)) player.y = nextY;
        }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i]; b.x += b.vx * (dt / 16); b.y += b.vy * (dt / 16); b.life--;
        let hit = false;
        for (let j = peds.length - 1; j >= 0; j--) {
            let p = peds[j];
            if (Math.hypot(b.x - p.x, b.y - p.y) < p.radius + 5) {
                peds.splice(j, 1); createParticles(p.x, p.y, 'red', 5);
                wantedLevel = Math.min(5, wantedLevel + 1); updateHUD(); hit = true; break;
            }
        }
        if (!hit) {
            for (let j = police.length - 1; j >= 0; j--) {
                let p = police[j];
                if (Math.hypot(b.x - p.x, b.y - p.y) < p.radius + 5) {
                    p.hp -= 25; createParticles(p.x, p.y, '#00e5ff', 3);
                    if (p.hp <= 0) police.splice(j, 1);
                    hit = true; break;
                }
            }
        }
        if (!hit && isColliding(b.x, b.y, 2)) hit = true;
        if (hit || b.life <= 0) bullets.splice(i, 1);
    }

    peds.forEach(p => {
        p.x += Math.cos(p.angle) * p.speed * (dt / 16); p.y += Math.sin(p.angle) * p.speed * (dt / 16);
        if (isColliding(p.x, p.y, p.radius)) p.angle += Math.PI;
        if (Math.random() < 0.01) p.angle = Math.random() * Math.PI * 2;
    });

    // FIXED POLICE SPAWN RATE
    if (wantedLevel > 0) {
        policeSpawnTimer += dt;
        if (policeSpawnTimer > 3000 && police.length < wantedLevel * 2) { // Spawns every 3 seconds
            spawnPolice();
            policeSpawnTimer = 0;
        }
    } else {
        policeSpawnTimer = 0;
    }

    police.forEach(p => {
        let dx = player.x - p.x; let dy = player.y - p.y; let dist = Math.hypot(dx, dy);
        if (dist > 120) {
            let angle = Math.atan2(dy, dx);
            p.x += Math.cos(angle) * p.speed * (dt / 16); p.y += Math.sin(angle) * p.speed * (dt / 16);
        } else {
            if (Date.now() - p.lastShot > 800) { 
                p.lastShot = Date.now();
                let angle = Math.atan2(dy, dx);
                bullets.push({ x: p.x, y: p.y, vx: Math.cos(angle)*14, vy: Math.sin(angle)*14, life: 60, enemy: true });
            }
        }
    });

    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i];
        if (b.enemy && Math.hypot(b.x - player.x, b.y - player.y) < player.radius + 10) {
            player.hp -= 10; createParticles(player.x, player.y, 'red', 5);
            bullets.splice(i, 1); updateHUD();
            body.classList.remove('shake'); void body.offsetWidth; body.classList.add('shake');
            if (player.hp <= 0) die();
        }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i]; p.x += p.vx * (dt / 16); p.y += p.vy * (dt / 16); p.life -= 0.05 * (dt/16);
        if (p.life <= 0) particles.splice(i, 1);
    }

    let targetCamX = player.x - W / 2; let targetCamY = player.y - H / 2;
    camera.x += (targetCamX - camera.x) * 0.1 * (dt / 16);
    camera.y += (targetCamY - camera.y) * 0.1 * (dt / 16);
}

function die() {
    player.hp = player.maxHp; player.x = 1650; player.y = 1650;
    player.isDriving = false; player.activeVehicle = null;
    wantedLevel = 0; police = [];
    btnBrake.style.display = 'none'; btnEnter.innerText = 'ENTER';
    updateHUD(); alert("WASTED! You respawned at the hospital.");
}

function draw() {
    // ORANGE SUNSET LIGHTING
    let grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2b0f1c'); // Deep purple
    grad.addColorStop(0.5, '#4a1c0f'); // Rust red
    grad.addColorStop(1, '#0a0a0f'); // Dark bottom
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    ctx.save(); ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    
    // Draw Map
    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            let px = x * TILE_SIZE; let py = y * TILE_SIZE;
            if (map[y][x] === 0) {
                // Road (Warm tint)
                ctx.fillStyle = '#1a1416'; ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                // Yellow Road Lines
                ctx.fillStyle = '#a67c00'; 
                ctx.fillRect(px + TILE_SIZE/2 - 2, py, 4, TILE_SIZE/2 - 10);
                ctx.fillRect(px + TILE_SIZE/2 - 2, py + TILE_SIZE/2 + 10, 4, TILE_SIZE/2 - 10);
            } else {
                // Building Shadow (Warm dark)
                ctx.fillStyle = 'rgba(20,0,0,0.6)';
                ctx.fillRect(px + 15, py + 15, TILE_SIZE, TILE_SIZE);
                
                // Building (Warm brick)
                ctx.fillStyle = '#332225'; ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                
                // Building Windows (Sunset Reflection)
                ctx.fillStyle = 'rgba(255, 170, 0, 0.3)'; 
                ctx.fillRect(px + 10, py + 10, 20, 20); ctx.fillRect(px + 70, py + 10, 20, 20);
                ctx.fillRect(px + 10, py + 70, 20, 20); ctx.fillRect(px + 70, py + 70, 20, 20);
                
                // Neon Trim
                ctx.strokeStyle = 'rgba(255,0,85,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            }
        }
    }

    // DRAW MISSION MARKER
    if (missionStage === 0) {
        ctx.fillStyle = 'rgba(255, 204, 0, 0.3)';
        ctx.beginPath(); ctx.arc(dinerLocation.x, dinerLocation.y, 80 + Math.sin(Date.now()/200)*10, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#ffcc00'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(dinerLocation.x, dinerLocation.y, 80, 0, Math.PI*2); ctx.stroke();
        
        // Diner Text
        ctx.fillStyle = '#ffcc00'; ctx.font = '20px VT323'; ctx.textAlign = 'center';
        ctx.fillText("NEON DINER", dinerLocation.x, dinerLocation.y - 90);
    }
    
    // Cars
    cars.forEach(car => {
        ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-car.w/2 + 5, -car.h/2 + 5, car.w, car.h);
        ctx.fillStyle = car.color; ctx.shadowBlur = 10; ctx.shadowColor = car.color;
        ctx.fillRect(-car.w/2, -car.h/2, car.w, car.h);
        ctx.fillStyle = '#111'; ctx.fillRect(-5, -car.h/2 + 3, 15, car.h - 6);
        // Headlights
        ctx.fillStyle = 'rgba(255, 200, 100, 0.2)';
        ctx.beginPath(); ctx.moveTo(car.w/2, -car.h/2 + 5); ctx.lineTo(car.w/2 + 60, -30); ctx.lineTo(car.w/2 + 60, 30); ctx.lineTo(car.w/2, car.h/2 - 5); ctx.fill();
        ctx.fillStyle = '#ffcc00';
        ctx.fillRect(car.w/2 - 4, -car.h/2 + 3, 4, 6); ctx.fillRect(car.w/2 - 4, car.h/2 - 9, 4, 6);
        ctx.restore();
    });

    // Peds
    peds.forEach(p => {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(p.x + 3, p.y + 3, p.radius, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#ffcc00'; ctx.shadowBlur = 5; ctx.shadowColor = '#ffcc00';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2); ctx.fill();
    });

    // Police
    police.forEach(p => {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(p.x + 3, p.y + 3, p.radius, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#00e5ff'; ctx.shadowBlur = 10; ctx.shadowColor = '#00e5ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2); ctx.fill();
    });

    // Bullets
    bullets.forEach(b => {
        ctx.fillStyle = b.enemy ? '#00e5ff' : '#ffcc00';
        ctx.shadowBlur = 8; ctx.shadowColor = ctx.fillStyle;
        ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx*1.5, b.y - b.vy*1.5); ctx.stroke();
    });

    // Player
    if (!player.isDriving) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(player.x + 4, player.y + 4, player.radius, 0, Math.PI*2); ctx.fill();
        ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle);
        ctx.fillStyle = '#00ff66'; ctx.shadowBlur = 15; ctx.shadowColor = '#00ff66';
        ctx.beginPath(); ctx.arc(0, 0, player.radius, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(0, -4, player.radius + 8, 8);
        if (muzzleFlash > 0) {
            ctx.fillStyle = '#ffcc00';
            ctx.beginPath(); ctx.moveTo(player.radius + 5, -10); ctx.lineTo(player.radius + 30, 0); ctx.lineTo(player.radius + 5, 10); ctx.fill();
        }
        ctx.restore();
    }

    particles.forEach(p => {
        ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI*2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    
    ctx.restore();
}

let lastTime = performance.now();
function loop(currentTime) {
    let dt = currentTime - lastTime; lastTime = currentTime;
    if (dt > 100) dt = 100;
    update(dt); draw();
    requestAnimationFrame(loop);
    }
