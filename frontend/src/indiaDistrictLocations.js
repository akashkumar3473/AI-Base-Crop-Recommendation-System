import { findWeatherLocations } from './weatherLocations';

function districtName(name) {
    return name.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
        .replace(/^district\s+|\s+district$/g, '');
}

export async function findIndiaDistrictLocations(query, signal) {
    const [name, ...qualifiers] = query.split(',');
    const lookupName = name.trim().replace(/^district\s+|\s+district$/gi, '');
    const locations = await findWeatherLocations([lookupName, ...qualifiers].join(','), signal, 'IN');
    const districts = locations.filter((location) => location.district && location.state);
    if (!districts.length) throw new Error('Enter an Indian district or a town in that district.');

    const requestedDistrict = districtName(name);
    const matchesDistrict = (location) => districtName(location.district) === requestedDistrict;
    return [...districts.filter(matchesDistrict), ...districts.filter((location) => !matchesDistrict(location))];
}
