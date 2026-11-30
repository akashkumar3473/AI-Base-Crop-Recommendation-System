const dateFormat = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const indiaDateFormat = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
});
const millisecondsPerDay = 86400000;

function mandiDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function formatMandiDate(value) {
    const date = mandiDate(value);
    return date ? dateFormat.format(date) : 'Date unavailable';
}

export function mandiEstimateError(record, lookbackDays, now = new Date()) {
    if (record.unit !== '₹/quintal' || !Number.isFinite(record.modal_price) || record.modal_price <= 0) {
        return 'A positive modal price in ₹/quintal is required.';
    }

    const date = mandiDate(record.date);
    if (!date) return 'The trade date could not be verified.';

    const dateParts = indiaDateFormat.formatToParts(now);
    const year = dateParts.find(({ type }) => type === 'year').value;
    const month = dateParts.find(({ type }) => type === 'month').value;
    const day = dateParts.find(({ type }) => type === 'day').value;
    const today = mandiDate(`${year}-${month}-${day}`);
    const age = (today - date) / millisecondsPerDay;
    const window = Number.isInteger(lookbackDays) && lookbackDays > 0 ? lookbackDays : 7;
    return age >= 0 && age < window ? '' : 'This trade date falls outside the current reporting period.';
}
