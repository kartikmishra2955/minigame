import React, { useEffect, useRef, useState } from 'react';

const MAP_SIZE = 2500;
const MAX_HP = 100;

interface Vector {
  x: number;
  y: number;
}

type WeaponType = 'Pistol' | 'Shotgun' | 'MachineGun';

interface WeaponConfig {
   name: WeaponType;
   cooldown: number;
   bulletCount: number;
   spread: number;
   color: string;
   damage: number;
}

const WEAPONS: Record<WeaponType, WeaponConfig> = {
   Pistol: { name: 'Pistol', cooldown: 24, bulletCount: 1, spread: 0.05, color: '#ffea00', damage: 25 },
   Shotgun: { name: 'Shotgun', cooldown: 50, bulletCount: 5, spread: 0.18, color: '#f97316', damage: 15 },
   MachineGun: { name: 'MachineGun', cooldown: 8, bulletCount: 1, spread: 0.15, color: '#06b6d4', damage: 13 }
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'gameover' | 'victory'>('menu');
  const [currentWeapon, setCurrentWeapon] = useState<WeaponType>('Pistol');
  const [inventoryState, setInventoryState] = useState<WeaponType[]>(['Pistol']);
  const [health, setHealth] = useState(MAX_HP);
  const [aliveCount, setAliveCount] = useState(0);
  const [playerPos, setPlayerPos] = useState({ x: 0, y: 0 });
  const [zoneStatus, setZoneStatus] = useState('STABLE');

  useEffect(() => {
    if (gameState !== 'playing') return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rAFId: number;
    let isRunning = true;

    // Handle Resize
    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    // Input state
    const keys: { [key: string]: boolean } = {};
    const mouse = { x: canvas.width / 2, y: canvas.height / 2, isDown: false };

    const joyState: {
       left: { active: boolean, id: number | null, startX: number, startY: number, x: number, y: number, dx: number, dy: number },
       right: { active: boolean, id: number | null, startX: number, startY: number, x: number, y: number, dx: number, dy: number }
    } = {
        left: { active: false, id: null, startX: 0, startY: 0, x: 0, y: 0, dx: 0, dy: 0 },
        right: { active: false, id: null, startX: 0, startY: 0, x: 0, y: 0, dx: 0, dy: 0 }
    };

    const handleTouchStart = (e: TouchEvent) => {
       for(let i=0; i<e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const isLeft = t.clientX < window.innerWidth / 2;
          const joy = isLeft ? joyState.left : joyState.right;
          if (!joy.active) {
             joy.active = true;
             joy.id = t.identifier;
             joy.startX = t.clientX;
             joy.startY = t.clientY;
             joy.x = t.clientX;
             joy.y = t.clientY;
             joy.dx = 0; joy.dy = 0;
          }
       }
    };

    const handleTouchMove = (e: TouchEvent) => {
        if(e.cancelable) e.preventDefault();
        for(let i=0; i<e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            const joy = joyState.left.id === t.identifier ? joyState.left : 
                        (joyState.right.id === t.identifier ? joyState.right : null);
            if (joy) {
                joy.x = t.clientX;
                joy.y = t.clientY;
                const MaxDist = 50;
                let angle = Math.atan2(joy.y - joy.startY, joy.x - joy.startX);
                let dist = Math.hypot(joy.x - joy.startX, joy.y - joy.startY);
                if (dist > MaxDist) dist = MaxDist;
                joy.dx = Math.cos(angle) * (dist / MaxDist);
                joy.dy = Math.sin(angle) * (dist / MaxDist);
                
                joy.x = joy.startX + Math.cos(angle) * dist;
                joy.y = joy.startY + Math.sin(angle) * dist;
            }
        }
    };

    const handleTouchEnd = (e: TouchEvent) => {
        for(let i=0; i<e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (joyState.left.id === t.identifier) joyState.left.active = false;
            if (joyState.right.id === t.identifier) joyState.right.active = false;
        }
    };

    const handleKeyDown = (e: KeyboardEvent) => { 
       keys[e.key.toLowerCase()] = true; 
       if (e.key === '1') (window as any).switchWeaponToIdx?.(0);
       if (e.key === '2') (window as any).switchWeaponToIdx?.(1);
       if (e.key === '3') (window as any).switchWeaponToIdx?.(2);
    };
    const handleKeyUp = (e: KeyboardEvent) => { keys[e.key.toLowerCase()] = false; };
    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const handleMouseDown = () => { mouse.isDown = true; };
    const handleMouseUp = () => { mouse.isDown = false; };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);

    canvas.addEventListener('touchstart', handleTouchStart as any, {passive: false});
    canvas.addEventListener('touchmove', handleTouchMove as any, {passive: false});
    canvas.addEventListener('touchend', handleTouchEnd as any);
    canvas.addEventListener('touchcancel', handleTouchEnd as any);

    // --- GAME CLASSES ---

    class Entity {
      x: number; y: number; radius: number; hp: number; speed: number; color: string; maxHp: number;
      hitFlash: number = 0; // Improvement: Hit feedback visualization
      
      constructor(x: number, y: number, radius: number, hp: number, speed: number, color: string) {
        this.x = x; this.y = y; this.radius = radius; this.hp = hp; this.maxHp = hp; this.speed = speed; this.color = color;
      }
      takeDamage(amount: number) {
        this.hp -= amount;
        this.hitFlash = 5; // Flash white for 5 frames when hit
      }
      
      // Helper to draw entity with hit flash
      getDrawColor() {
        if (this.hitFlash > 0) {
          this.hitFlash--;
          return '#ffffff';
        }
        return this.color;
      }
    }

    class Player extends Entity {
      cooldown = 0;
      weaponType: WeaponType = 'Pistol';
      inventory: WeaponType[] = ['Pistol'];
      update() {
        let dx = 0; let dy = 0;
        if (keys['w'] || keys['arrowup']) dy -= 1;
        if (keys['s'] || keys['arrowdown']) dy += 1;
        if (keys['a'] || keys['arrowleft']) dx -= 1;
        if (keys['d'] || keys['arrowright']) dx += 1;

        if (joyState.left.active) {
            dx = joyState.left.dx;
            dy = joyState.left.dy;
        } else if (dx !== 0 && dy !== 0) {
          const invSqrt2 = 0.7071;
          dx *= invSqrt2; dy *= invSqrt2;
        }

        const newX = this.x + dx * this.speed;
        const newY = this.y + dy * this.speed;

        // Collision with obstacles
        if (!checkObstacleCollision(newX, this.y, this.radius)) this.x = newX;
        if (!checkObstacleCollision(this.x, newY, this.radius)) this.y = newY;

        // Map bounds
        this.x = Math.max(this.radius, Math.min(MAP_SIZE - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(MAP_SIZE - this.radius, this.y));

        // Check weapon pickups
        for (let i = pickups.length - 1; i >= 0; i--) {
           const p = pickups[i];
           if (Math.hypot(this.x - p.x, this.y - p.y) < this.radius + p.radius) {
              if (!this.inventory.includes(p.type)) {
                  this.inventory.push(p.type);
              }
              this.weaponType = p.type;
              pickups.splice(i, 1);
           }
        }

        if (this.cooldown > 0) this.cooldown--;
        
        if (joyState.right.active) {
           if (this.cooldown <= 0) {
              const angle = Math.atan2(joyState.right.dy, joyState.right.dx);
              this.shootAngle(angle);
              this.cooldown = WEAPONS[this.weaponType].cooldown;
           }
        } else if (mouse.isDown && this.cooldown <= 0) {
          const angle = Math.atan2(mouse.y + camera.y - this.y, mouse.x + camera.x - this.x);
          this.shootAngle(angle);
          this.cooldown = WEAPONS[this.weaponType].cooldown;
        }
      }

      shootAngle(angle: number) {
        const wp = WEAPONS[this.weaponType];
        for (let i = 0; i < wp.bulletCount; i++) {
           let a = angle;
           if (wp.bulletCount > 1) {
              a += (i - Math.floor(wp.bulletCount/2)) * wp.spread + (Math.random()-0.5)*0.05;
           } else {
              a += (Math.random() - 0.5) * wp.spread;
           }
           bullets.push(new Bullet(this.x, this.y, a, true, wp.color, wp.damage));
        }
      }
      
      draw(ctx: CanvasRenderingContext2D) {
        ctx.fillStyle = this.getDrawColor();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();

        // draw aim line
        let angle = 0;
        if (joyState.right.active) {
            angle = Math.atan2(joyState.right.dy, joyState.right.dx);
        } else {
            angle = Math.atan2(mouse.y + camera.y - this.y, mouse.x + camera.x - this.x);
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x + Math.cos(angle) * 30, this.y + Math.sin(angle) * 30);
        ctx.stroke();
      }
    }

    class Bot extends Entity {
      cooldown = 0;
      reactionDelay = 0; // Improvement: Artificial delay before shooting
      targetX = 0;
      targetY = 0;
      state: 'idle' | 'wander' | 'chase' | 'attack' = 'idle'; // Improvement: Expanded state machine
      wanderTimer = 0;

      update() {
        let distToPlayer = Math.hypot(player.x - this.x, player.y - this.y);
        
        const isPlayerCloaked = stealthZones.some(z => player.x > z.x && player.x < z.x + z.width && player.y > z.y && player.y < z.y + z.height);
        
        if (isPlayerCloaked) {
           distToPlayer = Infinity;
        }

        // Improvement: Logic for dynamic detection range and fairness limiters
        let detectionRange = 500;
        let isPlayerLow = player.hp < 30;
        // If player is low on health, slightly reduce bot detection to give breathing room
        if (isPlayerLow) detectionRange = 350;

        if (distToPlayer < detectionRange && player.hp > 0 && isLineOfSightClear(this, player)) {
           // Decide if we should attack or just chase based on how many bots are already attacking
           let currentAttackers = bots.filter(b => b.state === 'attack').length;
           
           if (distToPlayer < 350) {
             // Improvement: Prevent unfair overwhelming by limiting simultaneous attackers to 3
             if (this.state === 'attack' || currentAttackers < 3) {
                this.state = 'attack';
             } else {
                this.state = 'chase'; // Too crowded, hang back a bit
             }
           } else {
             this.state = 'chase';
           }
        } else {
           if (this.state === 'attack' || this.state === 'chase') {
              this.state = 'wander'; // Lost target
              this.wanderTimer = 0;
           }
        }

        if (this.state === 'idle' || this.state === 'wander') {
          this.wanderTimer--;
          if (this.wanderTimer <= 0) {
            this.state = Math.random() > 0.3 ? 'wander' : 'idle';
            if (this.state === 'wander') {
              // Pick a point inside safe zone
              const angle = Math.random() * Math.PI * 2;
              const dist = Math.random() * safeZone.radius * 0.8;
              this.targetX = safeZone.x + Math.cos(angle) * dist;
              this.targetY = safeZone.y + Math.sin(angle) * dist;
            }
            this.wanderTimer = Math.random() * 90 + 30; // Shorter idle/wander bursts
          }
        } 
        
        let dx = 0, dy = 0;
        
        if (this.state === 'chase' || this.state === 'attack') {
          this.targetX = player.x;
          this.targetY = player.y;

          if (this.state === 'attack') {
            // Improvement: Add reaction delay before shooting
            if (this.reactionDelay > 0) {
              this.reactionDelay--;
            } else if (this.cooldown <= 0) {
               // Improvement: Added shooting inaccuracy (random spread)
               const baseSpread = 0.3; // Base inaccuracy
               const spread = isPlayerLow ? baseSpread * 2 : baseSpread; // Even less accurate if player is dying
               const angle = Math.atan2(player.y - this.y, player.x - this.x) + (Math.random() - 0.5) * spread;
               bullets.push(new Bullet(this.x, this.y, angle, false, '#ff4d4d', 12));
               
               // Bot shooting cooldown: ~500ms - 800ms between shots
               this.cooldown = Math.random() * 20 + 30; 
               this.reactionDelay = Math.random() * 15 + 10; 
            }
          }
        }

        if (this.cooldown > 0) this.cooldown--;

        // Movement execution
        if (this.state !== 'idle') {
          const angleToTarget = Math.atan2(this.targetY - this.y, this.targetX - this.x);
          // Improvement: bots move slightly slower when attacking to simulate aiming
          let currentSpeed = this.state === 'attack' ? this.speed * 0.6 : this.speed;
          
          dx = Math.cos(angleToTarget) * currentSpeed;
          dy = Math.sin(angleToTarget) * currentSpeed;

          // Maintain distance if attacking
          if (this.state === 'attack' && distToPlayer < 200) {
              dx = 0; dy = 0;
          }
          
          const newX = this.x + dx;
          const newY = this.y + dy;

          const inSZ_X = stealthZones.some(z => newX > z.x && newX < z.x + z.width && this.y > z.y && this.y < z.y + z.height);
          if (!checkObstacleCollision(newX, this.y, this.radius) && !inSZ_X) this.x = newX;
          
          const inSZ_Y = stealthZones.some(z => this.x > z.x && this.x < z.x + z.width && newY > z.y && newY < z.y + z.height);
          if (!checkObstacleCollision(this.x, newY, this.radius) && !inSZ_Y) this.y = newY;
        }
      }

      draw(ctx: CanvasRenderingContext2D) {
        ctx.fillStyle = this.getDrawColor();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();

        // draw bot hp
        ctx.fillStyle = 'red';
        ctx.fillRect(this.x - 15, this.y - 25, 30, 5);
        ctx.fillStyle = '#0f0';
        ctx.fillRect(this.x - 15, this.y - 25, 30 * (this.hp / this.maxHp), 5);
      }
    }

    class Bullet {
      x: number; y: number; angle: number; isPlayer: boolean; speed = 12; active = true; radius = 4;
      color: string; damage: number;
      constructor(x: number, y: number, angle: number, isPlayer: boolean, color: string, damage: number) {
        this.x = x + Math.cos(angle) * 20;
        this.y = y + Math.sin(angle) * 20;
        this.angle = angle;
        this.isPlayer = isPlayer;
        this.color = color;
        this.damage = damage;
      }
      update() {
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;

        if (this.x < 0 || this.x > MAP_SIZE || this.y < 0 || this.y > MAP_SIZE) {
          this.active = false;
        }

        if (checkObstacleCollision(this.x, this.y, this.radius)) {
          this.active = false;
        }
      }
      draw(ctx: CanvasRenderingContext2D) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    class Obstacle {
      x: number; y: number; width: number; height: number;
      constructor(x: number, y: number, width: number, height: number) {
        this.x = x; this.y = y; this.width = width; this.height = height;
      }
      draw(ctx: CanvasRenderingContext2D) {
        ctx.fillStyle = '#4a5568';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        ctx.strokeStyle = '#2d3748';
        ctx.lineWidth = 4;
        ctx.strokeRect(this.x, this.y, this.width, this.height);
      }
    }

    class WeaponPickup {
      x: number; y: number; type: WeaponType; radius = 12; pulse = 0;
      constructor(x: number, y: number, type: WeaponType) {
         this.x = x; this.y = y; this.type = type;
      }
      draw(ctx: CanvasRenderingContext2D) {
         this.pulse += 0.05;
         const r = this.radius + Math.sin(this.pulse) * 2;
         ctx.fillStyle = WEAPONS[this.type].color;
         ctx.shadowBlur = 10;
         ctx.shadowColor = ctx.fillStyle;
         ctx.beginPath();
         ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
         ctx.fill();
         ctx.shadowBlur = 0;
         
         ctx.fillStyle = '#05060a';
         ctx.font = 'bold 12px monospace';
         ctx.textAlign = 'center';
         ctx.textBaseline = 'middle';
         ctx.fillText(this.type.charAt(0), this.x, this.y);
      }
    }

    class StealthZone {
      x: number; y: number; width: number; height: number;
      pulse = 0;
      constructor(x: number, y: number, width: number, height: number) {
         this.x = x; this.y = y; this.width = width; this.height = height;
      }
      draw(ctx: CanvasRenderingContext2D) {
         this.pulse += 0.02;
         const alpha = 0.05 + Math.sin(this.pulse) * 0.02;
         ctx.fillStyle = `rgba(0, 242, 255, ${alpha})`;
         ctx.fillRect(this.x, this.y, this.width, this.height);
         
         ctx.strokeStyle = 'rgba(0, 242, 255, 0.3)';
         ctx.lineWidth = 2;
         ctx.strokeRect(this.x, this.y, this.width, this.height);
         
         ctx.save();
         ctx.beginPath();
         ctx.rect(this.x, this.y, this.width, this.height);
         ctx.clip();
         ctx.beginPath();
         for(let i=-this.height; i<this.width+this.height; i+=40) {
            ctx.moveTo(this.x + i, this.y);
            ctx.lineTo(this.x + i - 40, this.y + this.height);
         }
         ctx.strokeStyle = 'rgba(0, 242, 255, 0.1)';
         ctx.stroke();
         ctx.restore();

         ctx.fillStyle = 'rgba(0, 242, 255, 0.7)';
         ctx.font = 'bold 16px monospace';
         ctx.textAlign = 'center';
         ctx.textBaseline = 'middle';
         ctx.fillText('ESCAPE ZONE (CLOAK & HEAL)', this.x + this.width/2, this.y + this.height/2);
      }
    }


    // --- GAME STATE INSTANCES ---
    
    let player = new Player(MAP_SIZE / 2, MAP_SIZE / 2, 15, MAX_HP, 4, '#3b82f6');
    let bots: Bot[] = [];
    let bullets: Bullet[] = [];
    let obstacles: Obstacle[] = [];
    let pickups: WeaponPickup[] = [];
    let stealthZones: StealthZone[] = [];
    
    const safeZone = {
      x: MAP_SIZE / 2,
      y: MAP_SIZE / 2,
      radius: MAP_SIZE * 0.8,
      shrinkRate: 0.05, // Improvement: Starts slow, gets faster
      damageRate: 0.05 // Improvement: Starts low, gets higher
    };

    const camera = { x: 0, y: 0 };

    // Initialization
    const initGame = () => {
       // Clear old state
       obstacles = [];
       stealthZones = [];
       pickups = [];
       bots = [];
       bullets = [];

       const createMaze = (startX: number, startY: number, cols: number, rows: number, cellSize: number, wallThick: number) => {
           const hWalls = Array.from({length: rows + 1}, () => Array.from({length: cols}, () => true));
           const vWalls = Array.from({length: rows}, () => Array.from({length: cols + 1}, () => true));
           const grid = Array.from({length: rows}, () => Array.from({length: cols}, () => false)); 
           const stack: [number, number][] = [[0, 0]];
           grid[0][0] = true;

           while(stack.length > 0) {
               const [cx, cy] = stack[stack.length - 1];
               const neighbors: {nx: number, ny: number, dir: number}[] = [];
               if (cy > 0 && !grid[cy-1][cx]) neighbors.push({nx: cx, ny: cy-1, dir: 0});
               if (cx < cols-1 && !grid[cy][cx+1]) neighbors.push({nx: cx+1, ny: cy, dir: 1});
               if (cy < rows-1 && !grid[cy+1][cx]) neighbors.push({nx: cx, ny: cy+1, dir: 2});
               if (cx > 0 && !grid[cy][cx-1]) neighbors.push({nx: cx-1, ny: cy, dir: 3});
               
               if (neighbors.length > 0) {
                   const n = neighbors[Math.floor(Math.random() * neighbors.length)];
                   grid[n.ny][n.nx] = true;
                   if (n.dir === 0) hWalls[cy][cx] = false;
                   if (n.dir === 1) vWalls[cy][cx+1] = false;
                   if (n.dir === 2) hWalls[cy+1][cx] = false;
                   if (n.dir === 3) vWalls[cy][cx] = false;
                   stack.push([n.nx, n.ny]);
               } else {
                   stack.pop();
               }
           }
           
           for (let r=0; r<=rows; r++) {
               for (let c=0; c<cols; c++) {
                   if (hWalls[r][c]) {
                       if (r > 0 && r < rows && Math.random() < 0.2) continue; // Random loops
                       obstacles.push(new Obstacle(startX + c*cellSize, startY + r*cellSize - wallThick/2, cellSize + wallThick, wallThick));
                   }
               }
           }
           for (let r=0; r<rows; r++) {
               for (let c=0; c<=cols; c++) {
                   if (vWalls[r][c]) {
                       if (c > 0 && c < cols && Math.random() < 0.2) continue;
                       obstacles.push(new Obstacle(startX + c*cellSize - wallThick/2, startY + r*cellSize, wallThick, cellSize + wallThick));
                   }
               }
           }
       };

       // Generate 4 primary mazes in the corners of the safe zone
       const mSize = 6, cSize = 120, wThick = 30;
       createMaze(200, 200, mSize, mSize, cSize, wThick);
       createMaze(1580, 200, mSize, mSize, cSize, wThick);
       createMaze(200, 1580, mSize, mSize, cSize, wThick);
       createMaze(1580, 1580, mSize, mSize, cSize, wThick);

       // Add Escape/Stealth Zones
       stealthZones.push(new StealthZone(1050, 200, 400, 250));
       stealthZones.push(new StealthZone(1050, 2050, 400, 250));
       stealthZones.push(new StealthZone(200, 1050, 250, 400));
       stealthZones.push(new StealthZone(2050, 1050, 250, 400));

       // Scatter a few other obstacles
       for (let i = 0; i < 20; i++) {
         const width = Math.random() * 80 + 40;
         const height = Math.random() * 80 + 40;
         const x = 800 + Math.random() * 900;
         const y = 800 + Math.random() * 900;
         if (Math.hypot(x + width/2 - MAP_SIZE/2, y + height/2 - MAP_SIZE/2) > 200) {
            // Check intersection with stealth zones before placing
            const inSZ = stealthZones.some(z => x < z.x + z.width && x + width > z.x && y < z.y + z.height && y + height > z.y);
            if (!inSZ) {
              obstacles.push(new Obstacle(x, y, width, height));
            }
         }
       }

       // Create weapons
       for (let i = 0; i < 20; i++) {
           let px: number = 0, py: number = 0, valid = false, iter = 0;
           while (!valid && iter < 1000) {
               iter++;
               px = Math.random() * MAP_SIZE;
               py = Math.random() * MAP_SIZE;
               valid = !checkObstacleCollision(px, py, 15);
           }
           const types: WeaponType[] = ['Shotgun', 'MachineGun'];
           pickups.push(new WeaponPickup(px, py, types[Math.floor(Math.random() * types.length)]));
       }

       // Create bots
       for (let i = 0; i < 9; i++) {
         let bx: number = 0, by: number = 0, valid = false, iter = 0;
         while(!valid && iter < 1000) {
            iter++;
            bx = Math.random() * MAP_SIZE;
            by = Math.random() * MAP_SIZE;
            // Improvement: Increased minimum spawn distance from player (500 -> 800) to prevent unfair start
            if (Math.hypot(bx - MAP_SIZE/2, by - MAP_SIZE/2) > 800 && !checkObstacleCollision(bx, by, 15)) {
              const inSZ = stealthZones.some(z => bx > z.x && bx < z.x + z.width && by > z.y && by < z.y + z.height);
              if (!inSZ) valid = true;
            }
         }
         // Improvement: Reduced Bot HP to 50-70 for better balance
         let botHp = Math.floor(Math.random() * 20) + 50; 
         bots.push(new Bot(bx, by, 15, botHp, 2.5 + Math.random(), '#ef4444'));
       }
    };

    // --- GAME LOGIC HELPERS ---

    const checkObstacleCollision = (cx: number, cy: number, cr: number) => {
      for (const obs of obstacles) {
        const testX = cx < obs.x ? obs.x : cx > obs.x + obs.width ? obs.x + obs.width : cx;
        const testY = cy < obs.y ? obs.y : cy > obs.y + obs.height ? obs.y + obs.height : cy;
        const distX = cx - testX;
        const distY = cy - testY;
        if ((distX * distX + distY * distY) <= cr * cr) {
          return true;
        }
      }
      return false;
    };

    const isLineOfSightClear = (a: Entity, b: Entity) => {
        // Basic AABB raycast approximation
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const steps = dist / 20;
        
        for (let i=1; i<steps; i++) {
           const tx = a.x + (dx/steps)*i;
           const ty = a.y + (dy/steps)*i;
           if (checkObstacleCollision(tx, ty, 2)) return false;
        }
        return true;
    }

    // --- GAME LOOP ---

    initGame();

    let lastTime = performance.now();

    const update = () => {
      // Player
      if (player.hp > 0) {
         player.update();
         
         const isPlayerCloaked = stealthZones.some(z => player.x > z.x && player.x < z.x + z.width && player.y > z.y && player.y < z.y + z.height);
         if (isPlayerCloaked && player.hp < MAX_HP) {
            player.hp = Math.min(MAX_HP, player.hp + 0.1); // Heal in safe zones
         }
      }

      // Improvement: Safe zone tuning - scale shrink speed and damage over time
      const zoneProgress = Math.max(0, 1 - (safeZone.radius / (MAP_SIZE * 0.8))); // 0 to ~0.9
      safeZone.shrinkRate = 0.03 + (zoneProgress * 0.25); // Slow early, fast late
      safeZone.damageRate = 0.02 + (zoneProgress * 0.3); // Low early damage, higher late game pressure

      // Safe zone shrink
      if (safeZone.radius > 50) {
        safeZone.radius -= safeZone.shrinkRate;
      }
      
      // Safe zone damage - Player
      if (player.hp > 0) {
        const dFromCenter = Math.hypot(player.x - safeZone.x, player.y - safeZone.y);
        if (dFromCenter > safeZone.radius) {
           player.takeDamage(safeZone.damageRate);
        }
      }

      // Bots
      for (let i = bots.length - 1; i >= 0; i--) {
        const bot = bots[i];
        bot.update();

        // Safe zone damage for bot
        const dFromCenter = Math.hypot(bot.x - safeZone.x, bot.y - safeZone.y);
        if (dFromCenter > safeZone.radius) {
           bot.takeDamage(safeZone.damageRate * 2); // Bots take more damage to force fights
        }

        if (bot.hp <= 0) {
           bots.splice(i, 1);
        }
      }

      // Bullets
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.update();
        if (!b.active) {
           bullets.splice(i, 1);
           continue;
        }

        // Bullet vs Bots
        if (b.isPlayer) {
           for (const bot of bots) {
              if (Math.hypot(b.x - bot.x, b.y - bot.y) < bot.radius + b.radius) {
                 // Improvement: Bullet damage 25 to bots. Kills a 50-70 HP bot in ~2-3 hits.
                 bot.takeDamage(25);
                 b.active = false;
                 break;
              }
           }
        } else {
           // Bullet vs Player
           if (player.hp > 0 && Math.hypot(b.x - player.x, b.y - player.y) < player.radius + b.radius) {
              // Improvement: Reduced bot bullet damage to 12. Player can survive ~8 hits.
              player.takeDamage(12);
              b.active = false;
           }
        }
        
        if (!b.active) bullets.splice(i, 1);
      }

      // Camera follow
      camera.x = player.x - canvas.width / 2;
      camera.y = player.y - canvas.height / 2;

      // Sync React State
      setHealth(prev => {
          const next = Math.max(0, Math.round(player.hp));
          return prev !== next ? next : prev;
      });
      setAliveCount(prev => prev !== bots.length ? bots.length : prev);
      
      setPlayerPos(prev => {
          const nx = Math.round(player.x);
          const ny = Math.round(player.y);
          if (prev.x !== nx || prev.y !== ny) return { x: nx, y: ny };
          return prev;
      });

      setCurrentWeapon(prev => prev !== player.weaponType ? player.weaponType : prev);
      
      setInventoryState(prev => {
          if (prev.length !== player.inventory.length) return [...player.inventory];
          let diff = false;
          for (let i = 0; i < prev.length; i++) {
              if (prev[i] !== player.inventory[i]) diff = true;
          }
          return diff ? [...player.inventory] : prev;
      });

      const dist = Math.hypot(player.x - safeZone.x, player.y - safeZone.y);
      const newStatus = dist > safeZone.radius ? 'CAUTION' : 'STABLE';
      setZoneStatus(prev => prev !== newStatus ? newStatus : prev);

      if (player.hp <= 0) {
          setGameState('gameover');
      } else if (bots.length === 0) {
          setGameState('victory');
      }
    };

    const draw = () => {
      // Clear Screen
      ctx.fillStyle = '#05060a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(-camera.x, -camera.y);

      // Draw Grid
      ctx.strokeStyle = 'rgba(0, 242, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let i = 0; i < MAP_SIZE; i += 100) {
         ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, MAP_SIZE); ctx.stroke();
         ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(MAP_SIZE, i); ctx.stroke();
      }

      // Draw Obstacles
      ctx.fillStyle = '#1a1d2e';
      obstacles.forEach(o => {
        ctx.fillRect(o.x, o.y, o.width, o.height);
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.strokeRect(o.x, o.y, o.width, o.height);
      });

      stealthZones.forEach(z => z.draw(ctx));

      pickups.forEach(p => p.draw(ctx));

      // Draw Safe Zone
      ctx.beginPath();
      ctx.arc(safeZone.x, safeZone.y, safeZone.radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 0, 85, 0.5)';
      ctx.lineWidth = 4;
      ctx.setLineDash([20, 10]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw Player
      if (player.hp > 0) {
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#00f2ff';
        ctx.fillStyle = '#00f2ff';
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        
        const angle = Math.atan2(mouse.y + camera.y - player.y, mouse.x + camera.x - player.x);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(player.x + Math.cos(angle) * 30, player.y + Math.sin(angle) * 30);
        ctx.stroke();
      }

      // Draw Bots
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#ff0055';
      ctx.fillStyle = '#ff0055';
      bots.forEach(bot => {
        ctx.beginPath();
        ctx.arc(bot.x, bot.y, bot.radius, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.shadowBlur = 0;

      // Draw Bullets
      ctx.shadowBlur = 5;
      ctx.shadowColor = '#fff';
      ctx.fillStyle = '#fff';
      bullets.forEach(b => {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.shadowBlur = 0;

      ctx.restore();

      // Draw Joysticks
      const drawJoystick = (joy: typeof joyState.left) => {
         if (!joy.active) return;
         ctx.fillStyle = 'rgba(0, 242, 255, 0.1)';
         ctx.strokeStyle = 'rgba(0, 242, 255, 0.4)';
         ctx.lineWidth = 2;
         ctx.beginPath();
         ctx.arc(joy.startX, joy.startY, 50, 0, Math.PI * 2);
         ctx.fill();
         ctx.stroke();
         
         ctx.fillStyle = 'rgba(0, 242, 255, 0.6)';
         ctx.beginPath();
         ctx.arc(joy.x, joy.y, 20, 0, Math.PI * 2);
         ctx.fill();
      };
      drawJoystick(joyState.left);
      drawJoystick(joyState.right);
    };

    // API for React buttons to switch weapons
    (window as any).switchWeaponToIdx = (idx: number) => {
        if (player.inventory[idx]) {
            player.weaponType = player.inventory[idx];
        }
    };
    (window as any).switchWeaponToType = (type: WeaponType) => {
        if (player.inventory.includes(type)) {
            player.weaponType = type;
        }
    };

    const loop = (time: number) => {
      if (!isRunning) return;
      update();
      draw();
      rAFId = requestAnimationFrame(loop);
    };

    rAFId = requestAnimationFrame(loop);

    return () => {
      isRunning = false;
      cancelAnimationFrame(rAFId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      if (canvas) {
         canvas.removeEventListener('touchstart', handleTouchStart as any);
         canvas.removeEventListener('touchmove', handleTouchMove as any);
         canvas.removeEventListener('touchend', handleTouchEnd as any);
         canvas.removeEventListener('touchcancel', handleTouchEnd as any);
      }
    };
  }, [gameState]);


  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#05060a] font-mono select-none">
      
      {gameState === 'menu' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#05060a]/90 z-50 text-white">
          <h1 className="text-[64px] font-bold mb-8 tracking-[15px] text-center" style={{ textShadow: '0 0 30px var(--neon-cyan)', color: 'white' }}>
            NEON PROTOCOL
          </h1>
          <p className="mb-12 text-cyan-300 opacity-60 uppercase tracking-widest text-center">
            Last Unit Standing Wins<br/><br/>WASD/Joystick to move, Mouse/Joystick to aim & shoot
          </p>
          <button 
            onClick={() => setGameState('playing')}
            className="btn-primary"
          >
            Initialize Core
          </button>
        </div>
      )}

      {gameState === 'playing' && (
        <>
          <canvas ref={canvasRef} className="block w-full h-full cursor-crosshair" style={{ touchAction: 'none' }} />
          <div className="vignette"></div>
          <div className="scanlines"></div>
          
          {/* UI Overlay */}
          <div className="absolute top-0 left-0 w-full h-full p-[30px] flex flex-col justify-between pointer-events-none z-10 box-border">
            
            <div className="flex justify-between items-start">
              <div className="panel">
                <div className="stat-label">Biometric Status</div>
                <div className="stat-value">{health}%</div>
                <div className="hp-bar-container">
                  <div 
                    className="hp-bar-fill"
                    style={{ width: `${Math.max(0, (health / MAX_HP) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="panel flex flex-col items-end">
                <div className="stat-label">Hostiles Remaining</div>
                <div className="stat-value">{String(aliveCount).padStart(2, '0')}</div>
              </div>
            </div>

            <div className="flex justify-between items-end">
              <div className="panel">
                <div className="stat-label">Sector Stability</div>
                <div className="stat-value uppercase" style={{ color: zoneStatus === 'CAUTION' ? 'var(--neon-red)' : 'white' }}>{zoneStatus}</div>
              </div>
              <div className="flex flex-col items-end gap-3">
                <div className="panel flex flex-col items-end">
                  <div className="stat-label">Current Weapon</div>
                  <div className="flex gap-2 mt-1 pointer-events-auto">
                    {inventoryState.map((w, i) => (
                       <button 
                          key={w}
                          onPointerDown={(e) => {
                             e.stopPropagation();
                             (window as any).switchWeaponToType?.(w);
                          }}
                          className="px-2 py-1 text-[12px] border transition-colors shadow-sm cursor-pointer"
                          style={{ 
                             borderColor: currentWeapon === w ? WEAPONS[w].color : 'transparent',
                             color: currentWeapon === w ? '#fff' : 'rgba(255,255,255,0.5)',
                             backgroundColor: currentWeapon === w ? 'rgba(255,255,255,0.1)' : 'transparent',
                             textShadow: currentWeapon === w ? `0 0 5px ${WEAPONS[w].color}` : 'none'
                          }}
                       >
                          {i+1}: {w}
                       </button>
                    ))}
                  </div>
                </div>
                <div className="panel flex flex-col items-end">
                  <div className="stat-label">Position.XZ</div>
                  <div className="text-[14px] opacity-70 mt-1">
                     {playerPos.x} / {playerPos.y}
                  </div>
                </div>
              </div>
            </div>

          </div>
        </>
      )}

      {(gameState === 'gameover' || gameState === 'victory') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#05060a]/90 backdrop-blur-sm z-50 text-white">
          <h2 className="text-[48px] font-bold mb-8 uppercase tracking-[10px]" style={{ color: gameState === 'victory' ? 'var(--neon-cyan)' : 'var(--neon-red)' }}>
            {gameState === 'victory' ? 'PROTOCOL CLEAR' : 'OFFLINE'}
          </h2>
          <button 
            onClick={() => {
              setHealth(100);
              setAliveCount(0);
              setGameState('playing');
            }}
            className="btn-primary"
          >
            Reboot System
          </button>
        </div>
      )}
    </div>
  );
}

