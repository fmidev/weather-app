declare const require: any;
// eslint-disable-next-line @typescript-eslint/naming-convention
declare const __dirname: string;

const fs = require('fs');
const path = require('path');

jest.mock('@maplibre/maplibre-react-native', () => ({
  LogManager: {
    onLog: jest.fn(),
    start: jest.fn(),
  },
}));

import {
  floorToSliderStep,
  getBoundingBox,
  getSliderMaxUnix,
  getSliderMinUnix,
  getSliderStepOffsetSeconds,
  getSliderStepSeconds,
  getTimeseriesData,
  getWMSLayerUrlsAndBounds,
  isPointInsideBoundingBox,
} from '../../src/utils/map';

import axiosClient from '../../src/utils/axiosClient';
import { Config } from '@config';

jest.mock('../../src/utils/axiosClient', () => jest.fn());

describe('map helper functions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Config, 'get').mockReturnValue({} as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should parse WMS GetCapabilities and build layer url + time bounds', async () => {
    const xml = fs.readFileSync(
      path.join(__dirname, '../data/GetCapabilities.xml'),
      'utf8'
    );

    (axiosClient as jest.Mock).mockResolvedValueOnce({ data: xml });

    const sources = {
      smartmet: 'https://example.test',
    };

    const overlay = {
      id: 42,
      type: 'WMS',
      name: {
        en: 'Precipitation and lightnings 5min.',
        fi: 'Sade ja salamat 5min.',
        sv: 'Regn och blixt 5min.',
      },
      times: {
        timeStep: 60,
        forecast: 8,
      },
      tileSize: 256,
      sources: [
        {
          source: 'smartmet',
          layer: 'weatherapp:scandinavia:precipitationForecast',
          type: 'forecast',
          customParameters: {
            styles: 'Mobile_dark',
          },
        },
      ],
    } as any;

    const result = await getWMSLayerUrlsAndBounds(sources, overlay, 'maplibre');
    const parsedOverlay = result?.get(42);

    expect(axiosClient).toHaveBeenCalledTimes(1);
    expect((axiosClient as jest.Mock).mock.calls[0][0].headers).toBeUndefined();
    expect(parsedOverlay?.type).toBe('WMS');
    expect(parsedOverlay?.step).toBe(60);
    expect(parsedOverlay?.forecast?.start).toBe('2026-02-26T07:00:00Z');
    expect(parsedOverlay?.forecast?.end).toBe('2026-03-13T00:00:00Z');
    const forecastLayer = parsedOverlay?.forecast as any;
    expect(forecastLayer?.styles).toBe('Mobile_dark');
    expect(forecastLayer?.url).toContain('format=image/webp');
    expect(forecastLayer?.url).toContain(
      'layers=weatherapp:scandinavia:precipitationForecast'
    );
    expect(forecastLayer?.url).toContain(
      'dim_reference_time=2026-03-03T07:40:00Z'
    );
  });

  it('sends the configured API key for each WMS source', async () => {
    const xml = fs.readFileSync(
      path.join(__dirname, '../data/GetCapabilities.xml'),
      'utf8'
    );
    (axiosClient as jest.Mock).mockResolvedValue({ data: xml });
    (Config.get as jest.Mock).mockReturnValue({
      fmiApiKey: {
        smartmet: 'smartmet-key',
        geoserver: 'geoserver-key',
      },
    });

    const sources = {
      smartmet: 'https://data.fmi.fi',
      geoserver: 'https://wms.fmi.fi/geoserver',
    };
    const overlay = {
      id: 42,
      type: 'WMS',
      tileFormat: 'png',
      times: { timeStep: 60, forecast: 8 },
      sources: [
        {
          source: 'smartmet',
          layer: 'weatherapp:scandinavia:precipitationForecast',
          type: 'observation',
        },
        {
          source: 'geoserver',
          layer: 'weatherapp:scandinavia:precipitationForecast',
          type: 'forecast',
        },
      ],
    } as any;

    const result = await getWMSLayerUrlsAndBounds(sources, overlay, 'maplibre');

    expect(result?.get(42)?.forecast).toMatchObject({
      url: expect.stringContaining('format=image/png'),
    });
    expect(axiosClient).toHaveBeenCalledTimes(2);
    const requests = (axiosClient as jest.Mock).mock.calls.map(
      ([options]) => options
    );
    expect(requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: 'https://data.fmi.fi/wms',
          headers: { 'fmi-apikey': 'smartmet-key' },
        }),
        expect.objectContaining({
          url: 'https://wms.fmi.fi/geoserver/wms',
          headers: { 'fmi-apikey': 'geoserver-key' },
        }),
      ])
    );
  });

  it('should not add reference time parameter when layer reference time is disabled', async () => {
    const xml = fs.readFileSync(
      path.join(__dirname, '../data/GetCapabilities.xml'),
      'utf8'
    );

    (axiosClient as jest.Mock).mockResolvedValueOnce({ data: xml });

    const sources = {
      smartmet: 'https://example.test',
    };

    const overlay = {
      id: 42,
      type: 'WMS',
      name: {
        en: 'Precipitation and lightnings 5min.',
        fi: 'Sade ja salamat 5min.',
        sv: 'Regn och blixt 5min.',
      },
      times: {
        timeStep: 60,
        forecast: 8,
      },
      tileSize: 256,
      sources: [
        {
          source: 'smartmet',
          layer: 'weatherapp:scandinavia:precipitationForecast',
          type: 'forecast',
          referenceTimeEnabled: false,
          customParameters: {
            styles: 'Mobile_dark',
          },
        },
      ],
    } as any;

    const result = await getWMSLayerUrlsAndBounds(sources, overlay, 'maplibre');
    const parsedOverlay = result?.get(42);
    const forecastLayer = parsedOverlay?.forecast as any;

    expect(forecastLayer?.url).not.toContain('dim_reference_time=');
    expect(forecastLayer?.url).not.toContain('reference_time=');
  });

  it('should get timeseries data for map markers', async () => {
    const timeseriesData = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../data/timeseries.json'), 'utf8')
    );

    (axiosClient as jest.Mock).mockResolvedValueOnce({
      data: timeseriesData,
      headers: { etag: '"timeseries-v1"' },
    });

    const sources = {
      smartmet: 'https://example.test',
    };

    const overlay = {
      id: 8,
      type: 'Timeseries',
      name: {
        en: 'Weather forecast on map',
        fi: 'Sääennuste kartalla',
        sv: 'Vädersymbolen på kartan',
      },
      sources: [
        {
          source: 'smartmet',
          type: 'forecast',
          parameters: [
            'smartSymbol',
            'temperature',
            'windSpeedMS',
            'windDirection',
          ],
          keyword: ['weather_app'],
        },
      ],
      times: {
        timeStep: 60,
        forecast: 8,
      },
      tileSize: {
        android: 256,
        ios: 1024,
      },
      tileFormat: 'png',
    } as any;

    const now = Math.floor(Date.now() / 1000);
    const result = await getTimeseriesData(sources, overlay);
    const parsedOverlay = result?.get(8);

    expect(axiosClient).toHaveBeenCalledTimes(1);
    const [requestOptions, , analyticsAction] = (axiosClient as jest.Mock).mock
      .calls[0];
    expect(requestOptions.url).toBe('https://example.test/timeseries');
    expect(requestOptions.headers).toBeUndefined();
    expect(requestOptions.params.starttime % 3600).toBe(0);
    expect(requestOptions.params.starttime).toBeGreaterThan(now);
    expect(requestOptions.params.starttime).toBeLessThanOrEqual(now + 3600);
    expect(requestOptions.params.param).toContain(
      'lonlat,population,name,epochtime'
    );
    expect(analyticsAction).toBe('Timeseries');

    expect(parsedOverlay?.type).toBe('Timeseries');
    expect(parsedOverlay?.data).toBe(timeseriesData);
    expect(parsedOverlay?.etag).toBe('"timeseries-v1"');

    const timeseries = parsedOverlay?.data as any;
    const helsinki =
      timeseries?.['24.93545, 60.16952']?.['558457']?.Helsinki?.[0];
    expect(helsinki).toEqual({
      epochtime: 1772528400,
      smartSymbol: 57,
      temperature: 0,
      windSpeedMS: 5,
      windDirection: 213,
    });
  });

  it('sends the smartmet API key for timeseries source', async () => {
    (Config.get as jest.Mock).mockReturnValue({
      fmiApiKey: { smartmet: 'smartmet-key' },
    });
    (axiosClient as jest.Mock).mockResolvedValue({ data: {} });

    const sources = {
      smartmet: 'https://data.fmi.fi',
      other: 'https://other.example',
    };
    const overlay = {
      id: 8,
      times: { timeStep: 60, forecast: 8 },
      sources: [
        {
          source: 'smartmet',
          type: 'forecast',
          parameters: ['temperature'],
          keyword: 'weather_app',
        },
      ],
    } as any;

    await getTimeseriesData(sources, overlay);
    expect((axiosClient as jest.Mock).mock.calls[0][0]).toEqual(
      expect.objectContaining({
        url: 'https://data.fmi.fi/timeseries',
        headers: { 'fmi-apikey': 'smartmet-key' },
      })
    );
  });

  it('should calculate bounding box from coordinates', () => {
    const bbox = getBoundingBox([
      { latitude: 60.1699, longitude: 24.9384 },
      { latitude: 65.0121, longitude: 25.4651 },
      { latitude: 61.4978, longitude: 23.761 },
      { latitude: 59.437, longitude: 24.7536 },
    ]);

    expect(bbox).toEqual({
      minLatitude: 59.437,
      maxLatitude: 65.0121,
      minLongitude: 23.761,
      maxLongitude: 25.4651,
    });
  });

  it('should return null bounding box for empty coordinates', () => {
    expect(getBoundingBox([])).toBeNull();
  });

  it('should detect whether point is inside bounding box', () => {
    const bbox = {
      minLatitude: 59.437,
      maxLatitude: 65.0121,
      minLongitude: 23.761,
      maxLongitude: 25.4651,
    };

    expect(
      isPointInsideBoundingBox({ latitude: 60.1699, longitude: 24.9384 }, bbox)
    ).toBe(true);

    expect(
      isPointInsideBoundingBox({ latitude: 59.437, longitude: 23.761 }, bbox)
    ).toBe(true);

    expect(
      isPointInsideBoundingBox({ latitude: 66, longitude: 24.9384 }, bbox)
    ).toBe(false);

    expect(
      isPointInsideBoundingBox({ latitude: 60.1699, longitude: 26 }, bbox)
    ).toBe(false);
  });

  describe('slider time steps', () => {
    const DAY = 24 * 60 * 60;
    const unix = (iso: string) => Date.parse(iso) / 1000;

    const dailyOverlay = {
      type: 'WMS',
      step: 24 * 60,
      observation: {
        url: 'https://example.com/wms',
        start: '2026-11-24T06:00:00Z',
        end: '2026-12-03T06:00:00Z',
        styles: '',
      },
    } as any;

    const mockLayers = (times: Record<string, number>) =>
      jest
        .spyOn(Config, 'get')
        .mockReturnValue({ layers: [{ id: 9, type: 'WMS', times }] } as any);

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-04T07:30:00Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('supports a 24 hour step in addition to the existing steps', () => {
      expect(getSliderStepSeconds(5)).toBe(5 * 60);
      expect(getSliderStepSeconds(15)).toBe(15 * 60);
      expect(getSliderStepSeconds(30)).toBe(30 * 60);
      expect(getSliderStepSeconds(60)).toBe(60 * 60);
      expect(getSliderStepSeconds(180)).toBe(180 * 60);
      expect(getSliderStepSeconds(24 * 60)).toBe(DAY);
      expect(getSliderStepSeconds(45)).toBe(15 * 60);
    });

    it('aligns daily steps to the data time of the layer', () => {
      expect(getSliderStepOffsetSeconds(DAY, dailyOverlay)).toBe(6 * 3600);
      expect(
        floorToSliderStep(unix('2026-12-04T05:59:00Z'), DAY, 6 * 3600)
      ).toBe(unix('2026-12-03T06:00:00Z'));
    });

    it('keeps sub-day steps aligned to the epoch grid', () => {
      expect(getSliderStepOffsetSeconds(3600, dailyOverlay)).toBe(0);
      expect(getSliderStepOffsetSeconds(DAY, undefined)).toBe(0);
    });

    it('builds a 7 day observation range ending at the latest 06 UTC', () => {
      mockLayers({ timeStep: 24 * 60, observation: 7 });

      expect(getSliderMinUnix(9, dailyOverlay)).toBe(
        unix('2026-11-27T06:00:00Z')
      );
      expect(getSliderMaxUnix(9, dailyOverlay)).toBe(
        unix('2026-12-03T06:00:00Z')
      );
    });

    it('keeps daily steps at 06 UTC across daylight saving changes', () => {
      mockLayers({ timeStep: 24 * 60, observation: 7 });
      const offset = 6 * 3600;

      // Spring forward (EET -> EEST, 2027-03-28) and fall back
      // (EEST -> EET, 2026-10-25): every step is exactly 24 h in UTC.
      [
        ['2027-03-25T06:00:00Z', '2027-03-31T06:00:00Z'],
        ['2026-10-22T06:00:00Z', '2026-10-28T06:00:00Z'],
      ].forEach(([start, end]) => {
        jest.setSystemTime(new Date(Date.parse(end) + 90 * 60 * 1000));
        const overlay = {
          ...dailyOverlay,
          observation: { ...dailyOverlay.observation, start, end },
        };
        const min = getSliderMinUnix(9, overlay);
        const max = getSliderMaxUnix(9, overlay);

        expect(min).toBe(unix(start));
        expect(max).toBe(unix(end));
        for (let t = min; t <= max; t += DAY) {
          expect(new Date(t * 1000).getUTCHours()).toBe(6);
          expect(floorToSliderStep(t, DAY, offset)).toBe(t);
        }
      });
    });

    it('aligns daily forecast steps to the first forecast time', () => {
      mockLayers({ timeStep: 24 * 60, forecast: 3 });
      const forecastOverlay = {
        type: 'WMS',
        step: 24 * 60,
        forecast: {
          url: 'https://example.com/wms',
          start: '2026-12-04T06:00:00Z',
          end: '2026-12-10T06:00:00Z',
          styles: '',
        },
      } as any;

      expect(getSliderMinUnix(9, forecastOverlay)).toBe(
        unix('2026-12-05T06:00:00Z')
      );
      expect(getSliderMaxUnix(9, forecastOverlay)).toBe(
        unix('2026-12-07T06:00:00Z')
      );
    });
  });
});
