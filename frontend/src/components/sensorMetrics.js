import { FiActivity, FiDroplet, FiThermometer, FiZap } from 'react-icons/fi';

export const sensorMetrics = [
    { key: 'temperature', label: 'Temperature', unit: '°C', color: '#b45309', icon: FiThermometer },
    { key: 'moisture', label: 'Soil moisture', unit: '%', color: '#1d6f88', icon: FiDroplet },
    { key: 'nitrogen', label: 'Nitrogen (N)', unit: 'mg/kg', color: '#25624d', icon: FiActivity },
    { key: 'phosphorus', label: 'Phosphorus (P)', unit: 'mg/kg', color: '#7359a2', icon: FiActivity },
    { key: 'potassium', label: 'Potassium (K)', unit: 'mg/kg', color: '#ac4970', icon: FiActivity },
    { key: 'ph', label: 'pH', unit: '', color: '#60651e', icon: FiActivity },
    { key: 'ec', label: 'Electrical conductivity', unit: 'µS/cm', color: '#596575', icon: FiZap },
];

export const formatReading = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
