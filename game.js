const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- FULLSCREEN & START LOGIC ---
document.getElementById('start-btn').addEventListener('click', async () => {
    try {
        // 1. Go Fullscreen
        if (document.documentElement.requestFullscreen) {
            await document.documentElement.requestFullscreen();
        }
        // 2. Try to lock orientation to landscape (Android only)
        if (screen.orientation && screen.orientation.lock) {
            await screen.orientation.lock('landscape');
        }
    } catch (err) {
        console.log("Fullscreen/Orientation lock failed (iOS doesn't support it).");
    }
    
    // 3. Hide screen and start game
    document.getElementById('start-screen').style.display = 'none';
    
    // Initialize game dimensions
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    
    // Start the loop
    requestAnimationFrame(loop);
});

let W, H;
function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);

// --- WORLD DATA ---
const TILE_SIZE = 100;
const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 3000;

const map = [];
for (let y = 0; y < WORLD_HEIGHT / TILE_SIZE; y++) {
    let row = [];
    for (let x = 0; x < WORLD_WIDTH / TILE_SIZE; x++) {
        if (x % 3 === 0 || y % 3 === 0) row.push(0); // Road
        else row.push(1); // Building
    }
    map.push(row);
}

// --- ENTITIES ---
const player = {
    x: 1550, y: 1550,
    radius: 15, speed: 5, angle: 0,
    hp: 100, maxHp: 100,
    isDriving: false, activeVehicle: null
};

const cars = [
    { x: 1800, y: 1550, w: 40, h: 20, angle: 0, speed: 0, color: '#ff0055' },
    { x: 1550, y: 1300, w: 40, h: 20, angle: Math.PI/2, speed: 0, color: '#00e5ff' }
];

const camera = { x: 0, y: 0 };

// --- INPUT ---
let joyActive = false;
let joyStart = {x: 0, y: 0};
let joyMove = {x: 0, y: 0};
let isBraking = false;

const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');
const btnEnter = document.getElementById('btn-enter');
const btnBrake = document.getElementById('btn-brake');

joyBase.addEventListener('touchstart', (e) => {
    e.preventDefault();
    joyActive = true;
    const rect = joyBase.getBoundingClientRect();
    joyStart = { x: rect.left + rect.width/2, y: rect.top + rect.height/2 };
});
window.addEventListener('touchmove', (e) => {
    if (!joyActive) return;
    e.preventDefault();
    const touch = e.touches[0];
    let dx = touch.clientX - joyStart.x;
    let dy = touch.clientY - joyStart.y;
    let dist = Math.hypot(dx, dy);
    let maxDist = 50; 
    
    if (dist > maxDist) { dx = (dx/dist)*maxDist; dy = (dy/dist)*maxDist; }
    
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyMove = { x: dx/maxDist, y: dy/maxDist };
}, {passive: false});

window.addEventListener('touchend', () => {
    joyActive = false;
    joyMove = { x: 0, y: 0 };
    joyKnob.style.transform = `translate(0px, 0px)`;
});

btnEnter.addEventListener('touchstart', (e) => { e.preventDefault(); toggleCar(); });
btnBrake.addEventListener('touchstart', (e) => { e.preventDefault(); isBraking = true; });
btnBrake.addEventListener('touchend', (e) => { e.preventDefault(); isBraking = false; });

// --- LOGIC ---
function toggleCar() {
    if (player.isDriving) {
        player.isDriving = false;
        player.x = player.activeVehicle.x + Math.cos(player.activeVehicle.angle + Math.PI/2) * 40;
        player.y = player.activeVehicle.y + Math.sin(player.activeVehicle.angle + Math.PI/2) * 40;
        player.activeVehicle = null;
        btnBrake.style.display = 'none';
        btnEnter.innerText = 'ENTER';
    } else {
        let nearestCar = null;
        let minDist = 70;
        for (let c of cars) {
            let d = Math.hypot(c.x - player.x, c.y - player.y);
            if (d < minDist) { minDist = d; nearestCar = c; }
        }
        if (nearestCar) {
            player.isDriving = true;
            player.activeVehicle = nearestCar;
            btnBrake.style.display = 'block';
            btnEnter.innerText = 'EXIT';
        }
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
                let distX = x - closestX;
                let distY = y - closestY;
                if ((distX * distX + distY * distY) < (radius * 0.8) * (radius * 0.8)) return true;
            }
        }
    }
    return false;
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
        } else {
            car.speed *= 0.95;
        }
        
        if (isBraking) car.speed *= 0.85;
        car.speed = Math.max(-2, Math.min(6, car.speed));
        
        let nextX = car.x + Math.cos(car.angle) * car.speed * (dt / 16);
        let nextY = car.y + Math.sin(car.angle) * car.speed * (dt / 16);
        
        if (!isColliding(nextX, nextY, 35)) {
            car.x = nextX;
            car.y = nextY;
        } else {
            car.speed *= -0.3; 
        }
        
        player.x = car.x;
        player.y = car.y;
    } else {
        let dx = joyMove.x * player.speed * (dt / 16);
        let dy = joyMove.y * player.speed * (dt / 16);
        
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
            player.angle = Math.atan2(dy, dx);
            let nextX = player.x + dx;
            let nextY = player.y + dy;
            
            if (!isColliding(nextX, player.y, player.radius)) player.x = nextX;
            if (!isColliding(player.x, nextY, player.radius)) player.y = nextY;
        }
    }

    let targetCamX = player.x - W / 2;
    let targetCamY = player.y - H / 2;
    camera.x += (targetCamX - camera.x) * 0.1 * (dt / 16);
    camera.y += (targetCamY - camera.y) * 0.1 * (dt / 16);
}

// --- DRAW ---
function draw() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);
    
    ctx.save();
    ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    
    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            let px = x * TILE_SIZE;
            let py = y * TILE_SIZE;
            
            if (map[y][x] === 0) {
                ctx.fillStyle = '#121217';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#333';
                ctx.lineWidth = 1;
                ctx.strokeRect(px + 10, py + 10, TILE_SIZE - 20, TILE_SIZE - 20);
            } else {
                ctx.fillStyle = '#1a1a24';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#ff0055';
                ctx.lineWidth = 2;
                ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
                
                ctx.fillStyle = 'rgba(0, 229, 255, 0.1)';
                ctx.fillRect(px + 20, py + 20, 20, 20);
                ctx.fillRect(px + 60, py + 60, 20, 20);
            }
        }
    }
    
    cars.forEach(car => {
        ctx.save();
        ctx.translate(car.x, car.y);
        ctx.rotate(car.angle);
        
        ctx.fillStyle = car.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = car.color;
        ctx.fillRect(-car.w/2, -car.h/2, car.w, car.h);
        
        ctx.fillStyle = '#fff';
        ctx.fillRect(car.w/2 - 8, -car.h/2 + 3, 4, 4);
        ctx.fillRect(car.w/2 - 8, car.h/2 - 7, 4, 4);
        
        ctx.restore();
    });

    if (!player.isDriving) {
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.angle);
        
        ctx.fillStyle = '#00ff66';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#00ff66';
        ctx.beginPath();
        ctx.arc(0, 0, player.radius, 0, Math.PI*2);
        ctx.fill();
        
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, -4, player.radius + 8, 8);
        
        ctx.restore();
    }
    
    ctx.restore();
}

let lastTime = performance.now();

function loop(currentTime) {
    let dt = currentTime - lastTime;
    lastTime = currentTime;
    
    if (dt > 100) dt = 100;
    
    update(dt);
    draw();
    requestAnimationFrame(loop);
        }
