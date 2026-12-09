import React from 'react';
import { Text } from 'react-native';
import { render, within } from '@testing-library/react-native';

import LegacyLayerInfo from '../../src/components/map/ui/LegacyLayerInfo';

const mockConfigGet = jest.fn();
const mockSelectActiveOverlay = jest.fn();
const mockIcon = jest.fn((props) => (
  <Text {...props} testID={`icon-${props.name}`}>
    icon
  </Text>
));

jest.mock('@config', () => ({
  Config: {
    get: (...args: any[]) => mockConfigGet(...args),
  },
}));

jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useSelector: (selector: any) => selector({}),
}));

jest.mock('@store/map/selectors', () => ({
  selectActiveOverlay: () => mockSelectActiveOverlay(),
}));

jest.mock('@react-navigation/native', () => ({
  useTheme: () => ({
    dark: false,
    colors: {
      text: '#111111',
      hourListText: '#333333',
      rain: {
        1: '#1',
        2: '#2',
        3: '#3',
        4: '#4',
        5: '#5',
        6: '#6',
        7: '#7',
        8: '#8',
      },
    },
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { [key: string]: unknown }) =>
      options ? `${key} ${JSON.stringify(options)}` : key,
  }),
}));

jest.mock('@assets/Icon', () => ({
  __esModule: true,
  default: (props: any) => mockIcon(props),
}));

jest.mock('@components/markdown/TemperatureLegend', () => ({
  __esModule: true,
  default: () => {
    const { Text: MockText } = require('react-native');
    return <MockText testID="temperature-legend">legend</MockText>;
  },
}));

jest.mock('react-native-gesture-handler', () => {
  const { ScrollView } = require('react-native');
  return { ScrollView };
});

describe('LegacyLayerInfo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders selected layer legend sections and temperature legend', () => {
    mockSelectActiveOverlay.mockReturnValue(5);
    mockConfigGet.mockImplementation((key: string) => {
      if (key === 'map') {
        return {
          layers: [
            {
              id: 5,
              type: 'WMS',
              legend: {
                hasPrecipitationFin: true,
                hasLightning15: true,
                hasWindArrowsShort: true,
                hasTemperatureShort: true,
              },
            },
            {
              id: 7,
              type: 'Timeseries',
            },
          ],
        };
      }
      return {};
    });

    const { getByTestId, getByText } = render(<LegacyLayerInfo />);

    expect(getByTestId('legacy_layer_info')).toBeTruthy();
    expect(
      getByText('infoBottomSheet.mapLayersInfoTitle')
    ).toBeTruthy();
    expect(
      getByText('infoBottomSheet.precipitation.title')
    ).toBeTruthy();
    expect(getByText('infoBottomSheet.lightnings15.title')).toBeTruthy();
    expect(getByText('infoBottomSheet.windArrows.title')).toBeTruthy();
    expect(getByText('infoBottomSheet.temperature.title')).toBeTruthy();
    expect(getByTestId('temperature-legend')).toBeTruthy();
    expect(mockIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'flash1',
      })
    );
    expect(mockIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'wind-arrow-0',
      })
    );
  });

  it('renders timeseries info note when active overlay is 7 and timeseries is enabled', () => {
    mockSelectActiveOverlay.mockReturnValue(7);
    mockConfigGet.mockImplementation((key: string) => {
      if (key === 'map') {
        return {
          layers: [
            { id: 7, type: 'Timeseries' },
          ],
        };
      }
      return {};
    });

    const { getByText } = render(<LegacyLayerInfo />);

    expect(getByText('infoBottomSheet.timeseriesLayerInfo')).toBeTruthy();
  });

  it('renders air quality index legend from worst class to missing data', () => {
    mockSelectActiveOverlay.mockReturnValue(10);
    mockConfigGet.mockImplementation((key: string) => {
      if (key === 'map') {
        return {
          layers: [
            {
              id: 10,
              type: 'Timeseries',
              legend: { hasAirQualityIndex: true },
            },
          ],
        };
      }
      return {};
    });

    const { getByTestId, getByText, getAllByText } = render(
      <LegacyLayerInfo />
    );

    expect(getByTestId('air_quality_legend')).toBeTruthy();
    expect(getByText('infoBottomSheet.airQualityIndex.title')).toBeTruthy();
    expect(
      getByText('infoBottomSheet.airQualityIndex.description')
    ).toBeTruthy();
    const labels = getAllByText(
      /^map:infoBottomSheet:airQualityIndex:classes:/
    ).map((node) => node.props.children);
    expect(labels).toEqual([5, 4, 3, 2, 1, 0].map(
      (i) => `map:infoBottomSheet:airQualityIndex:classes:${i}`
    ));
  });

  it('does not render air quality legend for other layers', () => {
    mockSelectActiveOverlay.mockReturnValue(5);
    mockConfigGet.mockImplementation((key: string) =>
      key === 'map' ? { layers: [{ id: 5, type: 'WMS', legend: {} }] } : {}
    );

    const { queryByTestId } = render(<LegacyLayerInfo />);

    expect(queryByTestId('air_quality_legend')).toBeNull();
  });

  it('renders PM10 and PM2.5 legends for the configured parameters', () => {
    mockSelectActiveOverlay.mockReturnValue(10);
    mockConfigGet.mockImplementation((key: string) =>
      key === 'map'
        ? {
            layers: [
              {
                id: 10,
                type: 'Timeseries',
                legend: { hasAirQualityIndex: true },
                sources: [
                  {
                    parameters: [
                      'AQINDEX_PT1H_avg',
                      'PM10_PT1H_avg',
                      'PM25_PT1H_avg',
                      'NO2_PT1H_avg',
                    ],
                  },
                ],
              },
            ],
          }
        : {}
    );

    const { getByTestId, queryByTestId } = render(<LegacyLayerInfo />);

    const pm10 = within(getByTestId('air_quality_legend_PM10_PT1H_avg'));
    expect(
      pm10.getByText(
        'map:infoBottomSheet:airQualityIndex:parameters:PM10 (PM10)'
      )
    ).toBeTruthy();
    expect(
      pm10
        .getAllByText(/µg\/m³|classes\.0/)
        .map((node) => node.props.children)
    ).toEqual([
      '> 200 µg/m³',
      '100–200 µg/m³',
      '50–100 µg/m³',
      '20–50 µg/m³',
      '0–20 µg/m³',
      'infoBottomSheet.airQualityIndex.classes.0',
    ]);
    expect(
      pm10.getByLabelText(
        'infoBottomSheet.airQualityIndex.rangeAccessibilityLabel ' +
          '{"min":20,"max":50,"unit":"infoBottomSheet.airQualityIndex.unitAccessibilityLabel"}'
      )
    ).toBeTruthy();

    const pm25 = within(getByTestId('air_quality_legend_PM25_PT1H_avg'));
    expect(pm25.getByText('> 75 µg/m³')).toBeTruthy();
    expect(pm25.getByText('0–10 µg/m³')).toBeTruthy();

    // Parameters without class limits get no legend.
    expect(queryByTestId('air_quality_legend_NO2_PT1H_avg')).toBeNull();
  });
});
