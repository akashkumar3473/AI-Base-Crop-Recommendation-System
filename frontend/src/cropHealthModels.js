const tomatoBase = 'https://raw.githubusercontent.com/rabbive/plant-disease-detection/e6ba5877d9e20aaf893c64b2610d21f940317d8c/deploy/static/';
const vegetablesBase = 'https://huggingface.co/imaflower/plantvillage-mobilenetv3/resolve/d76fe187be1c4c3a5474f835a7a70cd08c7ab085/';

const assets = {
    rice: {
        url: 'https://raw.githubusercontent.com/san342147/khetlens/5b8a64be7fbcfcef5a85159bfa90bf63cefbb2af/models/khetlens.onnx',
        sha256: 'a229d77df587c7636ea5113561889db46d5a92ee0d4b4b3aa2470e4d57f7a89e',
        labels: ['healthy', 'riceBrownSpot', 'riceBlast', 'riceBlight', 'riceHispa'],
        preprocessing: 'imagenet',
        temperature: 2.125,
        output: 'logits',
    },
    maize: {
        url: 'https://huggingface.co/Gopina/maize-disease-classifier/resolve/812be29a9806d94f2d9a2cb84bc09b69b7974e62/model.onnx',
        sha256: 'f193ad03d26b0075edf796e753e92a20a93d9732ee1253f00a9cc9cd2f5279dc',
        labels: ['healthy', 'maizeRust', 'maizeBlight', 'other', 'other'],
        preprocessing: 'unit-rgb',
    },
    tomato: {
        url: `${tomatoBase}model.onnx`,
        sha256: 'cbdc1e552e7a9221f88444cf55c919172ea56358f227ce123bfa212544d0171d',
        rules: {
            url: `${tomatoBase}rules.json`,
            sha256: '59545e9d757c964c1bfb4ebdb658c722ed370fa7cd8488bc65f070f3f455758a',
        },
        labels: [
            'vegetableBacterialSpot', 'vegetableEarlyBlight', 'vegetableLateBlight', 'other', 'tomatoSeptoria',
            'other', 'other', 'other', 'other', 'healthy',
        ],
        preprocessing: 'byte-rgb',
        output: 'probs',
    },
    vegetables: {
        url: `${vegetablesBase}model.onnx`,
        sha256: 'c6a962f699ddc820108231b23454b6a4e242407044c2c2514a0f6294d35428fc',
        weights: {
            path: 'model.onnx.data',
            url: `${vegetablesBase}model.onnx.data`,
            sha256: 'c03d114add89db13d850e5bbe0a7c09040cf6caf1acfbbd489c21234fa6dcb5e',
        },
        labels: [
            'pepperBacterialSpot', 'pepperHealthy', 'potatoEarlyBlight', 'potatoLateBlight', 'potatoHealthy',
            'other', 'other', 'other', 'other', 'other', 'other', 'other', 'other', 'other', 'other',
        ],
        preprocessing: 'imagenet',
        temperature: 1,
    },
};

// Thresholds are screening gates. The shared vegetable model must pick the
// selected crop before a condition can pass, so its probabilities are never renormalized.
export const cropHealthModels = {
    rice: {
        asset: assets.rice, margin: 0.18,
        thresholds: { healthy: 0.9, riceBrownSpot: 0.75, riceBlast: 0.75, riceBlight: 0.75, riceHispa: 0.75 },
    },
    maize: {
        asset: assets.maize, margin: 0.3,
        thresholds: { maizeRust: 0.95, maizeBlight: 0.92, healthy: 0.96 },
    },
    tomato: {
        asset: assets.tomato, margin: 0.2,
        thresholds: { vegetableBacterialSpot: 0.82, vegetableEarlyBlight: 0.82, vegetableLateBlight: 0.82, tomatoSeptoria: 0.82, healthy: 0.9 },
    },
    potato: {
        asset: assets.vegetables, margin: 0.24,
        thresholds: { potatoEarlyBlight: 0.9, potatoLateBlight: 0.9, potatoHealthy: 0.96 },
    },
    pepper: {
        asset: assets.vegetables, margin: 0.24,
        thresholds: { pepperBacterialSpot: 0.9, pepperHealthy: 0.96 },
    },
};
