import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { Provider } from 'react-redux';

import TimeseriesOverlay from '../../src/components/map/layers/TimeseriesOverlay';

const mockSelectRegion = jest.fn((state: any) => state.mock.region);
const mockSelectSliderTime = jest.fn((state: any) => state.mock.sliderTime);
const mockTimeseriesMarker = jest.fn((props) => (
  <Text testID={`timeseries-marker-${props.name}`}>{props.name}</Text>
));
const mockMlTimeseriesMarker = jest.fn((props) => (
  <Text testID={`ml-timeseries-marker-${props.name}`}>{props.name}</Text>
));

jest.mock('@store/map/selectors', () => ({
  selectRegion: (state: any) => mockSelectRegion(state),
  selectSliderTime: (state: any) => mockSelectSliderTime(state),
}));

jest.mock('../../src/components/map/layers/TimeseriesMarker', () => ({
  __esModule: true,
  default: (props: any) => mockTimeseriesMarker(props),
}));

const mockAirQualityMarker = jest.fn((props) => (
  <Text testID={`air-quality-marker-${props.name}`}>{props.name}</Text>
));

jest.mock('../../src/components/map/layers/AirQualityMarker', () => ({
  __esModule: true,
  default: (props: any) => mockAirQualityMarker(props),
}));

jest.mock('../../src/components/map/layers/MlTimeseriesMarker', () => ({
  __esModule: true,
  default: (props: any) => mockMlTimeseriesMarker(props),
}));

const createStore = (state: any) => ({
  getState: () => state,
  dispatch: jest.fn(),
  subscribe: () => () => {},
});

const baseOverlay = {
  type: 'Timeseries',
  step: 60,
  data: {
    '24.9384,60.1699': {
      '658864': {
        Helsinki: [
          {
            epochtime: 1710000000,
            smartSymbol: 57,
            temperature: 2,
            windDirection: 180,
            windSpeedMS: 5,
          },
        ],
      },
    },
    '23.761,61.4978': {
      '244223': {
        Tampere: [
          {
            epochtime: 1710000000,
            smartSymbol: 60,
            temperature: 1,
            windDirection: 90,
            windSpeedMS: 4,
          },
        ],
      },
    },
  },
} as any;

describe('TimeseriesOverlay', () => {
  beforeEach(() => {
    mockSelectRegion.mockClear();
    mockSelectSliderTime.mockClear();
    mockTimeseriesMarker.mockClear();
    mockMlTimeseriesMarker.mockClear();
    mockAirQualityMarker.mockClear();
  });

  it('renders react-native-maps markers for matching slider time', () => {
    const store = createStore({
      mock: {
        region: {
          latitude: 60.1699,
          longitude: 24.9384,
          latitudeDelta: 6,
          longitudeDelta: 6,
        },
        sliderTime: 1710000000,
      },
    });

    const { getByTestId } = render(
      <Provider store={store as any}>
        <TimeseriesOverlay overlay={baseOverlay} />
      </Provider>
    );

    expect(getByTestId('timeseries-marker-Helsinki')).toBeTruthy();
    expect(getByTestId('timeseries-marker-Tampere')).toBeTruthy();
    expect(mockTimeseriesMarker).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Helsinki',
        coordinate: { latitude: 60.1699, longitude: 24.9384 },
        smartSymbol: 57,
        temperature: 2,
        windDirection: 180,
        windSpeedMS: 5,
      })
    );
    expect(mockTimeseriesMarker).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Tampere',
        coordinate: { latitude: 61.4978, longitude: 23.761 },
        smartSymbol: 60,
      })
    );
    expect(mockMlTimeseriesMarker).not.toHaveBeenCalled();
  });

  it('renders maplibre markers when library is maplibre', () => {
    const store = createStore({
      mock: {
        region: {
          latitude: 60.1699,
          longitude: 24.9384,
          latitudeDelta: 6,
          longitudeDelta: 6,
        },
        sliderTime: 1710000000,
      },
    });

    const { getByTestId } = render(
      <Provider store={store as any}>
        <TimeseriesOverlay
          overlay={baseOverlay}
          library="maplibre"
          mapBounds={[[25.5, 62], [23, 59.5]]}
          zoom={7}
        />
      </Provider>
    );

    expect(getByTestId('ml-timeseries-marker-Helsinki')).toBeTruthy();
    expect(getByTestId('ml-timeseries-marker-Tampere')).toBeTruthy();
    expect(mockMlTimeseriesMarker).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Helsinki',
        coordinate: [24.9384, 60.1699],
        zoom: 7,
        smartSymbol: 57,
      })
    );
    expect(mockTimeseriesMarker).not.toHaveBeenCalled();
  });

  it('does not render markers when matching slider frame has no smart symbol', () => {
    const overlayWithoutFrame = {
      ...baseOverlay,
      data: {
        '24.9384,60.1699': {
          '658864': {
            Helsinki: [
              {
                epochtime: 1710003600,
                smartSymbol: 57,
                temperature: 2,
                windDirection: 180,
                windSpeedMS: 5,
              },
            ],
          },
        },
      },
    };

    const store = createStore({
      mock: {
        region: {
          latitude: 60.1699,
          longitude: 24.9384,
          latitudeDelta: 6,
          longitudeDelta: 6,
        },
        sliderTime: 1710000000,
      },
    });

    const { queryByTestId, toJSON } = render(
      <Provider store={store as any}>
        <TimeseriesOverlay overlay={overlayWithoutFrame as any} />
      </Provider>
    );

    expect(queryByTestId('timeseries-marker-Helsinki')).toBeNull();
    expect(toJSON()).toBeNull();
    expect(mockTimeseriesMarker).not.toHaveBeenCalled();
    expect(mockMlTimeseriesMarker).not.toHaveBeenCalled();
  });

  describe('air quality index', () => {
    const station = (value: number | null, pm10: number | null = null) => [
      {
        epochtime: 1710000000,
        AQINDEX_PT1H_avg: value,
        PM10_PT1H_avg: pm10,
        PM25_PT1H_avg: null,
      },
    ];
    const airQualityOverlay = {
      type: 'Timeseries',
      step: 60,
      timeseriesMarker: 'airQualityIndex',
      parameter: 'AQINDEX_PT1H_avg',
      detailParameters: ['PM10_PT1H_avg', 'PM25_PT1H_avg'],
      data: {
        '24.95,60.18': { '0': { Kallio: station(3, 12) } },
        '24.90,60.20': { '0': { Mannerheimintie: station(1) } },
        '24.98,60.17': { '0': { Sörnäinen: station(null) } },
        '25.47,65.01': { '0': { Oulu: station(2) } },
      },
    } as any;
    const store = createStore({
      mock: {
        region: {
          latitude: 60.1699,
          longitude: 24.9384,
          latitudeDelta: 2,
          longitudeDelta: 2,
        },
        sliderTime: 1710000000,
      },
    });

    it('draws every station in view without clustering, worst on top', () => {
      render(
        <Provider store={store as any}>
          <TimeseriesOverlay overlay={airQualityOverlay} />
        </Provider>
      );

      const drawn = mockAirQualityMarker.mock.calls.map(([props]) => [
        props.name,
        props.value,
      ]);
      // Oulu is outside the region; missing data is drawn first.
      expect(drawn).toEqual([
        ['Sörnäinen', null],
        ['Mannerheimintie', 1],
        ['Kallio', 3],
      ]);
      expect(mockAirQualityMarker).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Kallio',
          coordinate: [24.95, 60.18],
          details: [
            { parameter: 'PM10_PT1H_avg', value: 12 },
            { parameter: 'PM25_PT1H_avg', value: null },
          ],
          library: 'react-native-maps',
        })
      );
      expect(mockTimeseriesMarker).not.toHaveBeenCalled();
    });

    it('passes the map library to the marker', () => {
      render(
        <Provider store={store as any}>
          <TimeseriesOverlay
            overlay={airQualityOverlay}
            library="maplibre"
            zoom={8}
            mapBounds={[
              [26, 61],
              [24, 60],
            ]}
          />
        </Provider>
      );

      expect(mockAirQualityMarker).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Kallio', library: 'maplibre' })
      );
      expect(mockMlTimeseriesMarker).not.toHaveBeenCalled();
    });
  });
});
