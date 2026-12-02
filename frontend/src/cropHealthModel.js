import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { cropHealthModels } from './cropHealthModels';

const modelSize = 224;
const rgbMean = [0.485, 0.456, 0.406];
const rgbStd = [0.229, 0.224, 0.225];
env.wasm.numThreads = 1;
env.wasm.initTimeout = 22000;
env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };
const sessions = new Map();

async function download({ url, sha256 }) {
    const response = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'force-cache',
        signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error('Crop model download failed');
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const actual = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
    if (actual !== sha256) throw new Error('Crop model integrity check failed');
    return bytes;
}

async function loadSession(asset) {
    const [bytes, weights, rules] = await Promise.all([
        download(asset),
        asset.weights && download(asset.weights),
        asset.rules && download(asset.rules).then((data) => JSON.parse(new TextDecoder().decode(data))),
    ]);
    const options = { executionProviders: ['wasm'] };
    if (weights) options.externalData = [{ path: asset.weights.path, data: new Uint8Array(weights) }];
    const session = await InferenceSession.create(bytes, options);
    return { session, rules };
}

function getSession(asset) {
    let pending = sessions.get(asset.url);
    if (!pending) {
        pending = loadSession(asset).catch((error) => {
            sessions.delete(asset.url);
            throw error;
        });
        sessions.set(asset.url, pending);
    }
    return pending;
}

function imagePixels(image, centerCrop) {
    const canvas = document.createElement('canvas');
    canvas.width = modelSize;
    canvas.height = modelSize;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = 'white';
    context.fillRect(0, 0, modelSize, modelSize);
    context.imageSmoothingQuality = 'low';
    if (centerCrop) {
        // Resize the shorter edge to 256, then take a 224-pixel centre crop.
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

function inputTensor(pixels, preprocessing) {
    const plane = modelSize * modelSize;
    const data = new Float32Array(plane * 3);
    const channelFirst = preprocessing === 'imagenet';
    const scale = preprocessing === 'byte-rgb' ? 1 : 255;
    for (let pixel = 0; pixel < plane; pixel += 1) {
        for (let channel = 0; channel < 3; channel += 1) {
            const value = pixels[pixel * 4 + channel] / scale;
            if (channelFirst) data[channel * plane + pixel] = (value - rgbMean[channel]) / rgbStd[channel];
            else data[pixel * 3 + channel] = value;
        }
    }
    return new Tensor('float32', data, channelFirst ? [1, 3, modelSize, modelSize] : [1, modelSize, modelSize, 3]);
}

function probabilitiesFromLogits(values, temperature) {
    const max = Math.max(...values);
    const terms = values.map((value) => Math.exp((value - max) / temperature));
    const sum = terms.reduce((total, value) => total + value, 0);
    return terms.map((value) => value / sum);
}

function matchesTomatoLeaf(pooled, { centroids, min_similarity: minSimilarity }) {
    const size = pooled.length;
    const norm = Math.sqrt(pooled.reduce((sum, value) => sum + value * value, 0));
    if (!Number.isFinite(norm) || norm === 0) return false;
    return centroids.some((centroid) => {
        if (centroid.length !== size) throw new Error('Unexpected tomato model metadata');
        let dot = 0;
        for (let i = 0; i < size; i += 1) dot += centroid[i] * pooled[i];
        return dot / norm >= minSimilarity;
    });
}

export async function analyzeCropPhoto({ crop, image, framing }, signal) {
    if (!Object.hasOwn(cropHealthModels, crop) || !image || framing !== 'leaf') {
        throw new Error('Select a supported crop and leaf close-up');
    }
    const profile = cropHealthModels[crop];
    const { asset } = profile;
    const pixels = imagePixels(image, asset.preprocessing === 'imagenet');
    const qualityIssue = imageQuality(pixels);
    if (qualityIssue) return { status: 'retake', message: qualityIssue };

    const { session, rules } = await getSession(asset);
    signal.throwIfAborted();
    const tensor = inputTensor(pixels, asset.preprocessing);
    const outputName = asset.output ?? session.outputNames[0];
    const outputNames = rules ? [outputName, 'pooled'] : [outputName];
    const output = await session.run({ [session.inputNames[0]]: tensor }, outputNames);
    signal.throwIfAborted();
    if (rules && !matchesTomatoLeaf(output.pooled.data, rules)) return { status: 'uncertain', reason: 'photo-scope' };
    const values = Array.from(output[outputName].data);
    if (values.length !== asset.labels.length || !values.every(Number.isFinite)) {
        throw new Error('Unexpected crop model output');
    }
    const probabilities = asset.temperature ? probabilitiesFromLogits(values, asset.temperature) : values;
    const [highest, next] = probabilities.map((score, i) => ({ score, condition: asset.labels[i] }))
        .sort((left, right) => right.score - left.score);
    const supported = Object.hasOwn(profile.thresholds, highest.condition);
    if (!supported || highest.score < profile.thresholds[highest.condition] || highest.score - next.score < profile.margin) {
        const candidates = crop === 'rice' && highest.score >= 0.55
            ? [highest, next].filter((entry) => entry.condition !== 'healthy' && entry.score >= 0.12)
                .map((entry) => entry.condition)
            : [];
        return { status: 'uncertain', reason: supported ? 'low-confidence' : 'coverage', candidates };
    }
    const condition = highest.condition.endsWith('Healthy') ? 'healthy' : highest.condition;
    return { status: 'match', condition };
}
