'use client';
// Setu the weaver bird, ready to drop into web/src/components. No packages needed.
// Copy the kit's `motion` and `expressions/webp` folders into web/public/mascot/ first.
//   <Setu state="listening" size={200} />
import { useSyncExternalStore } from 'react';

const MOTION = {
  idle: 'neutral', wave: 'happy', listening: 'listening', thinking: 'thinking', talking: 'talking',
  celebrate: 'excited', proud: 'proud', sorry: 'sorry', sleeping: 'sleepy', point: 'wink', hop: 'neutral',
} as const; // motion -> still shown when the phone asks for reduced motion

export type SetuState = keyof typeof MOTION;

// Transparent WebM is about 8 times smaller than WebP, but Safari and every iPhone browser show it on black.
type Mode = 'still' | 'webm' | 'webp';
const QUERY = '(prefers-reduced-motion: reduce)';
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
const pickMode = (): Mode => {
  if (window.matchMedia(QUERY).matches) return 'still';
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua)) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return apple ? 'webp' : 'webm';
};
const serverMode = (): Mode => 'still';

export function Setu({ state = 'idle', size = 200, label = '', base = '/mascot', className }: {
  state?: SetuState; size?: number; /** Leave empty when text beside Setu says the same thing. */ label?: string; base?: string; className?: string;
}) {
  const mode = useSyncExternalStore(subscribe, pickMode, serverMode);
  const still = `${base}/expressions/webp/setu-${MOTION[state]}.webp`;
  if (mode === 'webm') {
    return (
      <video
        key={state} src={`${base}/motion/webm/setu-${state}.webm`} poster={still} width={size} height={size} className={className}
        autoPlay muted playsInline loop={state !== 'wave'} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      />
    );
  }
  const src = mode === 'still' ? still : `${base}/motion/webp/setu-${state}.webp`;
  // eslint-disable-next-line @next/next/no-img-element -- next/image would drop the animation
  return <img key={src} src={src} width={size} height={size} alt={label} className={className} draggable={false} />;
}
