import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

const modelSize = 224;
const rgbMean = [0.485, 0.456, 0.406];
const rgbStd = [0.229, 0.224, 0.225];
const models = {
    rice: {
        url: 'https://raw.githubusercontent.com/san342147/khetlens/5b8a64be7fbcfcef5a85159bfa90bf63cefbb2af/models/khetlens.onnx',
        sha256: 'a229d77df587c7636ea5113561889db46d5a92ee0d4b4b3aa2470e4d57f7a89e',
        labels: ['healthy', 'riceBrownSpot', 'riceBlast', 'riceBlight', 'riceHispa'],
        thresholds: { healthy: 0.9, riceBrownSpot: 0.75, riceBlast: 0.75, riceBlight: 0.75, riceHispa: 0.75 },
        margin: 0.18,
        output: 'logits',
    },
    maize: {
        url: 'https://huggingface.co/Gopina/maize-disease-classifier/resolve/812be29a9806d94f2d9a2cb84bc09b69b7974e62/model.onnx',
        sha256: 'f193ad03d26b0075edf796e753e92a20a93d9732ee1253f00a9cc9cd2f5279dc',
        labels: ['healthy', 'maizeRust', 'maizeBlight', 'other', 'other'],
        thresholds: { maizeRust: 0.95, maizeBlight: 0.92, healthy: 0.96 },
        margin: 0.3,
    },
};

env.wasm.numThreads = 1;
env.wasm.initTimeout = 22000;
env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };
const sessions = new Map();

async function loadSession(model) {
    const response = await fetch(model.url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'force-cache',
        signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error('Crop model download failed');
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const actual = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
    if (actual !== model.sha256) throw new Error('Crop model integrity check failed');
    return InferenceSession.create(bytes, { executionProviders: ['wasm'] });
}

function getSession(crop, model) {
    let session = sessions.get(crop);
    if (!session) {
        session = loadSession(model).catch((error) => {
            sessions.delete(crop);
            throw error;
        });
        sessions.set(crop, session);
    }
    return session;
}

function imagePixels(image, rice) {
    const canvas = document.createElement('canvas');
    canvas.width = modelSize;
    canvas.height = modelSize;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = 'white';
    context.fillRect(0, 0, modelSize, modelSize);
    context.imageSmoothingQuality = 'low';
    if (rice) {
        // The rice model uses a 256-pixel resize followed by a 224-pixel centre crop.
        const side = Math.min(image.width, image.height) * modelSize / 256;
        const x = (image.width - side) / 2;
        const y = (image.height - side) / 2;
        context.drawImage(image, x, y, side, side, 0, 0, modelSize, modelSize);
    } else {
        context.drawImage(image, 0, 0, modelSize, modelSize);
    }
    return context.getImageData(0, 0, modelSize, modelSize).data;
}

function imageQuality(pixels) {
    let sum = 0;
    let squares = 0;
    let samples = 0;
    for (let offset = 0; offset < pixels.length; offset += 32) {
        const light = .2126 * pixels[offset] + .7152 * pixels[offset + 1] + .0722 * pixels[offset + 2];
        sum += light;
        squares += light * light;
        samples += 1;
    }
    const light = sum / samples;
    if (light < 24) return 'This photo is too dark. Take a close-up in daylight or even light.';
    if (light > 239) return 'This photo is too bright. Try again in even light without glare.';
    const variance = Math.max(0, squares / samples - light ** 2);
    if (Math.sqrt(variance) < 7) {
        return 'This photo has very little visible detail. Focus on one leaf and try again.';
    }
    return '';
}

function inputTensor(pixels, rice) {
    const plane = modelSize * modelSize;
    const data = new Float32Array(plane * 3);
    for (let pixel = 0; pixel < plane; pixel += 1) {
        for (let channel = 0; channel < 3; channel += 1) {
            const value = pixels[pixel * 4 + channel] / 255;
            if (rice) data[channel * plane + pixel] = (value - rgbMean[channel]) / rgbStd[channel];
            else data[pixel * 3 + channel] = value;
        }
    }
    return new Tensor('float32', data, rice ? [1, 3, modelSize, modelSize] : [1, modelSize, modelSize, 3]);
}

function riceProbabilities(values) {
    const max = Math.max(...values);
    const terms = values.map((value) => Math.exp((value - max) / 2.125));
    const sum = terms.reduce((total, value) => total + value, 0);
    return terms.map((value) => value / sum);
}

export async function analyzeCropPhoto({ crop, image }, signal) {
    if (!Object.hasOwn(models, crop) || !image) throw new Error('Select a supported crop and photo');
    const rice = crop === 'rice';
    const pixels = imagePixels(image, rice);
    const qualityIssue = imageQuality(pixels);
    if (qualityIssue) return { status: 'retake', message: qualityIssue };

    const model = models[crop];
    const session = await getSession(crop, model);
    signal.throwIfAborted();
    const tensor = inputTensor(pixels, rice);
    const outputName = model.output ?? session.outputNames[0];
    const output = await session.run({ [session.inputNames[0]]: tensor }, [outputName]);
    signal.throwIfAborted();
    const values = Array.from(output[outputName].data);
    if (values.length !== model.labels.length || !values.every(Number.isFinite)) {
        throw new Error('Unexpected crop model output');
    }
    const probabilities = rice ? riceProbabilities(values) : values;
    const [highest, next] = probabilities.map((score, i) => ({ score, condition: model.labels[i] }))
        .sort((left, right) => right.score - left.score);
    if (!Object.hasOwn(model.thresholds, highest.condition) || highest.score < model.thresholds[highest.condition]
        || highest.score - next.score < model.margin) {
        const candidates = rice && highest.score >= 0.55
            ? [highest, next].filter((entry) => entry.condition !== 'healthy' && entry.score >= 0.12)
                .map((entry) => entry.condition)
            : [];
        return { status: 'uncertain', candidates };
    }
    return { status: 'match', condition: highest.condition };
}
