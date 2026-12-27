'use client';

import { useEffect, useRef } from 'react';

/**
 * Falling snow over the storefront.
 *
 * Drawn on one canvas rather than as DOM nodes, so a few hundred flakes cost
 * almost nothing. It is decoration and nothing else: it never takes a click,
 * never reaches a screen reader, stops while the tab is in the background, and
 * does not run at all for anyone who has asked for reduced motion.
 */
export function Snow() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let frame = 0;
    let running = false;
    let flakes: { x: number; y: number; r: number; speed: number; drift: number; phase: number }[] = [];

    const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

    function build() {
      width = window.innerWidth;
      height = window.innerHeight;
      const scale = dpr();
      canvas!.width = Math.floor(width * scale);
      canvas!.height = Math.floor(height * scale);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(scale, 0, 0, scale, 0, 0);

      // Fewer flakes on a phone: same effect, a fraction of the work.
      const count = width < 640 ? 45 : width < 1100 ? 80 : 120;
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.8 + Math.random() * 2.2,
        speed: 0.25 + Math.random() * 0.75,
        drift: 0.25 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2
      }));
    }

    function draw() {
      if (!running) return;
      ctx!.clearRect(0, 0, width, height);
      ctx!.fillStyle = 'rgba(255, 255, 255, 0.85)';

      for (const f of flakes) {
        f.y += f.speed;
        f.phase += 0.01;
        f.x += Math.sin(f.phase) * f.drift * 0.5;

        if (f.y - f.r > height) {
          f.y = -f.r;
          f.x = Math.random() * width;
        }
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;

        ctx!.beginPath();
        ctx!.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx!.fill();
      }
      frame = requestAnimationFrame(draw);
    }

    function start() {
      if (running || motion.matches) return;
      running = true;
      frame = requestAnimationFrame(draw);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(frame);
      ctx!.clearRect(0, 0, width, height);
    }

    // A background tab should not be burning the visitor's battery.
    const onVisibility = () => (document.hidden ? stop() : start());
    const onResize = () => {
      build();
    };
    const onMotionChange = () => (motion.matches ? stop() : start());

    build();
    start();

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    motion.addEventListener('change', onMotionChange);

    return () => {
      stop();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      motion.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] select-none"
      style={{ contain: 'strict' }}
    />
  );
}
