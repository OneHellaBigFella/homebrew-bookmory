import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/** Camera ISBN scanner. Uses the built-in BarcodeDetector where available (Android Chrome), ZXing elsewhere (iPhone). */
export function Scanner({ onIsbn, onClose }: { onIsbn: (isbn: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    const done = (code: string) => {
      const isbn = code.replace(/\D/g, '');
      if (/^97[89]\d{10}$/.test(isbn)) { stop(); navigator.vibrate?.(40); onIsbn(isbn); }
    };
    (async () => {
      try {
        if ('BarcodeDetector' in window) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          video.current!.srcObject = stream;
          await video.current!.play();
          const detector = new (window as any).BarcodeDetector({ formats: ['ean_13'] });
          let raf = 0;
          const tick = async () => {
            try { const codes = await detector.detect(video.current); if (codes[0]) return done(codes[0].rawValue); } catch { /* frame not ready */ }
            raf = requestAnimationFrame(tick);
          };
          stop = () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); };
          tick();
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const reader = new BrowserMultiFormatReader();
          const ctl = await reader.decodeFromVideoDevice(undefined, video.current!, (res) => { if (res) done(res.getText()); });
          stop = () => ctl.stop();
          if (cancelled) stop();
        }
      } catch (e) {
        setError((e as Error).name === 'NotAllowedError' ? 'Camera permission was denied.' : 'Could not start the camera.');
      }
    })();
    return () => { cancelled = true; stop(); };
  }, [onIsbn]);

  return (
    <motion.div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="relative w-full max-w-sm aspect-[3/4] rounded-2xl overflow-hidden bg-black">
        <video ref={video} className="w-full h-full object-cover" playsInline muted />
        <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-28 border-2 border-gold/80 rounded-xl" aria-hidden />
        <motion.div className="absolute inset-x-10 h-0.5 bg-accent/80" animate={{ top: ['38%', '62%', '38%'] }} transition={{ repeat: Infinity, duration: 2 }} aria-hidden />
      </div>
      <p className="text-white/80 mt-4 text-center text-sm">{error ?? 'Point at the barcode on the back of the book'}</p>
      <button className="btn-ghost mt-4 bg-white/10 text-white" onClick={onClose}>Close</button>
    </motion.div>
  );
}
