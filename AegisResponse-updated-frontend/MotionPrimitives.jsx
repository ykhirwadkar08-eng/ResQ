import { useEffect, useRef, useState } from 'react';

function useMotionAllowed(isLiteMode = false) {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (isLiteMode) {
      setAllowed(false);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia?.('(pointer: fine)').matches;
    setAllowed(!reduced && Boolean(finePointer));
  }, [isLiteMode]);

  return allowed;
}

/**
 * SilkPageBackdrop: Soft fabric-like ambient gradient behind the dashboard's
 * top visual area that responds gently to pointer movement on desktop.
 */
export function SilkPageBackdrop({ isLiteMode = false }) {
  const motionAllowed = useMotionAllowed(isLiteMode);
  const [pos, setPos] = useState({ x: 50, y: 20 });

  useEffect(() => {
    if (!motionAllowed) return;
    const handleMove = (e) => {
      const x = Math.round((e.clientX / window.innerWidth) * 100);
      const y = Math.round((e.clientY / window.innerHeight) * 100);
      setPos({ x, y });
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [motionAllowed]);

  if (isLiteMode) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-64 overflow-hidden rounded-3xl"
    >
      <div
        className="h-full w-full transition-[background] duration-500 ease-out"
        style={{
          background: `radial-gradient(60% 90% at ${pos.x}% ${pos.y}%, rgba(56, 189, 248, 0.09), rgba(99, 102, 241, 0.05) 45%, transparent 78%)`,
        }}
      />
    </div>
  );
}

/**
 * PourScrollProgress: Restrained liquid-fill progress accent along the top
 * of longer informational or analytics views.
 */
export function PourScrollProgress({ isLiteMode = false }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (isLiteMode) return;
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      if (max <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isLiteMode]);

  if (isLiteMode) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-16 z-30 h-[2px] bg-transparent"
    >
      <div
        className="h-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-cyan-300 transition-[width] duration-150 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

/**
 * PondRippleSurface: Quiet water-ripple response to pointer movement over
 * decorative summary cards (never wraps buttons, forms, maps, or live alerts).
 */
export function PondRippleSurface({ children, className = '', isLiteMode = false }) {
  const motionAllowed = useMotionAllowed(isLiteMode);
  const [ripples, setRipples] = useState([]);
  const lastSpawnRef = useRef(0);

  const handlePointerEnter = (e) => {
    if (!motionAllowed) return;
    const now = Date.now();
    if (now - lastSpawnRef.current < 450) return;
    lastSpawnRef.current = now;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const id = now;
    setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 900);
  };

  return (
    <div
      onPointerEnter={handlePointerEnter}
      className={`relative overflow-hidden ${className}`}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="aegis-pond-ripple pointer-events-none absolute h-24 w-24 rounded-full border border-cyan-400/25 bg-cyan-400/5"
          style={{ left: r.x, top: r.y }}
        />
      ))}
      {children}
    </div>
  );
}

/**
 * FlashlightSurface: Subtle optional focus treatment for decorative or
 * explanatory areas only. Never hides operational data.
 */
export function FlashlightSurface({ children, className = '', isLiteMode = false }) {
  const motionAllowed = useMotionAllowed(isLiteMode);
  const [spot, setSpot] = useState(null);

  const handleMove = (e) => {
    if (!motionAllowed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={() => setSpot(null)}
      className={`relative overflow-hidden ${className}`}
    >
      {spot && !isLiteMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(220px circle at ${spot.x}px ${spot.y}px, rgba(56, 189, 248, 0.08), transparent 75%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}

/**
 * FollowTextHeading: Subtle, low-amplitude letter-level cursor response for
 * selected page headings on desktop. Preserves normal reading.
 */
export function FollowTextHeading({ text, className = '', isLiteMode = false }) {
  const motionAllowed = useMotionAllowed(isLiteMode);
  const [offset, setOffset] = useState(0);

  if (!motionAllowed) {
    return <h1 className={className}>{text}</h1>;
  }

  return (
    <h1
      className={className}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const rel = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        setOffset(rel * 1.4);
      }}
      onPointerLeave={() => setOffset(0)}
      style={{
        letterSpacing: `${offset * 0.02}em`,
        transition: 'letter-spacing 180ms ease-out',
      }}
    >
      {text}
    </h1>
  );
}
