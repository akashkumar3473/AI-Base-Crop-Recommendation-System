import { WEATHER_API_KEY } from './config';

const unavailable = 'Could not load the temperature. Try again or enter it manually.';
const cityNotFound = 'City not found. Try adding the state or country after the city name.';

async function searchLocations(query, count, signal) {
    const params = new URLSearchParams({ name: query, count, language: 'en' });
    const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
    if (!response.ok) throw new Error(unavailable);
    const { results } = await response.json();
    return results || [];
}

async function findLocations(city, signal) {
    const searches = [searchLocations(city, 10, signal)];
    // GeoNames indexes the city in Saran as Chāpra, without the second h.
    if (/^chhapra(?:\s*,\s*(?:bihar|india|in))?$/i.test(city)) {
        searches.unshift(searchLocations('Chapra, Bihar', 1, signal));
    }
    const matches = (await Promise.all(searches)).flat();
    const locations = new Map();
    for (const place of matches) {
        if (!place.id || !place.name || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue;
        const name = place.id === 1274353 ? 'Chhapra (Chapra)' : place.name;
        locations.set(place.id, {
            id: String(place.id),
            label: [...new Set([name, place.admin2, place.admin1, place.country].filter(Boolean))].join(', '),
            latitude: place.latitude,
            longitude: place.longitude,
        });
    }
    if (!locations.size) throw new Error(cityNotFound);
    return [...locations.values()];
}

export async function getCurrentWeather(city, signal, selectedLocation) {
    if (WEATHER_API_KEY) {
        const params = new URLSearchParams({ q: city, appid: WEATHER_API_KEY, units: 'metric' });
        const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?${params}`, { signal });
        if (response.status === 404) throw new Error(cityNotFound);
        if (!response.ok) throw new Error(unavailable);

        const data = await response.json();
        if (!Number.isFinite(data.main?.temp)) throw new Error(unavailable);
        return { name: data.name || city, temperature: data.main.temp };
    }

    let place = selectedLocation;
    if (!place) {
        const locations = await findLocations(city, signal);
        if (locations.length > 1) return { locations };
        [place] = locations;
    }

    const params = new URLSearchParams({
        latitude: place.latitude,
        longitude: place.longitude,
        current: 'temperature_2m',
        temperature_unit: 'celsius',
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
    if (!response.ok) throw new Error(unavailable);

    const data = await response.json();
    if (!Number.isFinite(data.current?.temperature_2m)) throw new Error(unavailable);
    return {
        name: place.label,
        temperature: data.current.temperature_2m,
        source: 'Open-Meteo',
    };
}
