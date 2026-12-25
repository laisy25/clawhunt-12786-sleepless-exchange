/**
 * Deterministic print grain, created once at startup. No Math.random() and no
 * external image. The renderer samples the same texture at an offset derived
 * from the frame number, so seeking to the same time yields the same pixels.
 */

function seeded(seed) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function createGrainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 960;
  const ctx = canvas.getContext('2d', { alpha: true });
  const image = ctx.createImageData(canvas.width, canvas.height);
  const random = seeded(0x51e3e);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 128 + (random() - 0.5) * 154;
    const c = Math.max(0, Math.min(255, Math.round(v)));
    image.data[i] = c;
    image.data[i + 1] = c;
    image.data[i + 2] = c;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
