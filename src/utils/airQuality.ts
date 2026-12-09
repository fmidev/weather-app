/** A class of the air quality index and the colour used to draw it on the map. */
export type AirQualityClass = {
  /** Index value: 1 (good) to 5 (very poor), 0 for missing data. */
  index: number;
  /** Fill colour of the map marker and the legend dot. */
  color: string;
  /** Translation key of the class name in the map namespace. */
  labelKey: string;
};

const LABEL_PREFIX = 'map:infoBottomSheet:airQualityIndex:classes:';

/** Missing data is index 0, or no value at all. */
export const AIR_QUALITY_MISSING: AirQualityClass = {
  index: 0,
  color: '#CCCCCC',
  labelKey: `${LABEL_PREFIX}0`,
};

/** Air quality index classes from good to very poor. */
export const AIR_QUALITY_CLASSES: AirQualityClass[] = [
  { index: 1, color: '#7CD420', labelKey: `${LABEL_PREFIX}1` },
  { index: 2, color: '#F8E71C', labelKey: `${LABEL_PREFIX}2` },
  { index: 3, color: '#FFA600', labelKey: `${LABEL_PREFIX}3` },
  { index: 4, color: '#D0011C', labelKey: `${LABEL_PREFIX}4` },
  { index: 5, color: '#9212FF', labelKey: `${LABEL_PREFIX}5` },
];

/**
 * Returns the class of an air quality index value.
 * Values are rounded to the nearest class; anything outside 1-5 is missing data.
 */
export const getAirQualityClass = (
  value: number | null | undefined
): AirQualityClass => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return AIR_QUALITY_MISSING;
  }
  const index = Math.round(value);
  return (
    AIR_QUALITY_CLASSES.find((item) => item.index === index) ??
    AIR_QUALITY_MISSING
  );
};

/** How a measured air quality parameter is labelled in the station callout. */
export type AirQualityParameterInfo = {
  /** Short visible label, such as PM2.5. */
  label: string;
  /** Translation key of the full name read by screen readers, if known. */
  nameKey?: string;
  /** Visible unit, if known. */
  unit?: string;
  /**
   * Upper limits (inclusive) of classes 1-4 in the parameter's unit;
   * larger values are class 5. Without limits the value is not coloured.
   */
  classLimits?: [number, number, number, number];
};

const PARAMETER_PREFIX = 'map:infoBottomSheet:airQualityIndex:parameters:';

// Parameters are matched by the name before the aggregation suffix,
// e.g. PM10_PT1H_avg and PM10_PT24H_avg are both PM10.
const KNOWN_PARAMETERS: { [name: string]: AirQualityParameterInfo } = {
  PM10: {
    label: 'PM10',
    nameKey: `${PARAMETER_PREFIX}PM10`,
    unit: 'µg/m³',
    classLimits: [20, 50, 100, 200],
  },
  PM25: {
    label: 'PM2.5',
    nameKey: `${PARAMETER_PREFIX}PM25`,
    unit: 'µg/m³',
    classLimits: [10, 25, 50, 75],
  },
};

/** Returns the label and unit of an air quality parameter. */
export const getAirQualityParameterInfo = (
  parameter: string
): AirQualityParameterInfo =>
  KNOWN_PARAMETERS[parameter.split('_')[0]] ?? { label: parameter };

/**
 * Returns the air quality class of a measured parameter value, using the same
 * classes and colours as the index. Returns undefined for parameters without
 * class limits.
 */
export const getAirQualityParameterClass = (
  parameter: string,
  value: number | null | undefined
): AirQualityClass | undefined => {
  const { classLimits } = getAirQualityParameterInfo(parameter);
  if (!classLimits) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return AIR_QUALITY_MISSING;
  }
  const limitIndex = classLimits.findIndex((limit) => value <= limit);
  return getAirQualityClass(limitIndex === -1 ? 5 : limitIndex + 1);
};

/** One row of a parameter legend: a class and its value range. */
export type AirQualityLegendRow = {
  /** Class index, 0 for missing data. */
  index: number;
  color: string;
  /** Lower limit of the range; undefined for missing data. */
  min?: number;
  /** Upper limit of the range; undefined for the open-ended worst class. */
  max?: number;
};

/**
 * Legend rows of a measured parameter, from the worst class to the best,
 * followed by missing data. Returns undefined for parameters without class limits.
 */
export const getAirQualityParameterLegend = (
  parameter: string
): AirQualityLegendRow[] | undefined => {
  const { classLimits } = getAirQualityParameterInfo(parameter);
  if (!classLimits) return undefined;
  const rows = AIR_QUALITY_CLASSES.map(({ index, color }) => ({
    index,
    color,
    min: index === 1 ? 0 : classLimits[index - 2],
    max: index === 5 ? undefined : classLimits[index - 1],
  }));
  return [
    ...rows.reverse(),
    { index: AIR_QUALITY_MISSING.index, color: AIR_QUALITY_MISSING.color },
  ];
};
