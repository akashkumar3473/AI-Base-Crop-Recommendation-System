import { parseSoilCard } from './soilCardFields';

const fileLimit = 20 * 1024 * 1024;
const pageLimit = 5;
const imageLimit = 2800;
const requiredNutrients = 4;
const scannerAssets = `${import.meta.env.BASE_URL}soil-card/`;
const supportedTypes = new Map([
    ['pdf', 'application/pdf'],
    ['jpeg', 'image/jpeg'],
    ['jpg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
]);

function fileType(file) {
    if (!(file instanceof Blob) || !file.size) throw new Error('Choose a photo or PDF of your Soil Health Card.');
    if (file.size > fileLimit) throw new Error('Choose a photo or PDF smaller than 20 MB.');

    const extension = file.name?.split('.').at(-1)?.toLowerCase();
    const type = !file.type || file.type === 'application/octet-stream' ? supportedTypes.get(extension) : file.type;
    if (type !== 'application/pdf' && !['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
        throw new Error('Choose a JPEG, PNG, WebP, or PDF file.');
    }
    return type;
}

function waitFor(operation, signal) {
    return new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
        if (signal.aborted) abort();
    });
}

function rowsFromTokens(tokens, allowJoin = false) {
    const lines = [];
    for (const token of tokens.sort((a, b) => a.baseline - b.baseline)) {
        const line = lines.at(-1);
        const tolerance = line && Math.max(1.5, Math.min(token.height, line.height) * 0.4);
        if (line && token.baseline - line.baseline <= tolerance) {
            line.tokens.push(token);
        } else {
            lines.push({ baseline: token.baseline, height: token.height, tokens: [token] });
        }
    }
    return lines.map(({ tokens: words }) => {
        let left;
        return words.sort((a, b) => a.x - b.x).map((word) => {
            const gap = left ? word.x - left.right : 0;
            const separator = !left || (allowJoin && gap < 0.5) ? ''
                : gap > Math.max(4, Math.min(left.height, word.height) * 0.65) ? '  ' : ' ';
            left = word;
            return separator + word.text;
        }).join('');
    }).join('\n');
}

function textFromPdf(items, viewport) {
    return rowsFromTokens(items.flatMap((item) => {
        if (!item.str?.trim() || !item.transform) return [];
        const [x, baseline] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        return [{ text: item.str.trim(), x, right: x + item.width, baseline, height: item.height || 10 }];
    }), true);
}

function textFromOcr(data) {
    if (!data.blocks?.length) return data.text?.trim() || '';
    const words = data.blocks.flatMap((block) => block.paragraphs)
        .flatMap((paragraph) => paragraph.lines).flatMap((line) => line.words);
    return rowsFromTokens(words.flatMap(({ text, bbox }) => {
        if (!text?.trim() || !bbox) return [];
        return [{
            text: text.trim(), x: bbox.x0, right: bbox.x1, baseline: bbox.y1, height: bbox.y1 - bbox.y0,
        }];
    })) || data.text?.trim() || '';
}

function recognizedNutrients(text) {
    return Object.values(parseSoilCard(text)).filter(({ value }) => value !== '').length;
}

function prepareScanner(signal, report) {
    let workerPromise;
    let recognitionProgress;
    let language = 'eng';
    let pageMode;

    async function open() {
        report('Loading the photo scanner');
        const [{ default: tesseract }, { default: workerPath }, { default: corePath }] = await Promise.all([
            import('tesseract.js/dist/tesseract.esm.min.js'),
            import('tesseract.js/dist/worker.min.js?url'),
            import('tesseract.js-core/tesseract-core-lstm.wasm.js?url'),
        ]);
        signal.throwIfAborted();

        const { createWorker, OEM, PSM } = tesseract;
        pageMode = PSM.AUTO;
        const worker = await new Promise((resolve, reject) => {
            createWorker(language, OEM.LSTM_ONLY, {
                workerPath,
                corePath,
                langPath: `${scannerAssets}ocr/`,
                workerBlobURL: false,
                logger: ({ status, progress }) => {
                    if (status === 'recognizing text') recognitionProgress?.(progress);
                },
                errorHandler: reject,
            }).then(resolve, reject);
        });
        try {
            signal.throwIfAborted();
            return worker;
        } catch (error) {
            await worker.terminate();
            throw error;
        }
    }

    async function recognize(worker, image, languages, progress) {
        if (language !== languages) {
            await waitFor(worker.reinitialize(languages), signal);
            language = languages;
        }
        await waitFor(worker.setParameters({
            tessedit_pageseg_mode: pageMode,
            preserve_interword_spaces: '1',
            user_defined_dpi: '300',
        }), signal);
        recognitionProgress = progress;
        progress(0);
        const { data } = await waitFor(worker.recognize(image, {}, { text: true, blocks: true }), signal);
        return textFromOcr(data);
    }

    return {
        async read(image, progress) {
            workerPromise ??= open();
            const worker = await waitFor(workerPromise, signal);
            const english = await recognize(worker, image, 'eng', progress);
            const count = recognizedNutrients(english);
            if (count === requiredNutrients) return english;

            try {
                report('Checking for Hindi results');
                const bilingual = await recognize(worker, image, 'eng+hin', progress);
                return !english || recognizedNutrients(bilingual) > count ? bilingual : english;
            } catch (error) {
                signal.throwIfAborted();
                if (!english) throw error;
                return english;
            }
        },
        dispose() {
            void workerPromise?.then((worker) => worker.terminate()).catch(() => {});
        },
    };
}

function makeCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(height);
    return canvas;
}

async function readPhoto(file, type, scanner, signal, report) {
    const url = URL.createObjectURL(file.slice(0, file.size, type));
    const image = new Image();
    try {
        image.src = url;
        await waitFor(image.decode(), signal);
        const scale = Math.min(2, imageLimit / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = makeCanvas(image.naturalWidth * scale, image.naturalHeight * scale);
        const context = canvas.getContext('2d', { alpha: false });
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return await scanner.read(canvas, (progress) => report('Reading the card text', progress));
    } finally {
        URL.revokeObjectURL(url);
    }
}

async function readPdf(file, scanner, signal, report) {
    const [pdf, { default: workerPath }, bytes] = await waitFor(Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
        file.arrayBuffer(),
    ]), signal);
    pdf.GlobalWorkerOptions.workerSrc = workerPath;
    const task = pdf.getDocument({
        data: new Uint8Array(bytes),
        cMapUrl: `${scannerAssets}pdf/cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${scannerAssets}pdf/standard_fonts/`,
        wasmUrl: `${scannerAssets}pdf/wasm/`,
        iccUrl: `${scannerAssets}pdf/iccs/`,
        useSystemFonts: true,
        enableXfa: false,
    });

    try {
        const document = await waitFor(task.promise, signal);
        if (document.numPages > pageLimit) throw new CardReadError('Choose a PDF with five pages or fewer.');

        const pages = [];
        for (let index = 1; index <= document.numPages; index += 1) {
            const label = `Reading PDF page ${index} of ${document.numPages}`;
            report(label, (index - 1) / document.numPages);
            const page = await waitFor(document.getPage(index), signal);
            const viewport = page.getViewport({ scale: 1 });
            const { items } = await waitFor(page.getTextContent(), signal);
            const text = textFromPdf(items, viewport);
            const readableCount = recognizedNutrients(text);
            if (readableCount === requiredNutrients) {
                pages.push(text);
            } else {
                const scaled = page.getViewport({ scale: imageLimit / Math.max(viewport.width, viewport.height) });
                const canvas = makeCanvas(scaled.width, scaled.height);
                const render = page.render({
                    canvas, viewport: scaled, background: '#fff', annotationMode: pdf.AnnotationMode.DISABLE,
                });
                try {
                    await waitFor(render.promise, signal);
                } finally {
                    if (signal.aborted) render.cancel();
                }
                const ocrText = await scanner.read(canvas, (progress) => (
                    report(label, (index - 1 + progress) / document.numPages)
                ));
                pages.push(readableCount > 0 && readableCount >= recognizedNutrients(ocrText) ? text : ocrText || text);
                canvas.width = canvas.height = 0;
            }
            page.cleanup();
        }
        return pages.filter(Boolean).join('\n\f\n');
    } finally {
        await task.destroy().catch(() => {});
    }
}

class CardReadError extends Error {}

export async function readSoilCard(file, { signal, onProgress } = {}) {
    const type = fileType(file);
    const limit = AbortSignal.timeout(120000);
    const scanSignal = signal ? AbortSignal.any([signal, limit]) : limit;
    scanSignal.throwIfAborted();
    const report = (stage, progress) => {
        if (!scanSignal.aborted) onProgress?.({ stage, progress });
    };
    const scanner = prepareScanner(scanSignal, report);

    try {
        report('Opening the card');
        const text = type === 'application/pdf'
            ? await readPdf(file, scanner, scanSignal, report)
            : await readPhoto(file, type, scanner, scanSignal, report);
        if (!text.trim()) throw new CardReadError('No text was found. Use a clear photo of the full results table, or enter the values manually.');
        return text.trim();
    } catch (error) {
        if (signal?.aborted) throw signal.reason;
        if (limit.aborted) throw new Error('Reading the card took too long. Try a clear photo of the results table or enter the values manually.');
        if (error instanceof CardReadError) throw error;
        if (error?.name === 'PasswordException') throw new Error('Choose an unlocked PDF or take a clear photo of the results table.');
        throw new Error('Could not read the card. Try a clear JPEG, PNG, WebP, or PDF, or enter the values manually.');
    } finally {
        scanner.dispose();
    }
}
