const MAX_SIDE_PX = 1600;
const JPEG_QUALITY = 0.75;

/** Makes a photo lighter in the browser. Returns the original if it cannot be read. */
export async function shrinkPhoto(photo: File): Promise<File> {
  try {
    const image = await createImageBitmap(photo);
    const scale = Math.min(1, MAX_SIDE_PX / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    return blob && blob.size < photo.size
      ? new File([blob], photo.name, { type: "image/jpeg" })
      : photo;
  } catch {
    return photo;
  }
}
