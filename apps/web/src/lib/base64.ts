/** The bytes as base64, without the "data:" part in front. */
export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]!);
    reader.onerror = () => reject(reader.error!);
    reader.readAsDataURL(blob);
  });
}
