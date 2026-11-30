const decimalNumber = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:e[+-]?\d+)?$/i;

const inputRules = {
    yieldPerAcre: { message: 'Enter a yield of 0 quintals per acre or more.' },
    pricePerQuintal: { message: 'Enter a price of ₹0 per quintal or more.' },
    areaAcres: { positive: true, message: 'Enter an area greater than 0 acres.' },
    cultivationCostPerAcre: { message: 'Enter a cost of ₹0 per acre or more.' },
    irrigationCostPerAcre: { message: 'Enter a cost of ₹0 per acre or more.' },
    marketingCostPerAcre: { message: 'Enter a cost of ₹0 per acre or more.' },
    priceDropPercent: { maximum: 100, message: 'Enter a price drop from 0% to 100%.' },
    yieldDropPercent: { maximum: 100, message: 'Enter a yield drop from 0% to 100%.' },
};

function readNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    const text = value.trim();
    const match = decimalNumber.exec(text);
    if (!match) return null;

    const number = Number(text);
    // Reject a nonzero input that is too small to represent.
    if (number === 0 && /[1-9]/.test(match[1])) return null;
    return Number.isFinite(number) ? number : null;
}

function estimate(yieldPerAcre, pricePerQuintal, areaAcres, costsPerAcre) {
    const productionQuintals = yieldPerAcre * areaAcres;
    const grossRevenuePerAcre = yieldPerAcre * pricePerQuintal;
    const netProfitPerAcre = grossRevenuePerAcre - costsPerAcre;
    const grossRevenue = grossRevenuePerAcre * areaAcres;
    const totalCosts = costsPerAcre * areaAcres;
    return {
        yieldPerAcre,
        pricePerQuintal,
        productionQuintals,
        grossRevenue,
        grossRevenuePerAcre,
        totalCosts,
        totalCostsPerAcre: costsPerAcre,
        netProfit: grossRevenue - totalCosts,
        netProfitPerAcre,
        roiPercent: costsPerAcre > 0 ? (netProfitPerAcre / costsPerAcre) * 100 : null,
        breakEvenPricePerQuintal: yieldPerAcre > 0 ? costsPerAcre / yieldPerAcre : null,
        breakEvenYieldPerAcre: pricePerQuintal > 0 ? costsPerAcre / pricePerQuintal : null,
    };
}

export function calculateCropProfitability(inputs) {
    const values = {};
    const errors = {};

    for (const [field, { positive, maximum, message }] of Object.entries(inputRules)) {
        const number = readNumber(inputs?.[field]);
        if (number === null || number < 0 || (positive && number === 0)
            || (maximum !== undefined && number > maximum)) {
            errors[field] = message;
        } else {
            values[field] = number === 0 ? 0 : number;
        }
    }
    if (Object.keys(errors).length) return { errors, result: null };

    const {
        yieldPerAcre, pricePerQuintal, areaAcres, cultivationCostPerAcre,
        irrigationCostPerAcre, marketingCostPerAcre, priceDropPercent, yieldDropPercent,
    } = values;
    const costsPerAcre = cultivationCostPerAcre + irrigationCostPerAcre + marketingCostPerAcre;
    const baseline = estimate(yieldPerAcre, pricePerQuintal, areaAcres, costsPerAcre);
    const downside = estimate(
        yieldPerAcre * (1 - yieldDropPercent / 100),
        pricePerQuintal * (1 - priceDropPercent / 100),
        areaAcres,
        costsPerAcre,
    );
    const calculations = [...Object.values(baseline), ...Object.values(downside)];
    if (calculations.some((value) => value !== null && !Number.isFinite(value))) {
        errors._form = 'These values produce an estimate outside the calculator’s range.';
        return { errors, result: null };
    }

    return {
        errors,
        result: {
            baseline,
            downside,
            netProfitChange: downside.grossRevenue - baseline.grossRevenue,
        },
    };
}
