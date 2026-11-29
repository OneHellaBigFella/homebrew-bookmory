/** Average a cover's dominant colour into a darkened, spine-friendly tone. */
export async function spineColorFromCover(url: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 16; c.height = 24;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, 16, 24);
        const { data } = ctx.getImageData(0, 0, 16, 24);
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < data.length; i += 4) {
          const max = Math.max(data[i], data[i + 1], data[i + 2]);
          const min = Math.min(data[i], data[i + 1], data[i + 2]);
          const w = 1 + (max - min) / 32; // favour saturated pixels
          r += data[i] * w; g += data[i + 1] * w; b += data[i + 2] * w; n += w;
        }
        const k = 0.72; // darken so gold text reads well
        const hex = (v: number) => Math.round((v / n) * k).toString(16).padStart(2, '0');
        resolve(`#${hex(r)}${hex(g)}${hex(b)}`);
      } catch { resolve(undefined); }
    };
    img.onerror = () => resolve(undefined);
    img.src = url;
  });
}
