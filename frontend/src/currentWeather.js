import { WEATHER_API_KEY } from './config';
import { cityNotFound, findWeatherLocations } from './weatherLocations';

const unavailable = 'Could not load the temperature. Try again or enter it manually.';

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
        const locations = await findWeatherLocations(city, signal);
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
