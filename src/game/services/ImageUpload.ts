export async function cropSquareImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const canvas = document.createElement('canvas');
    const size = 128;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image canvas unavailable');

    const { naturalWidth, naturalHeight } = image;
    const crop = Math.min(naturalWidth, naturalHeight);
    context.drawImage(image, (naturalWidth - crop) / 2, (naturalHeight - crop) / 2, crop, crop, 0, 0, size, size);
    return canvas.toDataURL('image/webp', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}
