const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let W, H;
function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// --- WORLD DATA ---
const TILE_SIZE = 100;
const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 3000;

// 0 = Road, 1 = Building
const map = [];
for (let y = 0; y < WORLD_HEIGHT / TILE_SIZE; y++) {
    let row = [];
    for (let x = 0; x < WORLD_WIDTH / TILE_SIZE; x++) {
        // Create a grid of buildings separated by roads
        if (x % 3 === 0 || y % 3 === 0) {
            row.push(0); // Road
        } else {
            row.push(1); // Building
        }
    }
    map.push(row);
}

// --- ENTITIES ---
const player = {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    radius: 15,
    speed: 5,
    angle: 0,
    hp: 100,
    maxHp: 100,
    isDriving: false,
    activeVehicle: null
};

const cars = [
    { x: WORLD_WIDTH / 2 + 200, y: WORLD_HEIGHT / 2, w: 40, h: 20, angle: 0, speed: 0, color: '#ff0055' },
    { x: WORLD_WIDTH / 2 - 200, y: WORLD_HEIGHT / 2 - 100, w: 40, h: 20, angle: Math.PI/2, speed: 0, color: '#00e5ff' }
];

// --- CAMERA ---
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

// Joystick Logic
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
    let maxDist = 40;
    
    if (dist > maxDist) { dx = (dx/dist)*maxDist; dy = (dy/dist)*maxDist; }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyMove = { x: dx/maxDist, y: dy/maxDist };
}, {passive: false});
window.addEventListener('touchend', () => {
    joyActive = false;
    joyMove = { x: 0, y: 0 };
    joyKnob.style.transform = `translate(0px, 0px)`;
});

// Action Buttons
btnEnter.addEventListener('touchstart', (e) => { e.preventDefault(); toggleCar(); });
btnBrake.addEventListener('touchstart', (e) => { e.preventDefault(); isBraking = true; });
btnBrake.addEventListener('touchend', (e) => { e.preventDefault(); isBraking = false; });

// --- LOGIC ---
function toggleCar() {
    if (player.isDriving) {
        // Exit car
        player.isDriving = false;
        player.x = player.activeVehicle.x + 50; // Step out to the right
        player.y = player.activeVehicle.y;
        player.activeVehicle = null;
        btnBrake.style.display = 'none';
        btnEnter.innerText = 'ENTER';
    } else {
        // Try to enter nearest car
        let nearestCar = null;
        let minDist = 60; // How close to be to enter
        
        for (let c of cars) {
            let d = Math.hypot(c.x - player.x, c.y - player.y);
            if (d < minDist) {
                minDist = d;
                nearestCar = c;
            }
        }
        
        if (nearestCar) {
            player.isDriving = true;
            player.activeVehicle = nearestCar;
            btnBrake.style.display = 'block';
            btnEnter.innerText = 'EXIT';
        }
    }
}

// Collision Check
function isColliding(x, y, radius) {
    // Check world bounds
    if (x < 0 || x > WORLD_WIDTH || y < 0 || y > WORLD_HEIGHT) return true;
    
    // Check buildings
    let checkX = Math.floor(x / TILE_SIZE);
    let checkY = Math.floor(y / TILE_SIZE);
    
    // Check a 2x2 area around the entity for corners
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            if (map[checkY + j] && map[checkY + j][checkX + i] === 1) {
                // AABB Collision
                let bx = (checkX + i) * TILE_SIZE;
                let by = (checkY + j) * TILE_SIZE;
                let closestX = Math.max(bx, Math.min(x, bx + TILE_SIZE));
                let closestY = Math.max(by, Math.min(y, by + TILE_SIZE));
                let distX = x - closestX;
                let distY = y - closestY;
                if ((distX * distX + distY * distY) < (radius * radius)) {
                    return true;
                }
            }
        }
    }
    return false;
}

// --- UPDATE ---
function update() {
    if (player.isDriving) {
        let car = player.activeVehicle;
        
        // Car Physics
        let accel = 0.2;
        let maxSpeed = 12;
        let friction = 0.05;
        
        if (joyMove.y < -0.5) { // Accelerate forward
            car.speed += accel;
        } else if (joyMove.y > 0.5) { // Brake / Reverse
            car.speed -= accel * 1.5;
        } else {
            car.speed *= (1 - friction);
        }
        
        if (isBraking) {
            car.speed *= 0.9; // Hard brake
            // Drift effect (visual only for now)
        }
        
        car.speed = Math.max(-5, Math.min(maxSpeed, car.speed));
        
        // Steering
        if (Math.abs(car.speed) > 0.5) {
            let steerSpeed = 0.04 * (car.speed / maxSpeed);
            car.angle += joyMove.x * steerSpeed;
        }
        
        // Move car
        let nextX = car.x + Math.cos(car.angle) * car.speed;
        let nextY = car.y + Math.sin(car.angle) * car.speed;
        
        if (!isColliding(nextX, nextY, 30)) {
            car.x = nextX;
            car.y = nextY;
        } else {
            car.speed *= -0.2; // Bounce off wall
        }
        
        player.x = car.x;
        player.y = car.y;
        
    } else {
        // Player Walking
        let dx = joyMove.x * player.speed;
        let dy = joyMove.y * player.speed;
        
        if (dx !== 0 || dy !== 0) {
            player.angle = Math.atan2(dy, dx);
            let nextX = player.x + dx;
            let nextY = player.y + dy;
            
            // Split X and Y collision for sliding along walls
            if (!isColliding(nextX, player.y, player.radius)) player.x = nextX;
            if (!isColliding(player.x, nextY, player.radius)) player.y = nextY;
        }
    }

    // Camera Follow
    camera.x = player.x - W / 2;
    camera.y = player.y - H / 2;
}

// --- DRAW ---
function draw() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);
    
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    
    // Draw Map
    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            let px = x * TILE_SIZE;
            let py = y * TILE_SIZE;
            
            if (map[y][x] === 0) {
                // Road
                ctx.fillStyle = '#1a1a24';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                
                // Road markings (subtle)
                ctx.strokeStyle = '#333';
                ctx.lineWidth = 2;
                ctx.strokeRect(px + 5, py + 5, TILE_SIZE - 10, TILE_SIZE - 10);
            } else {
                // Building
                ctx.fillStyle = '#121217';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#ff0055';
                ctx.lineWidth = 1;
                ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
                
                // Windows
                ctx.fillStyle = 'rgba(0, 229, 255, 0.1)';
                ctx.fillRect(px + 10, py + 10, 20, 20);
                ctx.fillRect(px + 70, py + 10, 20, 20);
                ctx.fillRect(px + 10, py + 70, 20, 20);
            }
        }
    }
    
    // Draw Cars
    cars.forEach(car => {
        ctx.save();
        ctx.translate(car.x, car.y);
        ctx.rotate(car.angle);
        
        // Car body
        ctx.fillStyle = car.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = car.color;
        ctx.fillRect(-car.w/2, -car.h/2, car.w, car.h);
        
        // Headlights
        ctx.fillStyle = '#fff';
        ctx.fillRect(car.w/2 - 5, -car.h/2 + 2, 5, 5);
        ctx.fillRect(car.w/2 - 5, car.h/2 - 7, 5, 5);
        
        ctx.restore();
    });

    // Draw Player (Only if walking)
    if (!player.isDriving) {
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.angle);
        
        // JJ Sprite (Top down)
        ctx.fillStyle = '#00ff66';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00ff66';
        ctx.beginPath();
        ctx.arc(0, 0, player.radius, 0, Math.PI*2);
        ctx.fill();
        
        // Gun/Arm indicator
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, -3, player.radius + 5, 6);
        
        ctx.restore();
    }
    
    ctx.restore();
}

// --- GAME LOOP ---
function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();
