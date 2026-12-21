import {
  alignPressureDomain,
  alignTemperatureDomain,
  alignWindDomain,
  getChartYTicks,
  getWeatherYTicks,
} from '@components/weather/charts/ticks';
import { secondaryYDomainForWeatherChart } from '@utils/chart';

test.each([
  { y: [0, 10], temperatures: [0, 2, 4, 6, 8, 10] },
  { y: [0, 5], temperatures: [0, 1, 2, 3, 4, 5] },
])('uses denser whole weather ticks for $y', ({ y, temperatures }) => {
  const domain = { y: y as [number, number] };
  const secondaryDomain = secondaryYDomainForWeatherChart([0], domain);

  expect(getChartYTicks(domain, 'weather')).toEqual(temperatures);
  expect(secondaryDomain.y).toEqual([0, 5]);
  expect(getWeatherYTicks(domain, secondaryDomain, 6)).toEqual(temperatures);
});

test('adds whole ticks around freezing by aligning the narrow weather domain', () => {
  const domain = alignTemperatureDomain({ y: [-5, 5] }, 'weather');
  const secondaryDomain = secondaryYDomainForWeatherChart([0.1], domain);

  expect(domain.y).toEqual([-6, 6]);
  expect(alignTemperatureDomain(domain, 'weather')).toEqual(domain);
  expect(secondaryDomain.y).toEqual([0, 6]);
  expect(getWeatherYTicks(domain, secondaryDomain, 6)).toEqual([-6, -4, -2, 0, 2, 4, 6]);
  expect(getWeatherYTicks(domain, secondaryDomain, 4)).toEqual([-6, 0, 6]);
  expect(getWeatherYTicks(domain, secondaryDomain, 1)).toEqual([-6, 0, 6]);
});

test('adds one-mm weather ticks when they fit between the shared grid lines', () => {
  expect(getWeatherYTicks({ y: [-30, 10] }, { y: [0, 8] }, 9))
    .toEqual([-30, -25, -20, -15, -10, -5, 0, 5, 10]);
  expect(getWeatherYTicks({ y: [-30, 10] }, { y: [0, 8] }, 4))
    .toEqual([-30, -20, -10, 0, 10]);
});

test('keeps whole precipitation steps for larger amounts and limited label space', () => {
  expect(getWeatherYTicks({ y: [-5, 10] }, { y: [0, 27] }, 9))
    .toEqual([-5, 0, 5, 10]);
  expect(getWeatherYTicks({ y: [-5, 10] }, { y: [0, 27] }, 6))
    .toEqual([-5, 0, 5, 10]);
});

test('avoids fractional temperatures when denser precipitation labels would require them', () => {
  expect(getWeatherYTicks({ y: [-5, 10] }, { y: [0, 6] }, 9))
    .toEqual([-5, 0, 5, 10]);
});

test('includes the freezing point in evenly spaced temperature ticks', () => {
  const domain = alignTemperatureDomain({ y: [-5, 15] }, 'temperature');

  expect(domain.y).toEqual([-5, 15]);
  expect(getChartYTicks(domain, 'temperature')).toEqual([-5, 0, 5, 10, 15]);
});

test('expands a wider temperature domain to whole tick intervals', () => {
  const domain = alignTemperatureDomain({ y: [-5, 30] }, 'weather');

  expect(domain.y).toEqual([-10, 30]);
  expect(getChartYTicks(domain, 'weather')).toEqual([-10, 0, 10, 20, 30]);
});

test.each(['weather', 'temperature'] as const)(
  'stabilizes the %s domain when alignment increases the tick step', (chartType) => {
    const domain = alignTemperatureDomain({ y: [-24, 34] }, chartType);

    expect(domain.y).toEqual([-40, 40]);
    expect(alignTemperatureDomain(domain, chartType)).toEqual(domain);
    expect(getChartYTicks(domain, chartType)).toEqual([-40, -20, 0, 20, 40]);
  }
);

test.each([1, 3, 4, 6, 9])(
  'keeps whole rain labels starting at zero after alignment with %i intervals',
  (maximumIntervals) => {
    // chartYDomain pads observations spanning -24 to 34 to this range.
    const domain = alignTemperatureDomain({ y: [-25, 35] }, 'weather');
    const secondaryDomain = secondaryYDomainForWeatherChart([0.1], domain);
    const ticks = getWeatherYTicks(domain, secondaryDomain, maximumIntervals);
    const [minimum, maximum] = domain.y!;
    const [rainMinimum, rainMaximum] = secondaryDomain.y!;
    const rainLabels = ticks.map((tick) =>
      rainMinimum + (tick - minimum) / (maximum - minimum) * (rainMaximum - rainMinimum)
    );

    expect(secondaryDomain.y).toEqual([0, 8]);
    expect(ticks[0]).toBe(minimum);
    expect(ticks[ticks.length - 1]).toBe(maximum);
    expect(ticks).toContain(0);
    expect(ticks.every(Number.isInteger)).toBe(true);
    expect(rainLabels[0]).toBe(0);
    expect(rainLabels[rainLabels.length - 1]).toBe(rainMaximum);
    expect(rainLabels.every(Number.isInteger)).toBe(true);
  }
);

test.each([[NaN, 10], [0, Infinity], [10, 5]])(
  'preserves an invalid domain [%s, %s] without attempting alignment', (minimum, maximum) => {
    const domain = { y: [minimum, maximum] as [number, number] };

    expect(alignTemperatureDomain(domain, 'weather')).toBe(domain);
    expect(alignTemperatureDomain(domain, 'temperature')).toBe(domain);
  }
);

test('weather charts keep room above zero for rain even when all temperatures are negative', () => {
  const domain = alignTemperatureDomain({ y: [-20, -5] }, 'weather');

  expect(domain.y).toEqual([-20, 5]);
  expect(getChartYTicks(domain, 'weather')).toContain(0);
  expect(alignTemperatureDomain({ y: [5, 20] }, 'weather').y).toEqual([0, 20]);
});

test('retains the existing tick spacing for other chart types', () => {
  expect(getChartYTicks({ y: [0, 100] }, 'humidity')).toEqual([0, 20, 40, 60, 80, 100]);
  expect(getChartYTicks({ y: [0, 1] }, 'visCloud')).toEqual([0, 0.25, 0.5, 0.75, 1]);
});

test('uses five-unit wind ticks and widens the scale for stronger winds', () => {
  const ordinary = alignWindDomain({ y: [0, 16] }, 'wind', 14);
  expect(ordinary.y).toEqual([0, 15]);
  expect(getChartYTicks(ordinary, 'wind')).toEqual([0, 5, 10, 15]);

  const atLimit = alignWindDomain({ y: [0, 16] }, 'wind', 15);
  expect(atLimit.y).toEqual([0, 20]);
  expect(getChartYTicks(atLimit, 'wind')).toEqual([0, 5, 10, 15, 20]);

  const strong = alignWindDomain({ y: [0, 35] }, 'wind', 34);
  expect(strong.y).toEqual([0, 40]);
  expect(getChartYTicks(strong, 'wind')).toEqual([0, 10, 20, 30, 40]);
});

test('uses ten-hPa pressure ticks including for a narrow range', () => {
  const ordinary = alignPressureDomain({ y: [995, 1025] }, 'pressure', 'hPa');
  expect(ordinary.y).toEqual([990, 1030]);
  expect(getChartYTicks(ordinary, 'pressure', 'hPa')).toEqual([990, 1000, 1010, 1020, 1030]);

  const narrow = alignPressureDomain({ y: [1005, 1015] }, 'pressure', 'hPa');
  expect(narrow.y).toEqual([1000, 1020]);
  expect(getChartYTicks(narrow, 'pressure', 'hPa')).toEqual([1000, 1010, 1020]);
});

test('uses five-hPa pressure ticks for observations with a narrow range', () => {
  const narrow = alignPressureDomain({ y: [1005, 1015] }, 'pressure', 'hPa', true);
  expect(narrow.y).toEqual([1005, 1015]);
  expect(getChartYTicks(narrow, 'pressure', 'hPa', true)).toEqual([1005, 1010, 1015]);

  const broad = alignPressureDomain({ y: [990, 1030] }, 'pressure', 'hPa', true);
  expect(getChartYTicks(broad, 'pressure', 'hPa', true)).toEqual([990, 1000, 1010, 1020, 1030]);
});

test('uses a wider pressure step for a broad range and preserves other units', () => {
  const broad = alignPressureDomain({ y: [980, 1060] }, 'pressure', 'mbar');
  expect(getChartYTicks(broad, 'pressure', 'mbar')).toEqual([980, 1000, 1020, 1040, 1060]);
  expect(alignPressureDomain({ y: [29.5, 30.5] }, 'pressure', 'inHg').y).toEqual([29.5, 30.5]);
  expect(getChartYTicks({ y: [29.5, 30.5] }, 'pressure', 'inHg')).toHaveLength(6);
});
