import { LuAtom, LuDroplet, LuFlaskConical, LuLeaf, LuTestTube, LuThermometer, LuZap } from 'react-icons/lu';

export const sensorMetrics = [
    { key: 'temperature', label: 'Temperature', unit: '°C', color: 'var(--temp)', icon: LuThermometer },
    { key: 'moisture', label: 'Soil moisture', unit: '%', color: 'var(--sky)', icon: LuDroplet },
    { key: 'ph', label: 'pH', unit: '', color: 'var(--acidity)', icon: LuTestTube },
    { key: 'ec', label: 'Electrical conductivity', unit: 'µS/cm', color: 'var(--muted)', icon: LuZap },
    { key: 'nitrogen', label: 'Nitrogen (N)', unit: 'mg/kg', color: 'var(--green)', icon: LuLeaf },
    { key: 'phosphorus', label: 'Phosphorus (P)', unit: 'mg/kg', color: 'var(--phosphorus)', icon: LuAtom },
    { key: 'potassium', label: 'Potassium (K)', unit: 'mg/kg', color: 'var(--potassium)', icon: LuFlaskConical },
];

export const formatReading = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export const freshnessWindow = 30 * 60000;
export function needsReview(reading) {
    const age = Date.now() - Date.parse(reading?.timestamp);
    return !Number.isFinite(age) || age < -60000 || age >= freshnessWindow;
}
