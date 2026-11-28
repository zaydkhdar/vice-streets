// ==========================================
// VICE STREETS 2D: THE CAMPAIGN
// Engine, Physics, AI, and Story Mode
// ==========================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const body = document.body;

let W, H;
let gameState = {
    active: false,
    paused: false,
    missionIndex: 0,
    missionData: null,
    cash: 0,
    wantedLevel: 0,
    time: 0
};

// --- INPUT SYSTEM ---
let joyActive = false;
let joyStart = {x: 0, y: 0};
let joyMove = {x: 0, y: 0};
let isShooting = false;
let isBraking = false;

const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');
const btnEnter = document.getElementById('btn-enter');
const btnBrake = document.getElementById('btn-brake');
const btnShoot = document.getElementById('btn-shoot');

// --- WORLD SETUP ---
const TILE_SIZE = 100;
const WORLD_WIDTH = 4000;
const WORLD_HEIGHT = 4000;
const map = [];

// Generate city grid (4x4 blocks: 2 road, 2 building)
for (let y = 0; y < WORLD_HEIGHT / TILE_SIZE; y++) {
    let row = [];
    for (let x = 0; x < WORLD_WIDTH / TILE_SIZE; x++) {
        if (x % 4 === 0 || x % 4 === 1 || y % 4 === 0 || y % 4 === 1) {
            row.push(0); // Road
        } else {
            row.push(1); // Building
        }
    }
    map.push(row);
}

// --- ENTITIES ---
const player = {
    x: 1650, y: 1650, radius: 15, speed: 4.2,
    angle: 0, aimAngle: 0,
    hp: 100, maxHp: 100,
    isDriving: false, activeVehicle: null,
    fireRate: 200, lastShot: 0, damage: 25
};

let cars = [];
let enemies = [];
let police = [];
let bullets = [];
let particles = [];
const camera = { x: 0, y: 0 };

// --- STORY MISSIONS DATA ---
const missions = [
    {
        title: "MISSION 1: Fresh Out",
        desc: "Meet your contact at the Diner.",
        target: { x: 2500, y: 1500 },
        spawnEnemies: 0,
        reward: 500,
        complete: () => checkDistance(2500, 1500, 100)
    },
    {
        title: "MISSION 2: Wheels",
        desc: "Steal the Cyan sports car at the docks.",
        target: { x: 800, y: 2800 },
        spawnEnemies: 0,
        reward: 800,
        complete: () => player.isDriving && player.activeVehicle && player.activeVehicle.color === '#00e5ff' && checkDistance(800, 2800, 200)
    },
    {
        title: "MISSION 3: The Cleanup",
        desc: "Eliminate 5 thugs at the construction site.",
        target: { x: 3200, y: 3200 },
        spawnEnemies: 5,
        reward: 1200,
        complete: () => enemies.length === 0 && checkDistance(3200, 3200, 200)
    },
    {
        title: "MISSION 4: Heat",
        desc: "Survive the police ambush for 30 seconds.",
        target: { x: 2000, y: 2000 },
        spawnEnemies: 0,
        reward: 1500,
        onStart: () => { gameState.wantedLevel = 3; },
        complete: () => gameState.time > 30 && gameState.wantedLevel === 0
    },
    {
        title: "MISSION 5: The Boss",
        desc: "Kill the Cartel Boss at the mansion.",
        target: { x: 500, y: 500 },
        spawnEnemies: 1, // Spawns boss
        reward: 5000,
        complete: () => enemies.length === 0 && checkDistance(500, 500, 200)
    },
    {
        title: "MISSION 6: Getaway",
        desc: "Lose the 5-star wanted level.",
        target: null,
        spawnEnemies: 0,
        reward: 2000,
        onStart: () => { gameState.wantedLevel = 5; },
        complete: () => gameState.wantedLevel === 0
    },
    {
        title: "MISSION 7: Delivery",
        desc: "Drive to the drop-off point across town.",
        target: { x: 3800, y: 800 },
        spawnEnemies: 0,
        reward: 3000,
        complete: () => player.isDriving && checkDistance(3800, 800, 150)
    },
    {
        title: "MISSION 8: Warzone",
        desc: "Survive 10 heavily armed thugs.",
        target: { x: 1500, y: 3500 },
        spawnEnemies: 10,
        reward: 4500,
        complete: () => enemies.length === 0
    },
    {
        title: "MISSION 9: Revenge",
        desc: "Take out the rival gang leader.",
        target: { x: 3500, y: 3500 },
        spawnEnemies: 1,
        reward: 8000,
        onStart: () => { gameState.wantedLevel = 4; },
        complete: () => enemies.length === 0 && checkDistance(3500, 3500, 150)
    },
    {
        title: "MISSION 10: Endgame",
        desc: "Escape the city. Survive the final wave.",
        target: { x: 200, y: 200 },
        spawnEnemies: 15,
        reward: 10000,
        onStart: () => { gameState.wantedLevel = 5; },
        complete: () => enemies.length === 0 && checkDistance(200, 200, 150)
    }
];

// --- HELPER FUNCTIONS ---
function checkDistance(tx, ty, range) {
    return Math.hypot(player.x - tx, player.y - ty) < range;
}

function startMission(index) {
    if (index >= missions.length) {
        document.getElementById('mission-title').innerText = "GAME COMPLETE";
        document.getElementById('mission-desc').innerText = "You own the streets.";
        return;
    }
    
    // CLEAR PREVIOUS ENTITIES
    enemies = [];
    police = [];
    bullets = [];
    particles = [];
    
    gameState.missionIndex = index;
    gameState.missionData = missions[index];
    gameState.time = 0;
    gameState.wantedLevel = 0;
    
    document.getElementById('mission-title').innerText = gameState.missionData.title;
    document.getElementById('mission-desc').innerText = gameState.missionData.desc;
    
    if (gameState.missionData.onStart) gameState.missionData.onStart();
    
    // Spawn enemies
    if (gameState.missionData.spawnEnemies > 0 && gameState.missionData.target) {
        for (let i = 0; i < gameState.missionData.spawnEnemies; i++) {
            let isBoss = gameState.missionIndex === 4 || gameState.missionIndex === 8;
            spawnEnemy(
                gameState.missionData.target.x + (Math.random() - 0.5) * 400,
                gameState.missionData.target.y + (Math.random() - 0.5) * 400,
                isBoss
            );
        }
    }
    updateHUD();
}

function completeMission() {
    gameState.cash += gameState.missionData.reward;
    updateHUD();
    startMission(gameState.missionIndex + 1);
}

// --- INITIALIZATION ---
document.getElementById('start-btn').addEventListener('click', async () => {
    try {
        if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch (err) {}
    
    document.getElementById('start-screen').style.display = 'none';
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    gameState.active = true;
    
    // Initial setup
    cars = [];
    cars.push({ x: 1800, y: 1650, w: 50, h: 25, angle: 0, speed: 0, color: '#ff0055' });
    cars.push({ x: 800, y: 2800, w: 50, h: 25, angle: Math.PI/2, speed: 0, color: '#00e5ff' }); // Mission 2 target
    
    startMission(0);
    requestAnimationFrame(loop);
});

window.addEventListener('resize', () => { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; });

// --- INPUT LISTENERS ---
joyBase.addEventListener('touchstart', (e) => { 
    e.preventDefault(); joyActive = true; 
    const r = joyBase.getBoundingClientRect(); 
    joyStart = { x: r.left + r.width/2, y: r.top + r.height/2 }; 
});

window.addEventListener('touchmove', (e) => { 
    if (!joyActive) return; 
    e.preventDefault(); 
    const t = e.touches[0]; 
    let dx = t.clientX - joyStart.x; 
    let dy = t.clientY - joyStart.y; 
    let d = Math.hypot(dx, dy); 
    if (d > 50) { dx = (dx/d)*50; dy = (dy/d)*50; } 
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`; 
    joyMove = { x: dx/50, y: dy/50 }; 
}, {passive: false});

window.addEventListener('touchend', () => { 
    joyActive = false; joyMove = { x: 0, y: 0 }; 
    joyKnob.style.transform = `translate(0px, 0px)`; 
    isShooting = false; // Fix: Reset shooting on finger lift
    isBraking = false;  // Fix: Reset braking on finger lift
});

// Fix: Ensure inputs don't stick if finger slides off button
btnShoot.addEventListener('touchstart', (e) => { e.preventDefault(); isShooting = true; });
btnShoot.addEventListener('touchend', (e) => { e.preventDefault(); isShooting = false; });
btnShoot.addEventListener('touchcancel', (e) => { e.preventDefault(); isShooting = false; });

btnBrake.addEventListener('touchstart', (e) => { e.preventDefault(); isBraking = true; });
btnBrake.addEventListener('touchend', (e) => { e.preventDefault(); isBraking = false; });
btnBrake.addEventListener('touchcancel', (e) => { e.preventDefault(); isBraking = false; });

btnEnter.addEventListener('touchstart', (e) => { e.preventDefault(); toggleCar(); });

// --- LOGIC SYSTEMS ---
function toggleCar() {
    if (player.isDriving) {
        player.isDriving = false;
        player.x = player.activeVehicle.x + Math.cos(player.activeVehicle.angle + Math.PI/2) * 50;
        player.y = player.activeVehicle.y + Math.sin(player.activeVehicle.angle + Math.PI/2) * 50;
        player.activeVehicle = null; btnBrake.style.display = 'none'; btnEnter.innerText = 'ENTER';
    } else {
        let nearestCar = null; let minDist = 100; // Bigger entry radius
        for (let c of cars) { 
            let d = Math.hypot(c.x - player.x, c.y - player.y); 
            if (d < minDist) { minDist = d; nearestCar = c; } 
        }
        if (nearestCar) {
            player.isDriving = true; player.activeVehicle = nearestCar;
            btnBrake.style.display = 'block'; btnEnter.innerText = 'EXIT';
        }
    }
}

function spawnEnemy(x, y, isBoss) {
    enemies.push({
        x: x, y: y, radius: isBoss ? 25 : 12, 
        hp: isBoss ? 500 : 50, speed: isBoss ? 2.5 : 3.5,
        lastShot: 0, isBoss: isBoss, color: isBoss ? '#9d00ff' : '#ff0000'
    });
}

function fireWeapon() {
    if (Date.now() - player.lastShot < player.fireRate) return;
    
    // Auto-Aim: Find nearest target
    let closestTarget = null;
    let minDist = 500; // Long range
    
    enemies.forEach(e => {
        let d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d < minDist) { minDist = d; closestTarget = e; }
    });
    police.forEach(p => {
        let d = Math.hypot(p.x - player.x, p.y - player.y);
        if (d < minDist) { minDist = d; closestTarget = p; }
    });

    // Fix: Shoot in facing direction if no target
    if (closestTarget) {
        player.aimAngle = Math.atan2(closestTarget.y - player.y, closestTarget.x - player.x);
    } else {
        player.aimAngle = player.angle; 
    }

    player.lastShot = Date.now();
    
    bullets.push({ 
        x: player.x + Math.cos(player.aimAngle) * 25, 
        y: player.y + Math.sin(player.aimAngle) * 25, 
        vx: Math.cos(player.aimAngle) * 22, 
        vy: Math.sin(player.aimAngle) * 22, 
        life: 45, enemy: false, damage: player.damage
    });
    
    // Visuals
    particles.push({ x: player.x + Math.cos(player.aimAngle)*30, y: player.y + Math.sin(player.aimAngle)*30, vx: 0, vy: 0, life: 0.2, color: '#ffcc00', size: 15 });
    body.classList.remove('shake'); void body.offsetWidth; body.classList.add('shake');
}

// --- COLLISION & MATH ---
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
    document.getElementById('money').innerText = `$${gameState.cash}`;
    document.getElementById('health-fill').style.width = Math.max(0, (player.hp / player.maxHp * 100)) + '%';
    document.getElementById('wanted').innerText = '★'.repeat(gameState.wantedLevel) + '☆'.repeat(5 - gameState.wantedLevel);
}

// --- MAIN UPDATE LOOP ---
function update(dt) {
    if (!gameState.active) return;
    gameState.time += dt / 1000;

    // 1. Player Movement
    if (player.isDriving) {
        let car = player.activeVehicle;
        let joyMag = Math.hypot(joyMove.x, joyMove.y);
        
        if (joyMag > 0.1) {
            let targetAngle = Math.atan2(joyMove.y, joyMove.x);
            let angleDiff = targetAngle - car.angle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            
            car.angle += angleDiff * 0.12 * (dt / 16); 
            car.speed += 0.25 * (dt / 16); 
        } else { car.speed *= 0.97; }
        
        if (isBraking) car.speed *= 0.85;
        car.speed = Math.max(-3, Math.min(10, car.speed)); 
        
        let nextX = car.x + Math.cos(car.angle) * car.speed * (dt / 16);
        let nextY = car.y + Math.sin(car.angle) * car.speed * (dt / 16);
        if (!isColliding(nextX, nextY, 40)) { car.x = nextX; car.y = nextY; } else { car.speed *= -0.3; }
        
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

    // 2. Shooting Logic (Hold to fire)
    if (isShooting) fireWeapon();

    // 3. Mission Logic
    if (gameState.missionData && gameState.missionData.complete) {
        if (gameState.missionData.complete()) completeMission();
    }

    // 4. Enemies AI
    enemies.forEach(e => {
        let dx = player.x - e.x; let dy = player.y - e.y; let dist = Math.hypot(dx, dy);
        
        if (dist > 100) {
            let angle = Math.atan2(dy, dx);
            let nextX = e.x + Math.cos(angle) * e.speed * (dt / 16);
            let nextY = e.y + Math.sin(angle) * e.speed * (dt / 16);
            if (!isColliding(nextX, nextY, e.radius)) { e.x = nextX; e.y = nextY; }
        } else {
            if (Date.now() - e.lastShot > (e.isBoss ? 400 : 1000)) {
                e.lastShot = Date.now();
                let angle = Math.atan2(dy, dx);
                bullets.push({ x: e.x, y: e.y, vx: Math.cos(angle)*12, vy: Math.sin(angle)*12, life: 60, enemy: true, damage: e.isBoss ? 15 : 8 });
            }
        }
    });

    // 5. Bullets Physics
    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i]; b.x += b.vx * (dt / 16); b.y += b.vy * (dt / 16); b.life--;
        let hit = false;
        
        if (!b.enemy) {
            for (let j = enemies.length - 1; j >= 0; j--) {
                let e = enemies[j];
                if (Math.hypot(b.x - e.x, b.y - e.y) < e.radius + 5) {
                    e.hp -= b.damage; hit = true;
                    particles.push({ x: b.x, y: b.y, vx: (Math.random()-0.5)*5, vy: (Math.random()-0.5)*5, life: 1, color: '#ff0000', size: 3 });
                    if (e.hp <= 0) enemies.splice(j, 1);
                    break;
                }
            }
        } else {
            if (Math.hypot(b.x - player.x, b.y - player.y) < player.radius + 10) {
                player.hp -= b.damage; hit = true;
                particles.push({ x: b.x, y: b.y, vx: (Math.random()-0.5)*5, vy: (Math.random()-0.5)*5, life: 1, color: '#ff0055', size: 3 });
                body.classList.remove('shake'); void body.offsetWidth; body.classList.add('shake');
                updateHUD();
                if (player.hp <= 0) die();
            }
        }
        
        if (isColliding(b.x, b.y, 2)) hit = true;
        if (hit || b.life <= 0) bullets.splice(i, 1);
    }

    // 6. Police AI
    if (gameState.wantedLevel > 0) {
        if (Math.random() < 0.01 * gameState.wantedLevel && police.length < gameState.wantedLevel * 3) {
            police.push({ x: player.x + (Math.random()>0.5?800:-800), y: player.y + (Math.random()>0.5?800:-800), hp: 50, speed: 4.5, lastShot: 0 });
        }
    }

    police.forEach(p => {
        let dx = player.x - p.x; let dy = player.y - p.y; let dist = Math.hypot(dx, dy);
        if (dist > 150) {
            let angle = Math.atan2(dy, dx);
            let nextX = p.x + Math.cos(angle) * p.speed * (dt / 16);
            let nextY = p.y + Math.sin(angle) * p.speed * (dt / 16);
            if (!isColliding(nextX, nextY, 12)) { p.x = nextX; p.y = nextY; }
        } else {
            if (Date.now() - p.lastShot > 800) {
                p.lastShot = Date.now();
                let angle = Math.atan2(dy, dx);
                bullets.push({ x: p.x, y: p.y, vx: Math.cos(angle)*14, vy: Math.sin(angle)*14, life: 50, enemy: true, damage: 10 });
            }
        }
    });

    // 7. Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i]; p.x += p.vx * (dt / 16); p.y += p.vy * (dt / 16); p.life -= 0.05 * (dt/16);
        if (p.life <= 0) particles.splice(i, 1);
    }

    // 8. Camera
    let targetCamX = player.x - W / 2; let targetCamY = player.y - H / 2;
    camera.x += (targetCamX - camera.x) * 0.1 * (dt / 16);
    camera.y += (targetCamY - camera.y) * 0.1 * (dt / 16);
}

function die() {
    // Fix: Reset mission instead of alerting (alerts freeze the loop)
    player.hp = player.maxHp; 
    player.x = 1650; player.y = 1650;
    player.isDriving = false; player.activeVehicle = null;
    btnBrake.style.display = 'none'; btnEnter.innerText = 'ENTER';
    
    // Restart current mission
    startMission(gameState.missionIndex);
}

// --- RENDER LOOP ---
function draw() {
    let grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2b0f1c'); grad.addColorStop(0.5, '#4a1c0f'); grad.addColorStop(1, '#0a0a0f');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    ctx.save(); ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    
    // 1. Draw Map
    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            let px = x * TILE_SIZE; let py = y * TILE_SIZE;
            if (map[y][x] === 0) {
                ctx.fillStyle = '#1a1416'; ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = '#a67c00'; 
                ctx.fillRect(px + TILE_SIZE/2 - 2, py, 4, TILE_SIZE/2 - 10);
                ctx.fillRect(px + TILE_SIZE/2 - 2, py + TILE_SIZE/2 + 10, 4, TILE_SIZE/2 - 10);
            } else {
                ctx.fillStyle = 'rgba(20,0,0,0.6)'; ctx.fillRect(px + 15, py + 15, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = '#332225'; ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = 'rgba(255, 170, 0, 0.3)'; 
                ctx.fillRect(px + 10, py + 10, 20, 20); ctx.fillRect(px + 70, py + 10, 20, 20);
                ctx.fillRect(px + 10, py + 70, 20, 20); ctx.fillRect(px + 70, py + 70, 20, 20);
            }
        }
    }

    // 2. Draw Mission Target
    if (gameState.missionData && gameState.missionData.target) {
        let t = gameState.missionData.target;
        ctx.fillStyle = 'rgba(255, 204, 0, 0.2)';
        ctx.beginPath(); ctx.arc(t.x, t.y, 100 + Math.sin(Date.now()/200)*15, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#ffcc00'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(t.x, t.y, 100, 0, Math.PI*2); ctx.stroke();
    }

    // 3. Draw Entities
    cars.forEach(car => {
        ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-car.w/2 + 5, -car.h/2 + 5, car.w, car.h);
        ctx.fillStyle = car.color; ctx.shadowBlur = 10; ctx.shadowColor = car.color;
        ctx.fillRect(-car.w/2, -car.h/2, car.w, car.h);
        ctx.fillStyle = '#111'; ctx.fillRect(-5, -car.h/2 + 3, 15, car.h - 6);
        ctx.restore();
    });

    enemies.forEach(e => {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(e.x + 3, e.y + 3, e.radius, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = e.color; ctx.shadowBlur = 10; ctx.shadowColor = e.color;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI*2); ctx.fill();
        
        // Draw HP bar for boss
        if (e.isBoss) {
            ctx.fillStyle = '#333'; ctx.fillRect(e.x - 25, e.y - 35, 50, 6);
            ctx.fillStyle = '#ff0000'; ctx.fillRect(e.x - 25, e.y - 35, 50 * (e.hp/500), 6);
        }
    });

    police.forEach(p => {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(p.x + 3, p.y + 3, 12, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#00e5ff'; ctx.shadowBlur = 10; ctx.shadowColor = '#00e5ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI*2); ctx.fill();
    });

    bullets.forEach(b => {
        ctx.fillStyle = b.enemy ? '#00e5ff' : '#ffcc00';
        ctx.shadowBlur = 8; ctx.shadowColor = ctx.fillStyle;
        ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI*2); ctx.fill();
    });

    // Player
    if (!player.isDriving) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(player.x + 4, player.y + 4, player.radius, 0, Math.PI*2); ctx.fill();
        ctx.save(); ctx.translate(player.x, player.y); 
        
        // Draw Body first (Rotates with movement)
        ctx.rotate(player.angle);
        ctx.fillStyle = '#00ff66'; ctx.shadowBlur = 15; ctx.shadowColor = '#00ff66';
        ctx.beginPath(); ctx.arc(0, 0, player.radius, 0, Math.PI*2); ctx.fill();
        ctx.rotate(-player.angle); // Reset rotation
        
        // Draw Aim Direction (Rotates with aimAngle)
        ctx.rotate(player.aimAngle);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, -4, player.radius + 8, 8);
        if (Date.now() - player.lastShot < 50) {
            ctx.fillStyle = '#ffcc00'; ctx.beginPath(); ctx.moveTo(player.radius + 5, -10); ctx.lineTo(player.radius + 30, 0); ctx.lineTo(player.radius + 5, 10); ctx.fill();
        }
        
        ctx.restore();
    }

    particles.forEach(p => {
        ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size || 3, 0, Math.PI*2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.restore();
}

let lastTime = performance.now();
function loop(currentTime) {
    let dt = currentTime - lastTime; lastTime = currentTime;
    if (dt > 100) dt = 100; // Cap frame rate spikes
    update(dt); 
    draw();
    requestAnimationFrame(loop);
        }
