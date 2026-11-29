import { motion } from 'framer-motion';

/** Half-star rating. Tap the left half of a star for .5. Tap the current value to clear. */
export function StarRating({ value = 0, onChange, size = 28 }: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - (n - 1)));
        return (
          <motion.button key={n} type="button" whileTap={{ scale: 1.3 }} disabled={!onChange}
            onClick={(e) => {
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const v = n - (e.clientX - rect.left < rect.width / 2 ? 0.5 : 0);
              onChange?.(v === value ? undefined : v);
            }}
            aria-label={`${n} star${n > 1 ? 's' : ''}`} className="relative" style={{ width: size, height: size }}>
            <svg viewBox="0 0 24 24" className="absolute inset-0 text-ink/20" aria-hidden><path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
            <svg viewBox="0 0 24 24" className="absolute inset-0 text-gold" style={{ clipPath: `inset(0 ${100 - fill * 100}% 0 0)` }} aria-hidden><path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
          </motion.button>
        );
      })}
    </div>
  );
}
