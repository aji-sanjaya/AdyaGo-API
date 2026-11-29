import React, { useEffect, useRef } from 'react';

/**
 * Magnetic Iron Filings (Serbuk Besi) Particle Effect
 * Inspired by https://antigravity.google/ & magnetic dipole physics.
 *
 * Characteristics:
 * 1. Clean, concentrated particle field focused ONLY around the magnet (the mouse cursor).
 * 2. Filings align along curved magnetic flux lines.
 * 3. Inertia & magnetic drag: filings follow the cursor with spring tension and lag.
 * 4. Google chromatic spectrum (warm tones on left, cool tones on right).
 * 5. Particles fade out beyond the magnetic influence radius.
 */
export default function AntigravityParticles({ isDark }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    // Magnetic Cursor state
    const magnet = {
      x: width * 0.5,
      y: height * 0.35,
      targetX: width * 0.5,
      targetY: height * 0.35,
      vx: 0,
      vy: 0,
      radius: 200, // Maximum magnetic field reach
      isActive: false,
      hasMoved: false,
    };

    let idleTime = 0;

    const handleMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const newX = e.clientX - rect.left;
      const newY = e.clientY - rect.top;

      magnet.vx = newX - magnet.targetX;
      magnet.vy = newY - magnet.targetY;
      magnet.targetX = newX;
      magnet.targetY = newY;
      magnet.isActive = true;
      magnet.hasMoved = true;
      idleTime = 0;
    };

    const handleMouseLeave = () => {
      magnet.isActive = false;
    };

    const handleTouchMove = (e) => {
      if (e.touches.length > 0) {
        const rect = canvas.getBoundingClientRect();
        const newX = e.touches[0].clientX - rect.left;
        const newY = e.touches[0].clientY - rect.top;

        magnet.vx = newX - magnet.targetX;
        magnet.vy = newY - magnet.targetY;
        magnet.targetX = newX;
        magnet.targetY = newY;
        magnet.isActive = true;
        magnet.hasMoved = true;
        idleTime = 0;
      }
    };

    const handleTouchEnd = () => {
      magnet.isActive = false;
    };

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd);

    // Google Brand Chromatic Spectrum Colors
    const getFilingsColor = (xRatio) => {
      const warm = ['#EA4335', '#FF5252', '#F43F5E', '#FB923C', '#FBBC05'];
      const mid = ['#D946EF', '#A855F7', '#8B5CF6', '#6366F1'];
      const cool = ['#4285F4', '#3B82F6', '#2563EB', '#0EA5E9', '#06B6D4', '#34A853'];

      const r = Math.max(0, Math.min(1, xRatio + (Math.random() - 0.5) * 0.12));
      if (r < 0.4) return warm[Math.floor(Math.random() * warm.length)];
      if (r < 0.6) return mid[Math.floor(Math.random() * mid.length)];
      return cool[Math.floor(Math.random() * cool.length)];
    };

    // Iron Filing (Serbuk Besi) Particle Class
    class IronFiling {
      constructor(index, total) {
        this.index = index;
        this.total = total;
        // Distribute filings at various radii and angles around the magnet center
        this.baseAngle = (index / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        this.baseDist = Math.pow(Math.random(), 0.65) * magnet.radius; // Denser near center
        this.offsetRadius = this.baseDist;

        // Current world position (starts around default magnet pos)
        this.x = magnet.targetX + Math.cos(this.baseAngle) * this.baseDist;
        this.y = magnet.targetY + Math.sin(this.baseAngle) * this.baseDist;
        this.vx = 0;
        this.vy = 0;

        // Filing needle dimensions (thin elongated dash like serbuk besi)
        this.length = Math.random() * 4 + 4; // 4px - 8px length
        this.thickness = Math.random() * 0.7 + 1.8; // 1.8px - 2.5px
        this.angle = this.baseAngle;

        // Dynamic properties
        this.spring = Math.random() * 0.05 + 0.08; // Spring stiffness
        this.damping = Math.random() * 0.04 + 0.84; // Friction damping
        this.jitter = Math.random() * 0.3 + 0.1;

        this.color = getFilingsColor(this.x / width);
        this.alpha = 0;
      }

      update(time) {
        // Smoothly interpolate magnet position with slight inertia
        const targetX = magnet.x + Math.cos(this.baseAngle) * this.offsetRadius;
        const targetY = magnet.y + Math.sin(this.baseAngle) * this.offsetRadius;

        // Distance from current filing to magnet center
        const dxFromMagnet = this.x - magnet.x;
        const dyFromMagnet = this.y - magnet.y;
        const distFromMagnet = Math.hypot(dxFromMagnet, dyFromMagnet);

        // Spring force towards target orbiting position around magnet
        const fx = (targetX - this.x) * this.spring;
        const fy = (targetY - this.y) * this.spring;

        // Drag wake from cursor motion
        this.vx += fx - magnet.vx * 0.04;
        this.vy += fy - magnet.vy * 0.04;

        // Apply magnetic damping
        this.vx *= this.damping;
        this.vy *= this.damping;

        this.x += this.vx;
        this.y += this.vy;

        // Magnetic Field Line Alignment (Dipole flux field orientation)
        // Filings align along field curves: theta = atan2(dy, dx) + angle offset
        const polarAngle = Math.atan2(dyFromMagnet, dxFromMagnet);
        // Tangential magnetic flux loop angle + slight vibration
        const magneticAngle = polarAngle + Math.PI / 2 + Math.sin(time * 0.003 + this.index) * 0.08;
        
        // If moving rapidly, blend angle with velocity vector (kinetic alignment)
        const speed = Math.hypot(this.vx, this.vy);
        if (speed > 1.2) {
          this.angle = Math.atan2(this.vy, this.vx);
        } else {
          this.angle = magneticAngle;
        }

        // Color update based on position across screen
        this.color = getFilingsColor(this.x / width);

        // Alpha calculation: ONLY visible when inside magnetic field radius
        const maxR = magnet.radius;
        if (magnet.hasMoved && distFromMagnet < maxR) {
          // Sharp falloff towards boundary so no filings scatter outside
          const proximity = Math.max(0, 1 - distFromMagnet / maxR);
          const targetAlpha = Math.pow(proximity, 1.2) * (isDark ? 0.95 : 0.85);
          this.alpha += (targetAlpha - this.alpha) * 0.15;
        } else {
          this.alpha += (0 - this.alpha) * 0.1;
        }
      }

      draw() {
        if (this.alpha <= 0.02) return;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        ctx.beginPath();
        const halfLen = this.length * 0.5;
        ctx.moveTo(-halfLen, 0);
        ctx.lineTo(halfLen, 0);

        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.thickness;
        ctx.lineCap = 'round';
        ctx.globalAlpha = this.alpha;

        if (isDark) {
          ctx.shadowColor = this.color;
          ctx.shadowBlur = 5;
        }

        ctx.stroke();
        ctx.restore();
      }
    }

    // Number of iron filings (moderate, clean, tightly clustered)
    const filingsCount = window.innerWidth < 640 ? 55 : 95;
    const filings = [];
    for (let i = 0; i < filingsCount; i++) {
      filings.push(new IronFiling(i, filingsCount));
    }

    // Main animation loop
    const animate = (time) => {
      ctx.clearRect(0, 0, width, height);

      // Smooth lag of magnet following target cursor (springy magnetic feel)
      magnet.x += (magnet.targetX - magnet.x) * 0.22;
      magnet.y += (magnet.targetY - magnet.y) * 0.22;
      magnet.vx *= 0.85;
      magnet.vy *= 0.85;

      // Update & draw each filing
      for (let i = 0; i < filings.length; i++) {
        filings[i].update(time);
        filings[i].draw();
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      cancelAnimationFrame(animationFrameId);
    };
  }, [isDark]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0 transition-opacity duration-300"
      aria-hidden="true"
    />
  );
}
