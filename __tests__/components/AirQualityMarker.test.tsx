import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, within } from '@testing-library/react-native';
import { Provider } from 'react-redux';

import AirQualityMarker from '../../src/components/map/layers/AirQualityMarker';
import { consumeMarkerPress } from '@utils/markerPress';

const mockUpdateSelectedCallout = jest.fn((selectedCallout) => ({
  type: 'UPDATE_SELECTED_CALLOUT',
  selectedCallout,
}));

jest.mock('@maplibre/maplibre-react-native', () => ({
  Marker: ({ children, ...props }: any) => {
    const { View } = require('react-native');
    return (
      <View testID="ml-marker" {...props}>
        {children}
      </View>
    );
  },
}));

jest.mock('react-native-maps', () => ({
  Marker: ({ children, ...props }: any) => {
    const { View } = require('react-native');
    return (
      <View testID="rn-marker" {...props}>
        {children}
      </View>
    );
  },
}));

let mockDark = false;

jest.mock('@react-navigation/native', () => ({
  useTheme: () => ({
    dark: mockDark,
    colors: {
      mapButtonBackground: '#f7f7f7',
      mapButtonBorder: '#cccccc',
      text: '#111111',
    },
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const translations: { [key: string]: string } = {
        'map:infoBottomSheet:airQualityIndex:title': 'Air quality index',
        'map:infoBottomSheet:airQualityIndex:classes:0': 'Data missing',
        'map:infoBottomSheet:airQualityIndex:classes:2': 'Satisfactory',
        'map:infoBottomSheet:airQualityIndex:classes:4': 'Poor',
        'map:infoBottomSheet:airQualityIndex:parameters:PM10':
          'Inhalable particles',
        'map:infoBottomSheet:airQualityIndex:parameters:PM25': 'Fine particles',
        'map:infoBottomSheet:airQualityIndex:airQualityLabel': 'Air quality',
        'map:infoBottomSheet:airQualityIndex:classes:1': 'Good',
        'map:infoBottomSheet:airQualityIndex:unitAccessibilityLabel':
          'micrograms per cubic metre',
      };
      return translations[key] ?? key;
    },
  }),
}));

jest.mock('@store/map/selectors', () => ({
  selectSelectedCallout: (state: any) => state.mock.selectedCallout,
}));

jest.mock('@store/map/actions', () => ({
  updateSelectedCallout: (selectedCallout: string | undefined) =>
    mockUpdateSelectedCallout(selectedCallout),
}));

const createStore = (selectedCallout?: string) => ({
  getState: () => ({ mock: { selectedCallout } }),
  dispatch: jest.fn(),
  subscribe: () => () => {},
});

const dotColor = (node: any) =>
  StyleSheet.flatten(node.props.style).backgroundColor;

describe('AirQualityMarker', () => {
  beforeEach(() => {
    mockUpdateSelectedCallout.mockClear();
  });

  it('draws a maplibre marker coloured by the index class', () => {
    const { getByTestId, getByLabelText, queryByTestId } = render(
      <Provider store={createStore() as any}>
        <AirQualityMarker
          name="Helsinki Kallio 2"
          coordinate={[24.95, 60.18]}
          value={2}
          library="maplibre"
        />
      </Provider>
    );

    const marker = getByTestId('ml-marker');
    expect(marker.props.lngLat).toEqual([24.95, 60.18]);
    expect(marker.props.anchor).toBe('center');
    expect(dotColor(getByTestId('air_quality_dot'))).toBe('#F8E71C');
    expect(
      getByLabelText('Helsinki Kallio 2, Air quality index: Satisfactory')
    ).toBeTruthy();
    expect(queryByTestId('air_quality_callout')).toBeNull();
  });

  it('shows missing data in grey', () => {
    const { getByTestId } = render(
      <Provider store={createStore() as any}>
        <AirQualityMarker
          name="Utö"
          coordinate={[21.37, 59.78]}
          value={null}
          library="maplibre"
        />
      </Provider>
    );

    expect(dotColor(getByTestId('air_quality_dot'))).toBe('#CCCCCC');
  });

  it('toggles the callout through the selected callout state', () => {
    const { getByRole } = render(
      <Provider store={createStore() as any}>
        <AirQualityMarker
          name="Utö"
          coordinate={[21.37, 59.78]}
          value={4}
          library="maplibre"
        />
      </Provider>
    );

    fireEvent.press(getByRole('button'));
    expect(mockUpdateSelectedCallout).toHaveBeenCalledWith('Utö');
  });

  it('tells the map that a tap started on the marker', () => {
    const { getByRole } = render(
      <Provider store={createStore() as any}>
        <AirQualityMarker
          name="Utö"
          coordinate={[21.37, 59.78]}
          value={4}
          library="maplibre"
        />
      </Provider>
    );

    consumeMarkerPress();
    fireEvent(getByRole('button'), 'pressIn');
    expect(consumeMarkerPress()).toBe(true);
  });

  it('draws the open maplibre callout as a separate marker above the dot', () => {
    const { getAllByTestId, getByTestId } = render(
      <Provider store={createStore('Utö') as any}>
        <AirQualityMarker
          name="Utö"
          coordinate={[21.37, 59.78]}
          value={4}
          library="maplibre"
        />
      </Provider>
    );

    const [dotMarker, calloutMarker] = getAllByTestId('ml-marker');
    expect(dotMarker.props.anchor).toBe('center');
    expect(calloutMarker.props.anchor).toBe('bottom');
    // The callout is stacked above every dot, worse classes above better ones.
    // The selected dot is raised with its callout.
    expect(dotMarker.props.style.zIndex).toBeGreaterThan(5);
    expect(calloutMarker.props.style.zIndex).toBeGreaterThan(5);
    expect(calloutMarker.props.lngLat).toEqual([21.37, 59.78]);
    expect(calloutMarker.props.offset[1]).toBeLessThan(0);
    expect(getByTestId('air_quality_callout')).toBeTruthy();
  });

  it('shows station name and class in the open callout', () => {
    const { getByTestId, getByText } = render(
      <Provider store={createStore('Utö') as any}>
        <AirQualityMarker
          name="Utö"
          coordinate={[21.37, 59.78]}
          value={4}
          library="react-native-maps"
        />
      </Provider>
    );

    expect(getByTestId('air_quality_callout')).toBeTruthy();
    expect(getByText('Utö')).toBeTruthy();
    expect(getByText('Poor')).toBeTruthy();
  });

  it('draws a react-native-maps marker above better classes and closes on press', () => {
    const { getByTestId } = render(
      <Provider store={createStore('Utö') as any}>
        <AirQualityMarker
          name="Utö"
          coordinate={[21.37, 59.78]}
          value={4}
          library="react-native-maps"
        />
      </Provider>
    );

    const marker = getByTestId('rn-marker');
    expect(marker.props.coordinate).toEqual({
      longitude: 21.37,
      latitude: 59.78,
    });
    // Open callout is raised above all other markers.
    expect(marker.props.zIndex).toBeGreaterThan(5);

    marker.props.onPress();
    expect(mockUpdateSelectedCallout).toHaveBeenCalledWith(undefined);
  });

  describe('particle concentrations', () => {
    const details = [
      { parameter: 'PM10_PT1H_avg', value: 7 },
      { parameter: 'PM25_PT1H_avg', value: null },
    ];

    it('lists air quality, PM10 and PM2.5 with class colours in the open callout', () => {
      const { getByTestId } = render(
        <Provider store={createStore('Kallio') as any}>
          <AirQualityMarker
            name="Kallio"
            coordinate={[24.95, 60.18]}
            value={2}
            details={[
              { parameter: 'PM10_PT1H_avg', value: 7 },
              { parameter: 'PM25_PT1H_avg', value: 30 },
            ]}
            library="maplibre"
          />
        </Provider>
      );

      const index = within(getByTestId('air_quality_detail_index'));
      expect(index.getByText('Air quality')).toBeTruthy();
      expect(index.getByText('Satisfactory')).toBeTruthy();
      expect(dotColor(getByTestId('air_quality_detail_index_color'))).toBe(
        '#F8E71C'
      );

      const pm10 = within(getByTestId('air_quality_detail_PM10_PT1H_avg'));
      expect(pm10.getByText('Inhalable particles')).toBeTruthy();
      expect(pm10.getByText('7 µg/m³')).toBeTruthy();
      expect(
        dotColor(getByTestId('air_quality_detail_PM10_PT1H_avg_color'))
      ).toBe('#7CD420');

      const pm25 = within(getByTestId('air_quality_detail_PM25_PT1H_avg'));
      expect(pm25.getByText('Fine particles')).toBeTruthy();
      expect(pm25.getByText('30 µg/m³')).toBeTruthy();
      expect(
        dotColor(getByTestId('air_quality_detail_PM25_PT1H_avg_color'))
      ).toBe('#FFA600');
    });

    it('shows missing particle values as a dash with a grey dot', () => {
      const { getByTestId } = render(
        <Provider store={createStore('Kallio') as any}>
          <AirQualityMarker
            name="Kallio"
            coordinate={[24.95, 60.18]}
            value={2}
            details={details}
            library="maplibre"
          />
        </Provider>
      );

      const pm25 = within(getByTestId('air_quality_detail_PM25_PT1H_avg'));
      expect(pm25.getByText('–')).toBeTruthy();
      expect(
        dotColor(getByTestId('air_quality_detail_PM25_PT1H_avg_color'))
      ).toBe('#CCCCCC');
    });

    it('reads all values in the accessibility label', () => {
      const { getAllByLabelText } = render(
        <Provider store={createStore() as any}>
          <AirQualityMarker
            name="Kallio"
            coordinate={[24.95, 60.18]}
            value={2}
            details={details}
            library="maplibre"
          />
        </Provider>
      );

      expect(
        getAllByLabelText(
          'Kallio, Air quality index: Satisfactory, ' +
            'Inhalable particles PM10: 7 micrograms per cubic metre, Good, ' +
            'Fine particles PM2.5: Data missing'
        ).length
      ).toBeGreaterThan(0);
    });

    it('does not list particles when the callout is closed', () => {
      const { queryByTestId } = render(
        <Provider store={createStore() as any}>
          <AirQualityMarker
            name="Kallio"
            coordinate={[24.95, 60.18]}
            value={2}
            details={details}
            library="react-native-maps"
          />
        </Provider>
      );

      expect(queryByTestId('air_quality_detail_PM10_PT1H_avg')).toBeNull();
    });
  });

  describe('selected station', () => {
    const renderMarker = (selectedCallout?: string) =>
      render(
        <Provider store={createStore(selectedCallout) as any}>
          <AirQualityMarker
            name="Utö"
            coordinate={[21.37, 59.78]}
            value={1}
            library="maplibre"
          />
        </Provider>
      );

    it('draws a black border around the selected dot in light theme', () => {
      const { getByTestId } = renderMarker('Utö');
      const style = StyleSheet.flatten(
        getByTestId('air_quality_dot').props.style
      );
      expect(style.borderColor).toBe('#000000');
      expect(style.borderWidth).toBe(3);
    });

    it('draws a white border around the selected dot in dark theme', () => {
      mockDark = true;
      try {
        const { getByTestId } = renderMarker('Utö');
        const style = StyleSheet.flatten(
          getByTestId('air_quality_dot').props.style
        );
        expect(style.borderColor).toBe('#FFFFFF');
      } finally {
        mockDark = false;
      }
    });

    it('draws a thin black border around other dots', () => {
      const { getByTestId } = renderMarker('Kallio');
      const style = StyleSheet.flatten(
        getByTestId('air_quality_dot').props.style
      );
      expect(style.borderColor).toBe('#000000');
      expect(style.borderWidth).toBe(1);
      expect(getByTestId('ml-marker').props.style.zIndex).toBe(1);
    });

    it('draws a black border around other dots in dark theme', () => {
      mockDark = true;
      try {
        const { getByTestId } = renderMarker('Kallio');
        const style = StyleSheet.flatten(
          getByTestId('air_quality_dot').props.style
        );
        expect(style.borderColor).toBe('#000000');
        expect(style.borderWidth).toBe(1);
      } finally {
        mockDark = false;
      }
    });
  });
});
