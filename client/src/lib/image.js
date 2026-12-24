const SKIN_SIZE = 512;
const MAX_FILE_SIZE = 512 * 1024;

const toWebp = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));

/** Cuts any image to a square WebP file that the server accepts. This also removes its metadata. */
export async function createSkinFile(file) {
    const image = await createImageBitmap(file);
    const size = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(size, SKIN_SIZE);
    canvas
        .getContext("2d")
        .drawImage(
            image,
            (image.width - size) / 2,
            (image.height - size) / 2,
            size,
            size,
            0,
            0,
            canvas.width,
            canvas.height
        );
    image.close();

    for (const quality of [0.9, 0.7, 0.5]) {
        const blob = await toWebp(canvas, quality);
        if (blob?.type !== "image/webp") throw new Error("이 브라우저는 WebP 변환을 지원하지 않습니다.");
        if (blob.size <= MAX_FILE_SIZE) return blob;
    }
    throw new Error("이미지가 너무 큽니다.");
}
