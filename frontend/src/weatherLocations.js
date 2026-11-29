export const cityNotFound = 'City not found. Try adding the state or country after the city name.';

async function searchLocations(query, count, signal, countryCode) {
    const params = new URLSearchParams({ name: query, count, language: 'en' });
    if (countryCode) params.set('countryCode', countryCode);
    const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
    if (!response.ok) throw new Error('Could not look up that city. Try again.');
    const { results } = await response.json();
    return results || [];
}

export async function findWeatherLocations(city, signal, countryCode) {
    const searches = [searchLocations(city, 10, signal, countryCode)];
    // GeoNames indexes the city in Saran as Chāpra, without the second h.
    if (/^chhapra(?:\s*,\s*(?:bihar|india|in))?$/i.test(city)) {
        searches.unshift(searchLocations('Chapra, Bihar', 1, signal, countryCode));
    }
    const matches = (await Promise.all(searches)).flat();
    const locations = new Map();
    for (const place of matches) {
        if (!place.id || !place.name || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue;
        const name = place.id === 1274353 ? 'Chhapra (Chapra)' : place.name;
        locations.set(place.id, {
            id: String(place.id),
            label: [...new Set([name, place.admin2, place.admin1, place.country].filter(Boolean))].join(', '),
            district: place.feature_code === 'ADM2' ? place.name : place.admin2,
            state: place.admin1,
            countryCode: place.country_code,
            latitude: place.latitude,
            longitude: place.longitude,
        });
    }
    if (!locations.size) throw new Error(cityNotFound);
    return [...locations.values()];
}
