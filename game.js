const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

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

// --- WORLD DATA ---
const TILE_SIZE = 100;
const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 3000;

const map = [];
for (let y = 0; y < WORLD_HEIGHT / TILE_SIZE; y++) {
    let row = [];
    for (let x = 0; x < WORLD_WIDTH / TILE_SIZE; x++) {
        // HUGE ROADS: 2 Tiles road, 2 Tiles building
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
    x: 1600, y: 1600, radius: 15, speed: 5, angle: 0,
    hp: 100, maxHp: 100, isDriving: false, activeVehicle: null
};

let cars = [];
let peds = [];
let police = [];
let bullets = [];
let particles = [];

const camera = { x: 0, y: 0 };

// --- GAME STATE ---
let wantedLevel = 0;
let lastShotTime = 0;
let wantedDecayTimer = 0;

function initGame() {
    cars = [
        { x: 1800, y: 1550, w: 40, h: 20, angle: 0, speed: 0, color: '#ff0055' },
        { x: 1550, y: 1300, w: 40, h: 20, angle: Math.PI/2, speed: 0, color: '#00e5ff' }
    ];
    
    // Spawn Peds
    for(let i=0; i<30; i++) {
        spawnPed();
    }
    
    // Start Wanted Decay Loop
    setInterval(() => {
        if (wantedLevel > 0 && Date.now() - lastShotTime > 10000) {
            wantedLevel--;
            updateHUD();
        }
    }, 10000);
}

function spawnPed() {
    let px = Math.random() * WORLD_WIDTH;
    let py = Math.random() * WORLD_HEIGHT;
    if (map[Math.floor(py/TILE_SIZE)] && map[Math.floor(py/TILE_SIZE)][Math.floor(px/TILE_SIZE)] === 0) {
        peds.push({ x: px, y: py, radius: 10, hp: 20, angle: Math.random() * Math.PI * 2, speed: 1.5 });
    }
}

function spawnPolice() {
    // Spawn off-screen
    let px = player.x + (Math.random() > 0.5 ? 600 : -600);
    let py = player.y + (Math.random() > 0.5 ? 600 : -600);
    police.push({ x: px, y: py, radius: 12, hp: 50, speed: 4.5, lastShot: 0 });
}

// --- INPUT ---
let joyActive = false;
let joyStart = {x: 0, y: 0};
let joyMove = {x: 0, y: 0};
let isBraking = false;
let isShooting = false;

const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');
const btnEnter = document.getElementById('btn-enter');
const btnBrake = document.getElementById('btn-brake');
const btnShoot = document.getElementById('btn-shoot');

joyBase.addEventListener('touchstart', (e) => {
    e.preventDefault(); joyActive = true;
    const rect = joyBase.getBoundingClientRect();
    joyStart = { x: rect.left + rect.width/2, y: rect.top + rect.height/2 };
});
window.addEventListener('touchmove', (e) => {
    if (!joyActive) return; e.preventDefault();
    const touch = e.touches[0];
    let dx = touch.clientX - joyStart.x; let dy = touch.clientY - joyStart.y;
    let dist = Math.hypot(dx, dy); let maxDist = 50; 
    if (dist > maxDist) { dx = (dx/dist)*maxDist; dy = (dy/dist)*maxDist; }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyMove = { x: dx/maxDist, y: dy/maxDist };
}, {passive: false});
window.addEventListener('touchend', () => {
    joyActive = false; joyMove = { x: 0, y: 0 };
    joyKnob.style.transform = `translate(0px, 0px)`;
});

btnEnter.addEventListener('touchstart', (e) => { e.preventDefault(); toggleCar(); });
btnBrake.addEventListener('touchstart', (e) => { e.preventDefault(); isBraking = true; });
btnBrake.addEventListener('touchend', (e) => { e.preventDefault(); isBraking = false; });
btnShoot.addEventListener('touchstart', (e) => { e.preventDefault(); shoot(); });

// --- LOGIC ---
function toggleCar() {
    if (player.isDriving) {
        player.isDriving = false;
        player.x = player.activeVehicle.x + Math.cos(player.activeVehicle.angle + Math.PI/2) * 40;
        player.y = player.activeVehicle.y + Math.sin(player.activeVehicle.angle + Math.PI/2) * 40;
        player.activeVehicle = null;
        btnBrake.style.display = 'none'; btnEnter.innerText = 'ENTER';
    } else {
        let nearestCar = null; let minDist = 80; // Bigger radius to enter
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

function shoot() {
    if (Date.now() - lastShotTime < 250) return; // Fire rate
    lastShotTime = Date.now();
    
    // Shoot in facing direction
    bullets.push({
        x: player.x + Math.cos(player.angle) * 20,
        y: player.y + Math.sin(player.angle) * 20,
        vx: Math.cos(player.angle) * 15,
        vy: Math.sin(player.angle) * 15,
        life: 40
    });

    // Shoot sound effect (visual via particles)
    createParticles(player.x + Math.cos(player.angle) * 25, player.y + Math.sin(player.angle) * 25, '#ffcc00', 2);
}

function createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: x, y: y,
            vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8,
            life: 1, color: color
        });
    }
}

function isColliding(x, y, radius) {
    if (x < radius || x > WORLD_WIDTH - radius || y < radius || y > WORLD_HEIGHT - radius) return true;
    let checkX = Math.floor(x / TILE_SIZE);
    let checkY = Math.floor(y / TILE_SIZE);
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            if (map[checkY + j] && map[checkY + j][checkX + i] === 1) {
                let bx = (checkX + i) * TILE_SIZE;
                let by = (checkY + j) * TILE_SIZE;
                let closestX = Math.max(bx, Math.min(x, bx + TILE_SIZE));
                let closestY = Math.max(by, Math.min(y, by + TILE_SIZE));
                let distX = x - closestX; let distY = y - closestY;
                // Shrunk hitbox to 0.5 so you don't get stuck on corners
                if ((distX * distX + distY * distY) < (radius * 0.5) * (radius * 0.5)) return true;
            }
        }
    }
    return false;
}

function updateHUD() {
    document.getElementById('money').innerText = `$${Math.floor(player.hp)}`; // Using HP as score for now
    document.getElementById('health-fill').style.width = Math.max(0, (player.hp / player.maxHp * 100)) + '%';
    let stars = '★'.repeat(wantedLevel) + '☆'.repeat(5 - wantedLevel);
    document.getElementById('wanted').innerText = stars;
}

// --- UPDATE ---
function update(dt) {
    if (player.isDriving) {
        let car = player.activeVehicle;
        let joyMagnitude = Math.hypot(joyMove.x, joyMove.y);
        if (joyMagnitude > 0.1) {
            let targetAngle = Math.atan2(joyMove.y, joyMove.x);
            let angleDiff = targetAngle - car.angle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            car.angle += angleDiff * 0.1 * (dt / 16);
            car.speed += 0.15 * (dt / 16);
        } else { car.speed *= 0.95; }
        if (isBraking) car.speed *= 0.85;
        car.speed = Math.max(-2, Math.min(7, car.speed));
        
        let nextX = car.x + Math.cos(car.angle) * car.speed * (dt / 16);
        let nextY = car.y + Math.sin(car.angle) * car.speed * (dt / 16);
        if (!isColliding(nextX, nextY, 35)) { car.x = nextX; car.y = nextY; } else { car.speed *= -0.3; }
        
        player.x = car.x; player.y = car.y;
        player.angle = car.angle; // Player faces car direction for shooting
    } else {
        let dx = joyMove.x * player.speed * (dt / 16);
        let dy = joyMove.y * player.speed * (dt / 16);
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
            player.angle = Math.atan2(dy, dx);
            let nextX = player.x + dx; let nextY = player.y + dy;
            if (!isColliding(nextX, player.y, player.radius)) player.x = nextX;
            if (!isColliding(player.x, nextY, player.radius)) player.y = nextY;
        }
    }

    // Update Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i];
        b.x += b.vx * (dt / 16); b.y += b.vy * (dt / 16); b.life--;
        
        let hit = false;
        // Check Pedestrians
        for (let j = peds.length - 1; j >= 0; j--) {
            let p = peds[j];
            if (Math.hypot(b.x - p.x, b.y - p.y) < p.radius + 5) {
                peds.splice(j, 1);
                createParticles(p.x, p.y, 'red', 5);
                wantedLevel = Math.min(5, wantedLevel + 1);
                updateHUD();
                hit = true; break;
            }
        }
        // Check Police
        if (!hit) {
            for (let j = police.length - 1; j >= 0; j--) {
                let p = police[j];
                if (Math.hypot(b.x - p.x, b.y - p.y) < p.radius + 5) {
                    p.hp -= 20;
                    createParticles(p.x, p.y, '#00e5ff', 3);
                    if (p.hp <= 0) { police.splice(j, 1); }
                    hit = true; break;
                }
            }
        }
        // Check Buildings
        if (!hit && isColliding(b.x, b.y, 2)) hit = true;
        
        if (hit || b.life <= 0) bullets.splice(i, 1);
    }

    // Update Pedestrians
    peds.forEach(p => {
        p.x += Math.cos(p.angle) * p.speed * (dt / 16);
        p.y += Math.sin(p.angle) * p.speed * (dt / 16);
        if (isColliding(p.x, p.y, p.radius)) {
            p.angle += Math.PI; // Turn around if hit wall
        }
        if (Math.random() < 0.01) p.angle = Math.random() * Math.PI * 2; // Random wander
    });

    // Spawn Police if Wanted
    if (wantedLevel > 0 && police.length < wantedLevel * 2 && Math.random() < 0.02) {
        spawnPolice();
    }

    // Update Police AI
    police.forEach(p => {
        let dx = player.x - p.x; let dy = player.y - p.y;
        let dist = Math.hypot(dx, dy);
        if (dist > 150) { // Chase
            let angle = Math.atan2(dy, dx);
            p.x += Math.cos(angle) * p.speed * (dt / 16);
            p.y += Math.sin(angle) * p.speed * (dt / 16);
        } else { // Shoot
            if (Date.now() - p.lastShot > 1000) {
                p.lastShot = Date.now();
                let angle = Math.atan2(dy, dx);
                bullets.push({ x: p.x, y: p.y, vx: Math.cos(angle)*10, vy: Math.sin(angle)*10, life: 40, enemy: true });
            }
        }
    });

    // Update Enemy Bullets hitting player
    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i];
        if (b.enemy && Math.hypot(b.x - player.x, b.y - player.y) < player.radius + 5) {
            player.hp -= 10;
            createParticles(player.x, player.y, 'red', 5);
            bullets.splice(i, 1);
            updateHUD();
            if (player.hp <= 0) die();
        }
    }

    // Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx * (dt / 16); p.y += p.vy * (dt / 16); p.life -= 0.05 * (dt/16);
        if (p.life <= 0) particles.splice(i, 1);
    }

    // Camera
    let targetCamX = player.x - W / 2; let targetCamY = player.y - H / 2;
    camera.x += (targetCamX - camera.x) * 0.1 * (dt / 16);
    camera.y += (targetCamY - camera.y) * 0.1 * (dt / 16);
}

function die() {
    player.hp = player.maxHp;
    player.x = 1600; player.y = 1600;
    player.isDriving = false; player.activeVehicle = null;
    wantedLevel = 0; police = [];
    btnBrake.style.display = 'none'; btnEnter.innerText = 'ENTER';
    updateHUD();
    alert("WASTED! You respawned at the hospital.");
}

// --- DRAW ---
function draw() {
    ctx.fillStyle = '#0a0a0f'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    
    // Map
    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            let px = x * TILE_SIZE; let py = y * TILE_SIZE;
            if (map[y][x] === 0) {
                ctx.fillStyle = '#121217'; ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#333'; ctx.lineWidth = 1; ctx.strokeRect(px + 10, py + 10, TILE_SIZE - 20, TILE_SIZE - 20);
            } else {
                ctx.fillStyle = '#1a1a24'; ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#ff0055'; ctx.lineWidth = 2; ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.fillStyle = 'rgba(0, 229, 255, 0.1)'; ctx.fillRect(px + 20, py + 20, 20, 20); ctx.fillRect(px + 60, py + 60, 20, 20);
            }
        }
    }
    
    // Cars
    cars.forEach(car => {
        ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
        ctx.fillStyle = car.color; ctx.shadowBlur = 10; ctx.shadowColor = car.color;
        ctx.fillRect(-car.w/2, -car.h/2, car.w, car.h);
        ctx.fillStyle = '#fff'; ctx.fillRect(car.w/2 - 8, -car.h/2 + 3, 4, 4); ctx.fillRect(car.w/2 - 8, car.h/2 - 7, 4, 4);
        ctx.restore();
    });

    // Peds
    peds.forEach(p => {
        ctx.fillStyle = '#ffcc00'; ctx.shadowBlur = 5; ctx.shadowColor = '#ffcc00';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2); ctx.fill();
    });

    // Police
    police.forEach(p => {
        ctx.fillStyle = '#00e5ff'; ctx.shadowBlur = 10; ctx.shadowColor = '#00e5ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2); ctx.fill();
    });

    // Bullets
    bullets.forEach(b => {
        ctx.fillStyle = b.enemy ? '#00e5ff' : '#ffcc00';
        ctx.shadowBlur = 5; ctx.shadowColor = ctx.fillStyle;
        ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI*2); ctx.fill();
    });

    // Player
    if (!player.isDriving) {
        ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle);
        ctx.fillStyle = '#00ff66'; ctx.shadowBlur = 15; ctx.shadowColor = '#00ff66';
        ctx.beginPath(); ctx.arc(0, 0, player.radius, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(0, -4, player.radius + 8, 8);
        ctx.restore();
    }

    // Particles
    particles.forEach(p => {
        ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI*2); ctx.fill();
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
