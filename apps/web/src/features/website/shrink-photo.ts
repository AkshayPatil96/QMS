import { UploadError } from '@/components/media-input';

const longestSide = 1600;

/**
 * Makes a photo at most 1,600 pixels wide or high and saves it as JPEG. Phone
 * photos become a few hundred KB and lose the place where they were taken.
 */
export async function shrinkPhoto(file: File) {
  const image = await createImageBitmap(file).catch(() => null);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!image || !context)
    throw new UploadError(
      `${file.name} could not be opened. Choose a JPEG, PNG or WEBP photo.`,
    );
  const scale = Math.min(1, longestSide / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  // JPEG has no transparency and would turn it black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.82),
  );
  if (!blob) throw new UploadError(`${file.name} could not be prepared.`);
  return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.jpg`, {
    type: 'image/jpeg',
  });
}
