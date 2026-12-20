"use client";

import { useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/* The launch film. Plays muted on loop like a showreel; a tap on the film or
   the button restarts it with sound. */
export function FilmPlayer({ sound, mute }: { sound: string; mute: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (muted) {
      v.currentTime = 0;
      v.muted = false;
      v.controls = true;
      void v.play();
      setMuted(false);
    } else {
      v.muted = true;
      setMuted(true);
    }
  }

  return (
    <div className="lp-film">
      <video
        ref={ref}
        onClick={muted ? toggle : undefined}
        style={muted ? { cursor: "pointer" } : undefined}
        className="lp-film-video"
        src="/media/haatsetu-film.mp4"
        poster="/media/haatsetu-film-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="HaatSetu launch film"
      />
      <button type="button" onClick={toggle} className="lp-film-sound">
        {muted ? <Volume2 size={16} /> : <VolumeX size={16} />}
        {muted ? sound : mute}
      </button>
    </div>
  );
}
