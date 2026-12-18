// Convert at the display/export boundary. Existing saves, replays, crew
// packets and the weather model keep their original units.
export const windKmh = mph => Math.round(mph * 1.609344);
export const speedKmh = metresPerSecond => Math.round(metresPerSecond * 3.6);
export const knotsKmh = knots => Math.round(knots * 1.852);
export const celsius = fahrenheit => Math.round((fahrenheit - 32) * 5 / 9);
export const millimetres = inches => Math.round(inches * 25.4);
export const kilometres = metres => (metres / 1000).toFixed(1);
