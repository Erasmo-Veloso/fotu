"use client";
import { useEffect, useRef, useState } from "react";

const MOBILE = "(max-width: 700px)";
const label = "Vídeo de apresentação da Fotu: importar as fotografias do Google Drive, organizar a galeria, partilhar um único link e cada convidado encontrar as suas fotografias com uma selfie.";

export default function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [format, setFormat] = useState<"horizontal" | "vertical" | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const query = window.matchMedia(MOBILE);
    const update = () => setFormat(query.matches ? "vertical" : "horizontal");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.muted = true;
    setMuted(true);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) void element.play().catch(() => setPlaying(false));
  }, [format]);
  function togglePlay() {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setPlaying(false)); else element.pause();
  }
  function toggleSound() {
    const element = video.current;
    if (!element) return;
    element.muted = !element.muted;
    setMuted(element.muted);
    if (!element.muted) { element.currentTime = 0; void element.play().catch(() => setPlaying(false)); }
  }
  return <div className="hero-video">
    {format ? <>
      <video key={format} ref={video} src={`/video/fotu-${format}.mp4`} poster={`/video/fotu-${format}.jpg`} aria-label={label}
        muted loop playsInline preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className="hero-video-controls">
        <button type="button" onClick={togglePlay}>{playing ? "Pausar" : "Reproduzir"}</button>
        <button type="button" onClick={toggleSound}>{muted ? "Ligar som" : "Desligar som"}</button>
      </div>
    </> : <picture>
      <source media={MOBILE} srcSet="/video/fotu-vertical.jpg" />
      <img src="/video/fotu-horizontal.jpg" alt={label} />
    </picture>}
  </div>;
}
