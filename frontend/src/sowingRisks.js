const heavyRainMm = 64.5;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dateLabel = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const pulsesAndMaize = new Set(['maize', 'corn', 'blackgram', 'horsegram', 'moong', 'soyabean', 'soybean', 'chickpea']);
const plantingCrops = new Set([
    'arecanut', 'banana', 'blackpepper', 'cardamom', 'cashewnuts', 'jackfruit',
    'mango', 'orange', 'papaya', 'pineapple',
]);

function sowingWindow(date) {
    if (!datePattern.test(date)) return [];
    const start = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== date) return [];
    return [0, 1, 2].map((offset) => {
        const day = new Date(start);
        day.setUTCDate(start.getUTCDate() + offset);
        return day.toISOString().slice(0, 10);
    });
}

function cropFieldCheck(crop) {
    if (crop === 'rice' || crop === 'paddy') return 'Check field water for your direct-seeding or transplanting method.';
    if (plantingCrops.has(crop)) return 'Check soil moisture around the planting site and make sure it drains.';
    return 'Check moisture at seed depth and whether the seedbed can be worked.';
}

function heavyRainAdvice(crop) {
    if (crop === 'rice' || crop === 'paddy') return 'Check field water for your direct-seeding or transplanting method.';
    if (pulsesAndMaize.has(crop)) return 'Check drainage and the chance of seed being washed out before sowing.';
    return 'Check drainage and field access before planting.';
}

function dryAdvice(irrigation) {
    if (irrigation === 'available') return 'Confirm irrigation is ready if the field is dry.';
    if (irrigation === 'unavailable') return 'If the field is dry, check local advice on waiting for dependable rain.';
    return 'Confirm that water will be available before committing to the date.';
}

function displayDate(date) {
    return dateLabel.format(new Date(`${date}T12:00:00Z`));
}

export function evaluateSowingPlan(forecast, date, irrigation, crops) {
    const forecastsByDate = new Map(forecast.days.map((day) => [day.date, day]));
    const days = sowingWindow(date).map((day) => forecastsByDate.get(day) || {
        date: day, rainMm: null, minC: null, maxC: null, thunderstorm: null,
    });
    const validReadings = days.filter((day) => Number.isFinite(day.rainMm)
        || Number.isFinite(day.minC) || typeof day.thunderstorm === 'boolean');
    const complete = days.length === 3 && days.every((day) => Number.isFinite(day.rainMm)
        && Number.isFinite(day.minC) && typeof day.thunderstorm === 'boolean');
    const coverage = complete ? 'complete' : (validReadings.length ? 'partial' : 'unavailable');
    const availableThrough = forecast.days.reduce((latest, day) => (
        datePattern.test(day.date) && (!latest || day.date > latest) ? day.date : latest
    ), null);

    const heavyRain = validReadings.find((day) => Number.isFinite(day.rainMm) && day.rainMm >= heavyRainMm);
    const storm = validReadings.find((day) => day.thunderstorm === true);
    const freezing = validReadings.find((day) => Number.isFinite(day.minC) && day.minC <= 0);
    const noRain = days.length === 3 && days.every((day) => day.rainMm === 0);

    const cropRisks = crops.map((crop) => {
        const key = crop.trim().toLowerCase();
        const flags = [];
        if (heavyRain) {
            flags.push({
                id: 'heavy-rain', level: 'warning', title: 'Heavy rain forecast',
                detail: `${heavyRain.rainMm} mm on ${displayDate(heavyRain.date)}. ${heavyRainAdvice(key)}`,
            });
        }
        if (storm) {
            flags.push({
                id: 'storm', level: 'warning', title: 'Thunderstorm forecast',
                detail: `${displayDate(storm.date)}. Check IMD warnings and postpone outdoor work during a storm.`,
            });
        }
        if (freezing) {
            flags.push({
                id: 'freezing', level: 'caution', title: 'Freezing air forecast',
                detail: `${freezing.minC}°C on ${displayDate(freezing.date)}. Check local frost advice for your crop and variety.`,
            });
        }
        if (noRain) {
            flags.push({
                id: 'dry', level: irrigation === 'available' ? 'info' : 'caution', title: 'No rain forecast in the window',
                detail: `${cropFieldCheck(key)} ${dryAdvice(irrigation)}`,
            });
        }
        if (!flags.length) {
            flags.push({
                id: 'field-check',
                level: coverage === 'complete' ? 'info' : 'caution',
                title: coverage === 'complete' ? 'Routine field check' : 'Forecast check pending',
                detail: coverage === 'complete' ? cropFieldCheck(key) : 'Check again closer to the planned date for a complete forecast.',
            });
        }
        return { crop, flags };
    });

    return { coverage, days, cropRisks, availableThrough };
}
