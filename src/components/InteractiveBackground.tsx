"use client";

import React, { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  r: number;
  angle: number;
  distance: number;
  orbitalSpeed: number;
  radialSpeed: number;
  noiseOffset: number;
  alpha: number;
  depth: number;
  color: string;
}

export default function InteractiveBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particles: Particle[] = [];
    const maxParticles = 150;

    const createParticle = (initRandomDistance = false): Particle => {
      const colors = ["#00c4b4", "#2af5d5", "#06b6d4", "#00ffff", "#14b8a6"];
      const maxDist = Math.sqrt((width / 2) ** 2 + (height / 2) ** 2);
      
      return {
        x: 0,
        y: 0,
        r: Math.random() * 1.1 + 0.4,
        angle: Math.random() * Math.PI * 2,
        distance: initRandomDistance ? Math.random() * maxDist * 0.95 : 10 + Math.random() * 30,
        orbitalSpeed: (Math.random() * 0.0008 + 0.0003) * (Math.random() > 0.5 ? 1 : -1),
        radialSpeed: Math.random() * 0.12 + 0.04,
        noiseOffset: Math.random() * 100,
        alpha: Math.random() * 0.28 + 0.08,
        depth: Math.random() * 1.3 + 0.4, // Z Depth: higher value = closer, larger, faster
        color: colors[Math.floor(Math.random() * colors.length)]
      };
    };

    // Initialize particles
    for (let i = 0; i < maxParticles; i++) {
      particles.push(createParticle(true));
    }

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener("resize", handleResize);

    const draw = () => {
      // Background base color
      ctx.fillStyle = "#030708";
      ctx.fillRect(0, 0, width, height);

      // Subtle radial vignetted overlay
      const radialGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      radialGrad.addColorStop(0, "rgba(8, 28, 32, 0.42)");
      radialGrad.addColorStop(1, "rgba(3, 7, 8, 1)");
      ctx.fillStyle = radialGrad;
      ctx.fillRect(0, 0, width, height);

      const centerX = width / 2;
      const centerY = height / 2;

      particles.forEach((p, index) => {
        // Orbit around the center
        p.angle += p.orbitalSpeed / p.depth;
        
        // Spiral slowly outward
        p.distance += p.radialSpeed / p.depth;

        // Random noise wave floating drift
        p.noiseOffset += 0.0015;
        const driftX = Math.sin(p.noiseOffset + p.angle) * (6 * p.depth);
        const driftY = Math.cos(p.noiseOffset * 1.2) * (6 * p.depth);

        // Map polar coordinates to Cartesian screen coordinates
        const targetX = centerX + Math.cos(p.angle) * p.distance + driftX;
        const targetY = centerY + Math.sin(p.angle) * p.distance + driftY;

        p.x = targetX;
        p.y = targetY;

        // Recycle if particles swirl off screen bounds
        const boundaryRadius = Math.sqrt(centerX ** 2 + centerY ** 2);
        if (p.distance > boundaryRadius * 1.05) {
          particles[index] = createParticle(false);
          return;
        }

        // Apply depth scale size and opacity calculations
        const size = p.r * p.depth;
        const opacity = p.alpha * (p.depth / 1.7);

        // Draw soft outer glow
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = opacity * 0.22;
        ctx.fill();

        // Draw solid bright core
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = opacity;
        ctx.fill();
      });

      // Reset transparency
      ctx.globalAlpha = 1.0;
      animationFrameId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        zIndex: -1,
        pointerEvents: "none"
      }}
    />
  );
}
