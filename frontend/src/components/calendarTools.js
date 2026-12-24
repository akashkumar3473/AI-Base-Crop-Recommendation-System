// Civil date arithmetic stays independent of the browser's time zone and DST.
export const dayNumber = day => Date.parse(day + 'T00:00:00Z') / 86400000;
export const shift = (day, n) => new Date((dayNumber(day) + n) * 86400000).toISOString().slice(0, 10);
export const indiaDay = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Kolkata'}).format(new Date());

const formats = new Map();
export function formatDate(day, hi, monthOnly = false) {
    const key = String(hi) + monthOnly;
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', {
        timeZone: 'UTC', year: 'numeric', month: monthOnly ? 'long' : 'short', day: monthOnly ? undefined : 'numeric',
    }));
    return formats.get(key).format(new Date(day + 'T00:00:00Z'));
}

export function monthGrid(day) {
    const start = day.slice(0, 7) + '-01';
    const first = new Date(start + 'T00:00:00Z');
    const end = new Date(first);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const next = end.toISOString().slice(0, 10);
    return {
        start, next, previous: shift(start, -1), blanks: first.getUTCDay(),
        dates: Array.from({length: dayNumber(next) - dayNumber(start)}, (_, i) => shift(start, i)),
    };
}

export const stages = {
    reproductive: ['Reproductive phase', 'प्रजनन चरण'], ripening: ['Ripening', 'पकने का चरण'],
    initial: ['Initial growth', 'प्रारंभिक वृद्धि'], development: ['Crop development', 'फसल विकास'],
    mid: ['Mid-season', 'मध्य चरण'], late: ['Late season', 'अंतिम चरण'],
    sown: ['Sown', 'बुवाई हुई'], emerged: ['Emerged', 'अंकुर निकले'], vegetative: ['Vegetative growth', 'पत्तियों की वृद्धि'],
    flowering: ['Flowering', 'फूल आना'], fruiting: ['Grain or fruit formation', 'दाना या फल बनना'],
    maturing: ['Maturing', 'पकना'], ready: ['Ready to harvest', 'कटाई के लिए तैयार'], other: ['Other', 'अन्य'],
};
export const observationStages = ['sown','emerged','vegetative','flowering','fruiting','maturing','ready','other'];

export const taskNames = {
    reproductive: ['Check rice for signs of panicle development', 'धान में बाली के विकास की जाँच करें'],
    ripening: ['Inspect rice grain filling and ripening', 'धान में दाने भरने और पकने की जाँच करें'],
    prepare: ['Review field preparation and seed availability', 'खेत की तैयारी और बीज की उपलब्धता जाँचें'],
    soil: ['Review soil test and fertilizer plan with local advice', 'स्थानीय सलाह से मिट्टी की रिपोर्ट और खाद योजना जाँचें'],
    sow: ['Check field conditions and confirm sowing', 'खेत की स्थिति और बुवाई की पुष्टि करें'],
    water: ['Check soil moisture and irrigation needs', 'मिट्टी की नमी और सिंचाई की ज़रूरत जाँचें'],
    rain: ['Check rainfall and soil moisture', 'बारिश और मिट्टी की नमी जाँचें'],
    scout: ['Inspect leaves for pests and damage', 'पत्तियों पर कीट और नुकसान देखें'],
    development: ['Check crop establishment and gaps', 'पौधों की वृद्धि और खाली स्थान देखें'],
    mid: ['Record mid-season growth and review nutrition', 'मध्य चरण की वृद्धि दर्ज करें और पोषण जाँचें'],
    late: ['Inspect for signs of maturity', 'फसल पकने के संकेत देखें'],
    prepareHarvest: ['Review harvest labour, tools and storage', 'कटाई के लिए श्रम, औज़ार और भंडारण जाँचें'],
    harvest: ['Confirm maturity before harvesting', 'कटाई से पहले फसल का पकना जाँचें'],
    baseline: ['Record the current growth stage', 'वर्तमान वृद्धि चरण दर्ज करें'],
};

export function progress(cycle, today, hi) {
    const elapsed = dayNumber(cycle.finished || today) - dayNumber(cycle.sown);
    const stage = cycle.stages.filter(s => s.day <= today).at(-1);
    const label = cycle.finished ? (hi ? 'समाप्त' : 'Ended')
        : elapsed < 0 ? (hi ? 'योजनाबद्ध' : 'Planned')
        : elapsed >= cycle.days ? (hi ? 'परिपक्वता जाँचें' : 'Check maturity')
        : stage ? stages[stage.name][Number(hi)] : (hi ? 'वृद्धि जारी' : 'In progress');
    return {elapsed, label, percent: Math.min(100, Math.max(0, Math.round(elapsed * 100 / cycle.days)))};
}
