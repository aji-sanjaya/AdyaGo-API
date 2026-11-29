import React, { useEffect, useRef } from 'react';

/**
 * Interactive Spotlight Glow (Linear / Raycast Style)
 * 
 * Clean, modern, distraction-free ambient spotlight that smoothly tracks 
 * mouse movement with fluid physics (inertia & damping).
 * 
 * Features:
 * - Fluid spring/lerp tracking behind glassmorphism elements.
 * - Dual ambient orbs for continuous depth even when mouse is still.
 * - Subtle micro-pattern illuminated only under the spotlight mask.
 * - High-performance GPU-composited CSS transforms (zero canvas particle lag).
 */
export default function SpotlightBackground({ isDark }) {
  const containerRef = useRef(null);
  const spotlightRef = useRef(null);

  useEffect(() => {
    let animId;
    let targetX = window.innerWidth * 0.5;
    let targetY = 220;
    let currentX = targetX;
    let currentY = targetY;
    let opacity = 0;
    let targetOpacity = 1;

    const onMouseMove = (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      targetOpacity = 1;
    };

    const onMouseLeave = () => {
      // Fade out spotlight slightly when mouse leaves viewport
      targetOpacity = 0.35;
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    const updatePhysics = () => {
      // Smooth lerp (linear interpolation with damping)
      currentX += (targetX - currentX) * 0.085;
      currentY += (targetY - currentY) * 0.085;
      opacity += (targetOpacity - opacity) * 0.05;

      if (spotlightRef.current) {
        spotlightRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
        spotlightRef.current.style.opacity = opacity.toFixed(3);
      }

      animId = requestAnimationFrame(updatePhysics);
    };

    animId = requestAnimationFrame(updatePhysics);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden select-none z-0 transition-colors duration-500"
    >
      {/* 1. Permanent Static Ambient Orbs (Soft Depth) */}
      <div
        className={`absolute -top-32 left-1/2 -translate-x-1/2 w-[750px] h-[380px] rounded-full blur-[130px] transition-all duration-700 pointer-events-none ${
          isDark
            ? 'bg-gradient-to-b from-indigo-600/20 via-cyan-500/10 to-transparent'
            : 'bg-gradient-to-b from-indigo-300/25 via-sky-200/20 to-transparent'
        }`}
      />
      <div
        className={`absolute top-1/3 -left-40 w-[450px] h-[450px] rounded-full blur-[140px] transition-all duration-700 pointer-events-none ${
          isDark ? 'bg-cyan-600/10' : 'bg-sky-300/15'
        }`}
      />
      <div
        className={`absolute bottom-10 -right-40 w-[500px] h-[500px] rounded-full blur-[140px] transition-all duration-700 pointer-events-none ${
          isDark ? 'bg-violet-600/10' : 'bg-indigo-300/15'
        }`}
      />

      {/* 2. Micro Dot Grid (Ultra subtle, gives engineering texture) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          isDark ? 'opacity-[0.035]' : 'opacity-[0.04]'
        }`}
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(255, 255, 255, 0.8) 1px, transparent 1px)'
            : 'radial-gradient(rgba(0, 0, 0, 0.8) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* 3. Interactive Floating Spotlight Follower (Linear / Raycast Style) */}
      <div
        ref={spotlightRef}
        className="absolute top-0 left-0 -ml-[350px] -mt-[350px] w-[700px] h-[700px] rounded-full pointer-events-none will-change-transform"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(99, 102, 241, 0.16) 0%, rgba(6, 182, 212, 0.09) 35%, rgba(15, 23, 42, 0) 70%)'
            : 'radial-gradient(circle, rgba(99, 102, 241, 0.10) 0%, rgba(14, 165, 233, 0.06) 40%, rgba(255, 255, 255, 0) 70%)',
          filter: 'blur(30px)',
        }}
      />
    </div>
  );
}
