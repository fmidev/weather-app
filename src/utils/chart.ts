import {
  ChartData,
  ChartDomain,
  ChartMinMax,
  ChartType,
} from '@components/weather/charts/types';
import { getChartYTicks } from '@components/weather/charts/ticks';
import { Config } from '@config';
import { ClockType, UnitMap } from '@store/settings/types';
import moment from 'moment';

export const chartXDomain = (
  tickValues: number[]
): ChartDomain | undefined => {
  if (tickValues.length === 0) return undefined;

  return { x: [tickValues[0], tickValues[tickValues.length - 1]] };
};

export const chartYDomain = (
  minMax: ChartMinMax,
  chartType: ChartType,
  units?: UnitMap
): ChartDomain => {
  const defaultUnits = Config.get('settings').units;
  const precipitationUnit =
    units?.precipitation.unitAbb ?? defaultUnits.precipitation;

  if (
    chartType === 'visCloud' ||
    (chartType === 'precipitation' && precipitationUnit !== 'in')
  ) {
    return { y: [0, 1] };
  }

  if (chartType === 'precipitation' && precipitationUnit === 'in') {
    return { y: [0, 0.25] };
  }

  if (chartType === 'humidity') {
    return { y: [0, 100] };
  }

  const values: number[] = minMax.filter(
    (v): v is number => v !== undefined && v !== null
  );

  if (values.length === 0) {
    return { y: [0, 10] };
  }

  const max = Math.max(...values);
  const min = Math.min(...values);

  if (chartType === 'wind') {
    return { y: [0, max > 15 ? Math.ceil((max + 1) / 5) * 5 : 16] };
  }
  if (chartType === 'cloud') {
    return { y: [0, Math.ceil((max + 1) / 500) * 500] };
  }

  if (chartType === 'snowDepth') {
    return { y: [0, Math.ceil((max + 10) / 10) * 10] };
  }

  return {
    y: [
      ['precipitation', 'uv'].includes(chartType) || (chartType === 'weather' && min >= 0)
        ? 0
        : Math.floor((min - 1) / 5) * 5,
      Math.ceil((max + 1) / 5) * 5,
    ],
  };
};

export const secondaryYDomainForWeatherChart = (
  minMax: ChartMinMax,
  temperatureDomain: ChartDomain
): ChartDomain => {
  if (!temperatureDomain.y ||
    !temperatureDomain.y.every(Number.isFinite) ||
    temperatureDomain.y[1] <= temperatureDomain.y[0]) {
    return { y: [0, 10] };
  }

  const values: number[] = minMax.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  const intervalCount = getChartYTicks(temperatureDomain, 'weather').length - 1;

  if (intervalCount <= 0) {
    return { y: [0, 10] };
  }

  const maximum = values.length === 0 ? 10 : Math.max(5, ...values);
  // Each shared grid interval must represent a whole precipitation amount.
  return { y: [0, Math.ceil(maximum / intervalCount) * intervalCount] };
};

export const calculateTemperatureTickCount = (
  temperatureDomain: ChartDomain
): number => {
  if (!temperatureDomain.y) {
    return 5;
  }

  const diff = Math.abs(temperatureDomain.y[1] - temperatureDomain.y[0]);
  const dividers = [4, 5, 6, 7, 8].filter((value) => diff % value === 0);

  // Prefer pretty number 5 in ticks/scales
  const prettyNumber = dividers.find((divider) => diff / divider === 5);
  return prettyNumber ? prettyNumber + 1 : Math.min(...dividers) + 1;
};

export const chartTickValues = (
  data: ChartData,
  tickInterval: number,
  observation: boolean,
  timePeriod: number
) => {
  const unfiltered =
    data?.map(({ epochtime }, index) => {
      const time = moment.unix(epochtime);
      return index === 0 ||
        index === data.length - 1 ||
        (time.hour() % tickInterval === 0 && time.minutes() === 0)
        ? epochtime * 1000
        : false;
    }) || [];
  const tickValues: number[] = unfiltered.filter(
    <(t: number | false) => t is number>((t) => typeof t === 'number')
  );
  if (observation && tickValues.length < timePeriod / tickInterval - 2) {
    const time = moment().startOf('hour');
    let i = 0;
    while (i < timePeriod) {
      time.subtract(tickInterval, 'hour');
      if (time.hour() % tickInterval === 0 && !tickValues.includes(time.valueOf())) {
        tickValues.push(time.valueOf());
      }
      i += tickInterval;
    }
  }
  return tickValues.sort((a, b) => a - b);
};

export const dailyChartTickValues = (days: number) => {
  const tickValues = [...new Array(days)].map((_, i) =>
    moment()
      .startOf('day')
      .subtract(i, 'days')
      .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
      .valueOf()
  );
  tickValues.push(
    moment()
      .startOf('day')
      .add(1, 'days')
      .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
      .valueOf()
  );
  return tickValues.sort((a, b) => a - b);
};

export const capitalize = (value: string) =>
  value ? value[0].toUpperCase() + value.slice(1) : '';

export const tickFormat = (
  tick: any,
  locale: string,
  clockType: ClockType,
  daily?: boolean,
  observation = false,
): string | number => {
  const time = moment(tick);
  const hour = time.hour();
  const minutes = time.minutes();
  const divider = clockType === 12 && !observation ? 6 : 3;

  if (!daily && (hour % divider !== 0 || minutes !== 0)) {
    return '';
  }
  if (daily || hour === 0) {
    return `${time.formatDateTime('weekdayAbbreviation', locale, clockType)}\n${time.formatDateTime(
      'date', locale)}`;
  }
  return time.format(clockType === 12 ? 'h a' : 'HH');
};

export const getTickFormat =
  (locale: string, clockType: ClockType, daily?: boolean) => (tick: any) =>
    tickFormat(tick, locale, clockType, daily);

export const chartYLabelText = (chartType: ChartType, units?: UnitMap, t?: (key:string) => string) => {
  const defaultUnits = Config.get('settings').units;

  const temperatureUnit =
    units?.temperature.unitAbb ?? defaultUnits.temperature;
  const windUnit = units?.wind.unitAbb ?? defaultUnits.wind;
  const precipitationUnit =
    units?.precipitation.unitAbb ?? defaultUnits.precipitation;
  const pressureUnit = units?.pressure.unitAbb ?? defaultUnits.pressure;

  switch (chartType) {
    case 'humidity':
      return ['%'];
    case 'temperature':
      return [`°${t ? t(temperatureUnit) : temperatureUnit}`];
    case 'pressure':
      return [t ? t(pressureUnit) : pressureUnit];
    case 'visCloud':
      return ['km', 'weather:charts:totalCloudCover'];
    case 'precipitation':
      return [t ? t(precipitationUnit) : precipitationUnit, '%'];
    case 'wind':
      return [t ? t(windUnit) : windUnit];
    case 'uv':
      return [t ? t('UV') : 'UV'];
    case 'snowDepth':
      return [t ? t('cm') : 'cm'];
    case 'cloud':
      return [t ? t('m') : 'm'];
    case 'weather':
    case 'daily':
      return [`°${ t ? t(temperatureUnit) : temperatureUnit}`, t ? t(precipitationUnit) : precipitationUnit];
    default:
      return [''];
  }
};
