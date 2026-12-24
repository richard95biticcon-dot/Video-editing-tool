/** Logos are often drawings (SVG). The ffmpeg that comes with the app cannot read those on every computer, but every browser can. */

/** As large as the server makes its own copy of a drawing. */
const SIDE = 2048;

export const isDrawing = ({ name, type }: File): boolean => type === 'image/svg+xml' || /\.svg$/i.test(name);

/** The drawing as a PNG, clear where nothing is drawn. Null when this browser cannot read it either. */
export async function pictureOf(file: File): Promise<File | null> {
  const image = new Image();
  // From an address of its own ("blob:") the canvas could not always be read again.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await file.text())}`;
  const { naturalWidth: width, naturalHeight: height } = await image.decode().then(() => image, () => ({ naturalWidth: 0, naturalHeight: 0 }));
  if (!width || !height) return null;
  const scale = SIDE / Math.max(width, height);
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new File([await canvas.convertToBlob({ type: 'image/png' })], `${file.name.replace(/\.svg$/i, '')}.png`, { type: 'image/png' });
}
