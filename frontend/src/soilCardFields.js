const fieldLabels = {
    nitrogen: String.raw`(?:(?:available|उपलब्ध)\s+)?(?:nitrogen|नाइट्रोजन|नत्रजन|नत्र)(?:\s*\(\s*N\s*\))?|N`,
    phosphorus: String.raw`(?:(?:available|उपलब्ध|elemental)\s+)?(?:phosphor(?:us|ous)|phosphate|फॉस्फोरस|फास्फोरस|स्फुरद)(?:\s*\(\s*(?:P2O5|P)\s*\))?|P\s*2\s*O\s*5|P`,
    potassium: String.raw`(?:(?:available|उपलब्ध|elemental)\s+)?(?:potassium|potash|पोटैशियम|पोटाश|पोटेशियम)(?:\s*\(\s*(?:K2O|K)\s*\))?|K\s*2\s*O|K`,
    ph: String.raw`(?:soil\s+)?p\s*h(?:\s*\(\s*soil\s+reaction\s*\))?|soil\s+reaction|पी\s*एच|मृदा\s+अभिक्रिया`,
};
const fieldNames = Object.keys(fieldLabels);
const namedLabels = Object.entries(fieldLabels).map(([field, label]) => `(?<${field}>${label})`).join('|');
const labels = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}])(?:${namedLabels})(?![\p{L}\p{M}\p{N}])`, 'giu');
const resultsHeading = /(?:soil\s+(?:test(?:ing)?|analysis)\s+results?|(?:parameter|detail)[\s|]+(?:test\s+value|result)[\s|]+(?:unit|range)|(?:मृदा|मिट्टी)\s+(?:परीक्षण|जांच|जाँच)\s+(?:परिणाम|नतीजे))/iu;
const recommendationHeading = /(?:fertili[sz]er\s+(?:recommendations?|doses?|requirements?|application)|(?:nutrient|manure)\s+recommendations?|recommended\s+(?:fertili[sz]er|dose)|उर्वरक\s+(?:की\s+)?(?:सिफारिश|अनुशंसा|मात्रा))/iu;
const valueStart = /^(?:\d{1,3}(?:,\d{2})*,\d{3}(?:\.\d+)?|\d+(?:[.,]\d+)?|\.\d+)/u;
const units = [
    ['kg/ha', /^kg\s*(?:\/\s*(?:ha\b|hectares?\b)|per\s+hectares?\b|[·.*]?\s*ha\s*[-−]?\s*1\b)/iu],
    ['kg/ha', /^कि\.?\s*ग्रा\.?\s*\/\s*हे\.?/u],
    ['mg/kg', /^mg\s*(?:\/\s*kg\b|per\s+kg\b|[·.*]?\s*kg\s*[-−]?\s*1\b)/iu],
    ['g/kg', /^g\s*(?:\/\s*kg\b|per\s+kg\b|[·.*]?\s*kg\s*[-−]?\s*1\b)/iu],
    ['ppm', /^ppm\b/iu],
    ['%', /^%/u],
];
const oxideBasis = {
    phosphorus: /^[([]?\s*(?:as\s+)?P\s*2\s*O\s*5(?![\p{L}\p{N}])\s*[\])]?/iu,
    potassium: /^[([]?\s*(?:as\s+)?K\s*2\s*O(?![\p{L}\p{N}])\s*[\])]?/iu,
};
const standaloneRating = /^(?:[-–—|]+|(?:very\s+)?(?:low|medium|high|adequate|deficient|sufficient|normal|acidic|alkaline)|कम|मध्यम|अधिक)$/iu;

function normalizedText(text) {
    return text.normalize('NFKC').replace(/\r\n?/g, '\n').replace(/\t/g, '  ')
        .replace(/[\u0966-\u096F]/gu, (digit) => String(digit.charCodeAt(0) - 0x0966));
}

function stripSeparator(input) {
    return input.trim().replace(/^(?:(?:[:|=#*]\s*)|(?:[-–—]\s+))+/u, '');
}

function takeUnit(input) {
    const text = stripSeparator(input);
    const wrapped = /^[([]/u.test(text);
    const body = wrapped ? text.slice(1).trimStart() : text;
    for (const [unit, pattern] of units) {
        const match = body.match(pattern);
        if (!match) continue;
        const remainder = body.slice(match[0].length);
        if (wrapped && !/^\s*[\])]/u.test(remainder)) continue;
        return {
            unit,
            remaining: stripSeparator(wrapped ? remainder.replace(/^\s*[\])]/u, '') : remainder),
        };
    }
    return { unit: '', remaining: text };
}

function amountValue(raw, field) {
    const value = /^\d+[.,]\d{1,2}$/u.test(raw) ? raw.replace(',', '.') : raw.replaceAll(',', '');
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > (field === 'ph' ? 14 : 10000)) return '';
    return value.startsWith('.') ? `0${value}` : value;
}

function positionFits(line, index, previousEnd) {
    const before = line.slice(previousEnd, index);
    return !before.trim()
        || /^\s*\d{1,2}[.):]?\s+$/u.test(before)
        || /(?: {2,}|\|)\s*(?:\d{1,2}[.):]?\s+)?$/u.test(before)
        || /[,;]\s*$/u.test(before);
}

function basisFromLabel(field, label) {
    if (field === 'phosphorus' && /P\s*2\s*O\s*5/iu.test(label)) return 'P2O5';
    if (field === 'potassium' && /K\s*2\s*O/iu.test(label)) return 'K2O';
    if ((field === 'phosphorus' && /\(\s*P\s*\)|\belemental\b/iu.test(label))
        || (field === 'potassium' && /\(\s*K\s*\)|\belemental\b/iu.test(label))) return 'elemental';
    return '';
}

function rowLabels(line) {
    const matches = [...line.matchAll(labels)];
    return matches.filter((match, index) => {
        const field = match.groups.phosphorus ? 'phosphorus' : match.groups.potassium ? 'potassium' : '';
        const previous = matches[index - 1];
        if (!field || !previous?.groups[field]) return true;
        const basis = basisFromLabel(field, match[0]);
        return !((basis === 'P2O5' || basis === 'K2O')
            && /[([]\s*(?:as\s+)?$/iu.test(line.slice(previous.index, match.index))
            && /^\s*[\])]/u.test(line.slice(match.index + match[0].length)));
    });
}

function readCandidate(field, label, suffix, followingLine, hasResultsHeading) {
    let text = stripSeparator(suffix);
    let basis = basisFromLabel(field, label);
    const oxide = oxideBasis[field] && text.match(oxideBasis[field]);
    if (oxide) {
        basis = field === 'phosphorus' ? 'P2O5' : 'K2O';
        text = stripSeparator(text.slice(oxide[0].length));
    }
    if (field === 'ph') text = stripSeparator(text.replace(/^\(\s*\d+\s*:\s*\d+(?:\.\d+)?\s*\)/u, ''));

    const leading = takeUnit(text);
    const splitRow = !leading.remaining;
    const measurement = splitRow ? stripSeparator(followingLine) : leading.remaining;
    const amount = measurement.match(valueStart);
    if (!amount) return null;
    const remainder = measurement.slice(amount[0].length);
    if (/^(?:[\d.,]+|[eE][+-]?\d|\s*(?:[-–—/]|to|:)\s*\d)/u.test(remainder)) return null;

    let trailing = takeUnit(remainder);
    const trailingOxide = oxideBasis[field] && trailing.remaining.match(oxideBasis[field]);
    if (trailingOxide) {
        basis = field === 'phosphorus' ? 'P2O5' : 'K2O';
        const afterOxide = takeUnit(trailing.remaining.slice(trailingOxide[0].length));
        if (trailing.unit && afterOxide.unit && trailing.unit !== afterOxide.unit) return null;
        trailing = { unit: trailing.unit || afterOxide.unit, remaining: afterOxide.remaining };
    }
    if (splitRow && trailing.remaining && !standaloneRating.test(trailing.remaining)) return null;
    const unit = leading.unit || trailing.unit;
    if ((leading.unit && trailing.unit && leading.unit !== trailing.unit) || (field === 'ph' && unit)) return null;
    if (/^[NPK]$/iu.test(label.trim()) && !unit && !hasResultsHeading) return null;

    const value = amountValue(amount[0], field);
    return value ? { value, unit, ...(basis && { basis }) } : null;
}

function unambiguousValue(candidates) {
    if (!candidates.length || new Set(candidates.map(({ value }) => Number(value))).size !== 1) {
        return { value: '', unit: '' };
    }
    const explicitUnits = new Set(candidates.map(({ unit }) => unit).filter(Boolean));
    const explicitBases = new Set(candidates.map(({ basis }) => basis).filter(Boolean));
    if (explicitUnits.size > 1 || explicitBases.size > 1) return { value: '', unit: '' };

    const [basis] = explicitBases;
    return { value: candidates[0].value, unit: [...explicitUnits][0] || '', ...(basis && { basis }) };
}

export function parseSoilCard(text) {
    const normalized = typeof text === 'string' ? normalizedText(text) : '';
    const candidates = Object.fromEntries(fieldNames.map((field) => [field, []]));
    const pages = normalized.split('\f').map((page) => page.split('\n'));
    const hasResultsHeading = pages.some((lines) => lines.some((line) => resultsHeading.test(line)));

    for (const lines of pages) {
        let inResults = false;
        let inRecommendations = false;
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index];
            if (resultsHeading.test(line)) {
                inResults = true;
                inRecommendations = false;
            } else if (recommendationHeading.test(line)) {
                inResults = false;
                inRecommendations = true;
            }
            if (inRecommendations || (hasResultsHeading && !inResults)) continue;

            const matches = rowLabels(line);
            for (const [position, match] of matches.entries()) {
                const previousEnd = position === 0 ? 0 : matches[position - 1].index + matches[position - 1][0].length;
                if (!positionFits(line, match.index, previousEnd)) continue;
                const field = fieldNames.find((name) => match.groups[name]);
                const after = line.slice(match.index + match[0].length, matches[position + 1]?.index);
                const candidate = readCandidate(field, match[0], after, lines[index + 1] || '', inResults);
                if (candidate) candidates[field].push(candidate);
            }
        }
    }

    return Object.fromEntries(fieldNames.map((field) => [field, unambiguousValue(candidates[field])]));
}
