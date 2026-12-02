const maxFileBytes = 15_000_000;
const maxImageSide = 1600;
const minImageSide = 224;

function supportedImage(bytes) {
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
        && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
        && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    return jpeg || png || webp;
}

export async function prepareCropHealthPhoto(file, signal) {
    if (!file?.size) throw new Error('Choose a leaf photo that contains an image.');
    if (file.size > maxFileBytes) throw new Error('Choose a leaf photo up to 15 MB.');

    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    signal.throwIfAborted();
    if (!supportedImage(header)) throw new Error('Choose a JPEG, PNG, or WebP photo.');

    const source = URL.createObjectURL(file);
    const decoded = new Image();
    const cancelDecode = () => decoded.removeAttribute('src');
    signal.addEventListener('abort', cancelDecode, { once: true });

    try {
        decoded.src = source;
        try {
            await decoded.decode();
        } catch {
            signal.throwIfAborted();
            throw new Error('This photo could not be opened. Try taking it again or choose another photo.');
        }

        signal.throwIfAborted();
        const { naturalWidth: width, naturalHeight: height } = decoded;
        if (Math.min(width, height) < minImageSide) {
            throw new Error(`Choose a sharper close-up at least ${minImageSide} × ${minImageSide} pixels.`);
        }

        const scale = Math.min(1, maxImageSide / Math.max(width, height));
        const canvasWidth = Math.round(width * scale);
        const canvasHeight = Math.round(height * scale);
        if (Math.min(canvasWidth, canvasHeight) < minImageSide) {
            throw new Error('Choose a close-up with the leaf filling the frame.');
        }

        const image = document.createElement('canvas');
        image.width = canvasWidth;
        image.height = canvasHeight;
        const context = image.getContext('2d', { alpha: false });
        if (!context) throw new Error('Your browser could not prepare this photo.');

        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvasWidth, canvasHeight);
        context.imageSmoothingQuality = 'high';
        context.drawImage(decoded, 0, 0, canvasWidth, canvasHeight);

        const preview = await new Promise((resolve) => image.toBlob(resolve, 'image/jpeg', 0.85));
        signal.throwIfAborted();
        if (!preview) throw new Error('Your browser could not create a preview for this photo.');
        return { image, previewUrl: URL.createObjectURL(preview) };
    } finally {
        signal.removeEventListener('abort', cancelDecode);
        decoded.removeAttribute('src');
        URL.revokeObjectURL(source);
    }
}
