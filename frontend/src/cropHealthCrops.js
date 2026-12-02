export const cropHealthCrops = [
    { value: 'rice', label: 'Rice (paddy)', screening: true, coverage: 'Leaf blast, bacterial leaf blight, brown spot and rice hispa damage' },
    { value: 'maize', label: 'Maize (corn)', screening: true, coverage: 'Common rust and northern leaf blight' },
    { value: 'tomato', label: 'Tomato', screening: true, coverage: 'Early blight, late blight, bacterial spot and Septoria leaf spot' },
    { value: 'potato', label: 'Potato', screening: true, coverage: 'Early blight and late blight' },
    { value: 'pepper', label: 'Bell pepper (capsicum)', screening: true, coverage: 'Bacterial spot' },
    { value: 'wheat', label: 'Wheat', screening: false },
    { value: 'mustard', label: 'Mustard', screening: false },
    { value: 'other', label: 'Other or unknown crop', screening: false },
];

export function cropHealthValue(name) {
    const crop = name.trim().toLowerCase();
    if (crop === 'paddy') return 'rice';
    if (crop === 'corn') return 'maize';
    if (['capsicum', 'bell pepper', 'sweet pepper'].includes(crop)) return 'pepper';
    return crop;
}
