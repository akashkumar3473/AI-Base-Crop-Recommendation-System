const modelFields = { nitrogen: 'N', phosphorus: 'P', potassium: 'K', ph: 'pH' };
const concentrationFactors = { 'mg/kg': 1, ppm: 1, 'g/kg': 1000, '%': 10000 };
const oxideFactors = {
    phosphorus: { elemental: 1, P2O5: 2.2913 },
    potassium: { elemental: 1, K2O: 1.2046 },
};

const decimal = /^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function readNumber(value) {
    const text = String(value ?? '').trim();
    const number = decimal.test(text) ? Number(text) : NaN;
    return Number.isFinite(number) ? number : null;
}

function kgPerHectareFactor(soil, errors) {
    if (String(soil.factor ?? '').trim()) {
        const factor = readNumber(soil.factor);
        if (factor > 0) return factor;
        errors.factor = 'Enter a positive conversion factor from the report or laboratory.';
        return null;
    }

    const depth = readNumber(soil.depthCm);
    const density = readNumber(soil.bulkDensity);
    if (!(depth > 0)) errors.depthCm = 'Enter the sampling depth used for this report.';
    if (!(density > 0)) errors.bulkDensity = 'Enter the bulk density used for this report.';
    if (!(depth > 0 && density > 0)) return null;
    // Soil mass per hectare yields 0.1 × depth (cm) × density (g/cm³) kg/ha per mg/kg.
    const factor = depth * density * 0.1;
    if (Number.isFinite(factor) && factor > 0) return factor;
    errors.depthCm = 'Check the reported sampling depth and bulk density.';
    return null;
}

export function soilCardFormFields(review, soil = {}) {
    const values = {};
    const errors = {};
    const warnings = {};
    const fields = Object.entries(modelFields).filter(([name]) => String(review[name]?.value ?? '').trim());
    const hasAreaUnits = fields.some(([name]) => name !== 'ph' && review[name].unit === 'kg/ha');
    const areaFactor = hasAreaUnits ? kgPerHectareFactor(soil, errors) : null;
    let converted = false;

    for (const [name, formField] of fields) {
        const { value, unit, basis } = review[name];
        const number = readNumber(value);
        if (number === null || (name === 'ph' && number > 14)) {
            errors[name] = name === 'ph' ? 'Enter a pH value between 0 and 14.' : 'Enter a nonnegative number.';
            continue;
        }
        if (name === 'ph') {
            values[formField] = String(number);
            continue;
        }

        if (unit !== 'kg/ha' && !Object.hasOwn(concentrationFactors, unit)) {
            errors[name] = 'Confirm the unit printed on the report.';
            continue;
        }
        const forms = oxideFactors[name];
        const oxideFactor = forms ? (Object.hasOwn(forms, basis) ? forms[basis] : null) : 1;
        if (oxideFactor === null) {
            errors[name] = 'Confirm the nutrient form printed on the report.';
            continue;
        }
        if (unit === 'kg/ha' && areaFactor === null) {
            errors[name] = 'Supply the report’s conversion factor or its depth and bulk density.';
            continue;
        }

        const mgPerKg = (unit === 'kg/ha' ? number / areaFactor : number * concentrationFactors[unit]) / oxideFactor;
        if (!Number.isFinite(mgPerKg) || mgPerKg > 3.4028234663852886e38) {
            errors[name] = 'Check the value and unit against the report.';
            continue;
        }
        values[formField] = String(Number(mgPerKg.toPrecision(8)));
        converted ||= unit !== 'mg/kg' || oxideFactor !== 1;
    }
    if (converted) warnings._form = 'Converted nutrients are shown as elemental mg/kg. Review the preview against your report before applying.';
    return { values, errors, warnings };
}
