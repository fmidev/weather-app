import {
  AIR_QUALITY_CLASSES,
  AIR_QUALITY_MISSING,
  getAirQualityClass,
  getAirQualityParameterClass,
  getAirQualityParameterInfo,
  getAirQualityParameterLegend,
} from '../../src/utils/airQuality';

describe('getAirQualityClass', () => {
  it('returns the class for index values 1-5', () => {
    [1, 2, 3, 4, 5].forEach((value) => {
      expect(getAirQualityClass(value)).toBe(AIR_QUALITY_CLASSES[value - 1]);
    });
  });

  it('rounds averaged values to the nearest class', () => {
    expect(getAirQualityClass(1.4).index).toBe(1);
    expect(getAirQualityClass(2.6).index).toBe(3);
  });

  it('treats 0, missing and out of range values as missing data', () => {
    [0, null, undefined, NaN, 6, -1].forEach((value) => {
      expect(getAirQualityClass(value)).toBe(AIR_QUALITY_MISSING);
    });
  });

  it('defines a distinct colour and label for every class', () => {
    const all = [AIR_QUALITY_MISSING, ...AIR_QUALITY_CLASSES];
    expect(new Set(all.map((c) => c.color)).size).toBe(all.length);
    expect(all.map((c) => c.labelKey)).toEqual(
      [0, 1, 2, 3, 4, 5].map(
        (i) => `map:infoBottomSheet:airQualityIndex:classes:${i}`
      )
    );
  });
});

describe('getAirQualityParameterInfo', () => {
  it('labels particle parameters regardless of the aggregation suffix', () => {
    expect(getAirQualityParameterInfo('PM10_PT1H_avg')).toEqual(
      expect.objectContaining({
        label: 'PM10',
        nameKey: 'map:infoBottomSheet:airQualityIndex:parameters:PM10',
        unit: 'µg/m³',
      })
    );
    expect(getAirQualityParameterInfo('PM25_PT24H_avg')).toEqual(
      expect.objectContaining({
        label: 'PM2.5',
        nameKey: 'map:infoBottomSheet:airQualityIndex:parameters:PM25',
        unit: 'µg/m³',
      })
    );
  });

  it('falls back to the parameter name for unknown parameters', () => {
    expect(getAirQualityParameterInfo('NO2_PT1H_avg')).toEqual({
      label: 'NO2_PT1H_avg',
    });
  });
});

describe('getAirQualityParameterClass', () => {
  const classOf = (parameter: string, value: number | null) =>
    getAirQualityParameterClass(parameter, value)?.index;

  it('classifies PM10 with limits 20, 50, 100 and 200 µg/m³', () => {
    expect(
      [0, 20, 21, 50, 51, 100, 101, 200, 201].map((value) =>
        classOf('PM10_PT1H_avg', value)
      )
    ).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
  });

  it('classifies PM2.5 with limits 10, 25, 50 and 75 µg/m³', () => {
    expect(
      [0, 10, 11, 25, 26, 50, 51, 75, 76].map((value) =>
        classOf('PM25_PT1H_avg', value)
      )
    ).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
  });

  it('uses the index colours', () => {
    expect(getAirQualityParameterClass('PM10_PT1H_avg', 120)).toBe(
      AIR_QUALITY_CLASSES[3]
    );
  });

  it('treats missing values as missing data', () => {
    expect(getAirQualityParameterClass('PM10_PT1H_avg', null)).toBe(
      AIR_QUALITY_MISSING
    );
  });

  it('does not classify parameters without limits', () => {
    expect(getAirQualityParameterClass('NO2_PT1H_avg', 30)).toBeUndefined();
  });
});

describe('getAirQualityParameterLegend', () => {
  it('lists PM10 ranges from the worst class to missing data', () => {
    expect(getAirQualityParameterLegend('PM10_PT1H_avg')).toEqual([
      { index: 5, color: '#9212FF', min: 200, max: undefined },
      { index: 4, color: '#D0011C', min: 100, max: 200 },
      { index: 3, color: '#FFA600', min: 50, max: 100 },
      { index: 2, color: '#F8E71C', min: 20, max: 50 },
      { index: 1, color: '#7CD420', min: 0, max: 20 },
      { index: 0, color: '#CCCCCC' },
    ]);
  });

  it('uses the PM2.5 limits', () => {
    expect(
      getAirQualityParameterLegend('PM25_PT1H_avg')?.map(({ min, max }) => [
        min,
        max,
      ])
    ).toEqual([
      [75, undefined],
      [50, 75],
      [25, 50],
      [10, 25],
      [0, 10],
      [undefined, undefined],
    ]);
  });

  it('has no legend for parameters without limits', () => {
    expect(getAirQualityParameterLegend('NO2_PT1H_avg')).toBeUndefined();
  });
});
