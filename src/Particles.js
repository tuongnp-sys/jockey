import { clamp } from './config.js';

export class ParticleSystem {
  constructor() {
    /** @type {Array<{x:number,y:number,vx:number,vy:number,life:number,maxLife:number,size:number,color:string,type:string}>} */
    this.particles = [];
    this.rainDrops = [];
    this.rainActive = false;
  }

  burst(x, y, count = 8, color = '#5C4033', spread = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 80 * spread;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
        size: 3 + Math.random() * 5,
        color,
        type: 'mud',
      });
    }
  }

  comboBurst(x, y, w) {
    this.burst(x, y, 16, '#FFB800', 1.5);
    this.burst(x, y, 10, '#5C4033', 1.2);
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * w * 0.3,
        y,
        vx: (Math.random() - 0.5) * 60,
        vy: -120 - Math.random() * 80,
        life: 0.6,
        maxLife: 0.6,
        size: 2,
        color: '#FFD700',
        type: 'spark',
      });
    }
  }

  setRain(active, w, h) {
    this.rainActive = active;
    if (active && this.rainDrops.length < 40) {
      for (let i = this.rainDrops.length; i < 40; i++) {
        this.rainDrops.push({
          x: Math.random() * w,
          y: Math.random() * h,
          len: 8 + Math.random() * 12,
          speed: 280 + Math.random() * 120,
        });
      }
    }
  }

  update(dt, w, h) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    if (this.rainActive) {
      for (const drop of this.rainDrops) {
        drop.y += drop.speed * dt;
        drop.x += 40 * dt;
        if (drop.y > h) {
          drop.y = -drop.len;
          drop.x = Math.random() * w;
        }
        if (drop.x > w) drop.x = 0;
      }
    }
  }

  render(ctx, w, h) {
    if (this.rainActive) {
      ctx.strokeStyle = 'rgba(174, 198, 220, 0.45)';
      ctx.lineWidth = 1.5;
      for (const drop of this.rainDrops) {
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + 4, drop.y + drop.len);
        ctx.stroke();
      }
    }

    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.particles = [];
  }
}
