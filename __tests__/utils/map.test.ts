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
  getBoundingBox,
  getSliderMaxUnix,
  getSliderMinUnix,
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

    await getWMSLayerUrlsAndBounds(sources, overlay, 'maplibre');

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

  describe('air quality observations', () => {
    const sources = { smartmet: 'https://example.test' };
    const overlay = {
      id: 10,
      type: 'Timeseries',
      timeseriesMarker: 'airQualityIndex',
      sources: [
        {
          source: 'smartmet',
          type: 'observation',
          producer: 'airquality_urban',
          parameters: ['AQINDEX_PT1H_avg', 'PM10_PT1H_avg', 'PM25_PT1H_avg'],
          keyword: 'air_quality_urban',
        },
        {
          source: 'smartmet',
          type: 'observation',
          producer: 'airquality_fmi',
          parameters: ['AQINDEX_PT1H_avg'],
          keyword: 'air_quality',
        },
      ],
      times: { timeStep: 60, observation: 24 },
    } as any;

    const NOW = Date.UTC(2026, 11, 9, 14, 40) / 1000;
    const HOUR = 3600;
    const currentHour = NOW - (NOW % HOUR);

    beforeEach(() => {
      jest.useFakeTimers({ now: NOW * 1000 });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('requests past hours from every source and merges the locations', async () => {
      (axiosClient as jest.Mock)
        .mockResolvedValueOnce({
          data: {
            '24.95, 60.18': {
              '0': {
                'Helsinki Kallio 2': [
                  { epochtime: currentHour - HOUR, AQINDEX_PT1H_avg: 1 },
                  { epochtime: currentHour, AQINDEX_PT1H_avg: null },
                ],
              },
            },
            '24.28696, 61.84591': {
              '0': {
                'Hyytiälä urban': [
                  { epochtime: currentHour, AQINDEX_PT1H_avg: 3 },
                ],
              },
            },
          },
          headers: { etag: '"urban"' },
        })
        .mockResolvedValueOnce({
          data: {
            '24.28696, 61.84591': {
              '0': {
                Hyytiälä: [{ epochtime: currentHour, AQINDEX_PT1H_avg: 1 }],
              },
            },
            '21.37479, 59.77909': {
              '0': {
                Utö: [{ epochtime: currentHour - HOUR, AQINDEX_PT1H_avg: 2 }],
              },
            },
          },
          headers: { etag: '"fmi"' },
        });

      const result = (await getTimeseriesData(sources, overlay))?.get(10);

      expect(axiosClient).toHaveBeenCalledTimes(2);
      const calls = (axiosClient as jest.Mock).mock.calls.map(
        ([options]) => options.params
      );
      expect(calls.map((params) => params.producer)).toEqual([
        'airquality_urban',
        'airquality_fmi',
      ]);
      expect(calls.map((params) => params.keyword)).toEqual([
        'air_quality_urban',
        'air_quality',
      ]);
      calls.forEach((params) => {
        expect(params.starttime).toBe(currentHour - 23 * HOUR);
        expect(params.timesteps).toBe(24);
        expect(params.timestep).toBe(60);
      });
      expect(calls[0].param).toBe(
        'lonlat,population,name,epochtime,AQINDEX_PT1H_avg,PM10_PT1H_avg,PM25_PT1H_avg'
      );
      expect(calls[1].param).toBe(
        'lonlat,population,name,epochtime,AQINDEX_PT1H_avg'
      );

      const data = result?.data as any;
      expect(Object.keys(data).sort()).toEqual([
        '21.37479, 59.77909',
        '24.28696, 61.84591',
        '24.95, 60.18',
      ]);
      // The first source wins for locations returned by both sources.
      expect(Object.keys(data['24.28696, 61.84591']['0'])).toEqual([
        'Hyytiälä urban',
      ]);

      expect(result?.timeseriesMarker).toBe('airQualityIndex');
      expect(result?.parameter).toBe('AQINDEX_PT1H_avg');
      // Further parameters of the first source are shown in the callout.
      expect(result?.detailParameters).toEqual([
        'PM10_PT1H_avg',
        'PM25_PT1H_avg',
      ]);
      expect(result?.etag).toBe('"urban","fmi"');
      expect(result?.forecast).toBeUndefined();
      expect(result?.observation).toEqual({
        start: new Date((currentHour - 23 * HOUR) * 1000).toISOString(),
        end: new Date(currentHour * 1000).toISOString(),
      });
    });

    it('ends the observation range at the latest time with a value', async () => {
      (axiosClient as jest.Mock).mockResolvedValue({
        data: {
          '24.95, 60.18': {
            '0': {
              Kallio: [
                { epochtime: currentHour - HOUR, AQINDEX_PT1H_avg: 2 },
                { epochtime: currentHour, AQINDEX_PT1H_avg: null },
              ],
            },
          },
        },
      });

      const result = (await getTimeseriesData(sources, overlay))?.get(10);

      expect(result?.observation?.end).toBe(
        new Date((currentHour - HOUR) * 1000).toISOString()
      );
      // No etag from the server means the overlay is always refreshed.
      expect(result?.etag).toBeUndefined();
    });

    it('gives the time slider the past 24 hours up to the latest value', async () => {
      (axiosClient as jest.Mock).mockResolvedValue({
        data: {
          '24.95, 60.18': {
            '0': {
              Kallio: [{ epochtime: currentHour, AQINDEX_PT1H_avg: 1 }],
            },
          },
        },
      });
      const result = (await getTimeseriesData(sources, overlay))?.get(10);
      (Config.get as jest.Mock).mockReturnValue({ layers: [overlay] });

      expect(getSliderMaxUnix(10, result)).toBe(currentHour);
      expect(getSliderMinUnix(10, result)).toBe(currentHour - 23 * HOUR);
    });

    it('handles sources without any locations', async () => {
      (axiosClient as jest.Mock).mockResolvedValue({ data: [] });

      const result = (await getTimeseriesData(sources, overlay))?.get(10);

      expect(result?.data).toEqual({});
      expect(result?.observation?.end).toBeUndefined();
    });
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
});
