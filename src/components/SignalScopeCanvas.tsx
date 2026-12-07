import React, { useEffect, useRef } from 'react';
import { polyGridAudio } from '../audio/PolyGridAudioEngine';

interface SignalScopeCanvasProps {
  audioActive: boolean;
  onMeterUpdate?: (peakDb: number) => void;
}

export const SignalScopeCanvas: React.FC<SignalScopeCanvasProps> = ({
  audioActive,
  onMeterUpdate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let frameCounter = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Subtle oscilloscope grid
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          for (let gx = 0; gx < w; gx += 32) {
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
          }
          ctx.stroke();

          const { waveform, spectrum, peakDb } = polyGridAudio.getTelemetryData();
          frameCounter++;
          if (frameCounter % 4 === 0 && onMeterUpdate) {
            onMeterUpdate(peakDb);
          }

          // Spectrum bars in muted cyan
          const barCount = 48;
          const step = Math.max(1, Math.floor(spectrum.length / barCount));
          const barW = w / barCount;
          ctx.fillStyle = 'rgba(6, 182, 212, 0.25)';
          for (let i = 0; i < barCount; i++) {
            const val = spectrum[i * step] / 255;
            const barH = val * (h * 0.85);
            ctx.fillRect(i * barW + 1, h - barH, Math.max(1, barW - 2), barH);
          }

          // Live time-domain oscilloscope trace in amber
          ctx.strokeStyle = audioActive ? '#F59E0B' : '#475569';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const sliceW = w / waveform.length;
          for (let i = 0; i < waveform.length; i++) {
            const v = waveform[i] / 128.0;
            const y = (v * h) / 2;
            if (i === 0) ctx.moveTo(0, y);
            else ctx.lineTo(i * sliceW, y);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [audioActive, onMeterUpdate]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={44}
      className="w-[240px] sm:w-[280px] h-[40px] rounded bg-[#080A0E] border border-[#1E2430] shrink-0"
      aria-label="Live master oscilloscope and spectrum"
    />
  );
};
