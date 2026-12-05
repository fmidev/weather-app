import React from 'react';
import { AppState, AppStateStatus, ScrollView } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import moment from 'moment';

import TimeSlider from '../../src/components/map/ui/TimeSlider';

const mockSelectSliderTime = jest.fn((state: any) => state.mock.sliderTime);
const mockSelectActiveOverlay = jest.fn((state: any) => state.mock.activeOverlayId);
const mockSelectOverlay = jest.fn((state: any) => state.mock.overlay);
const mockSelectAnimationSpeed = jest.fn((state: any) => state.mock.animationSpeed);
const mockSelectClockType = jest.fn((state: any) => state.mock.clockType);
const mockUpdateSliderTime = jest.fn((time: number) => ({
  type: 'MAP/UPDATE_SLIDER_TIME',
  payload: time,
}));
const mockGetSliderMinUnix = jest.fn();
const mockGetSliderMaxUnix = jest.fn();
const mockGetSliderStepSeconds = jest.fn();
const mockGetSliderStepOffsetSeconds = jest.fn();
const mockTrackMatomoEvent = jest.fn();
const mockHapticTrigger = jest.fn();
const mockUseIsFocused = jest.fn();

jest.mock('@store/map/selectors', () => ({
  selectSliderTime: (state: any) => mockSelectSliderTime(state),
  selectActiveOverlay: (state: any) => mockSelectActiveOverlay(state),
  selectOverlay: (state: any) => mockSelectOverlay(state),
  selectAnimationSpeed: (state: any) => mockSelectAnimationSpeed(state),
}));

jest.mock('@store/settings/selectors', () => ({
  selectClockType: (state: any) => mockSelectClockType(state),
}));

jest.mock('@store/map/actions', () => ({
  updateSliderTime: (time: number) => mockUpdateSliderTime(time),
}));

jest.mock('@utils/map', () => ({
  getSliderMinUnix: (...args: any[]) => mockGetSliderMinUnix(...args),
  getSliderMaxUnix: (...args: any[]) => mockGetSliderMaxUnix(...args),
  getSliderStepSeconds: (...args: any[]) => mockGetSliderStepSeconds(...args),
  getSliderStepOffsetSeconds: (...args: any[]) =>
    mockGetSliderStepOffsetSeconds(...args),
  floorToSliderStep: (unix: number, step: number, offset = 0) =>
    Math.floor((unix - offset) / step) * step + offset,
}));

jest.mock('@utils/matomo', () => ({
  trackMatomoEvent: (...args: any[]) => mockTrackMatomoEvent(...args),
}));

jest.mock('react-native-haptic-feedback', () => ({
  trigger: (...args: any[]) => mockHapticTrigger(...args),
}));

jest.mock('@react-navigation/native', () => ({
  useTheme: () => ({
    dark: false,
    colors: {
      mapButtonBackground: '#ffffff',
      mapButtonBorder: '#cccccc',
      shadow: '#000000',
      border: '#d9d9d9',
      text: '#111111',
      hourListText: '#333333',
      primary: '#0062cc',
      timeSliderObservationText: '#555555',
      timeSliderTick: '#999999',
    },
  }),
  useIsFocused: () => mockUseIsFocused(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        'map:playButton': 'Play',
        'map:pauseButton': 'Pause',
        'map:playButtonAccessibilityHint': 'Start animation',
        'map:pauseButtonAccessibilityHint': 'Pause animation',
        'map:timeSlider:forecast': 'Forecast',
        'map:timeSlider:observation': 'Observation',
      };
      return translations[key] ?? key;
    },
    i18n: {
      language: 'en',
    },
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({
    left: 4,
    right: 6,
    bottom: 0,
    top: 0,
  }),
}));

jest.mock('react-native-linear-gradient', () => 'LinearGradient');

jest.mock('../../src/components/map/ui/SliderStep', () => ({
  __esModule: true,
  default: ({ item }: any) => {
    const { Text: MockText } = require('react-native');
    return <MockText testID={`slider-step-${item}`}>{item}</MockText>;
  },
}));

jest.mock('@assets/Icon', () => ({
  __esModule: true,
  default: ({ name }: any) => {
    const { Text: MockText } = require('react-native');
    return <MockText testID={`icon-${name}`}>{name}</MockText>;
  },
}));

const createStore = (state: any) => ({
  getState: () => state,
  dispatch: jest.fn(),
  subscribe: () => () => {},
});

describe('TimeSlider', () => {
  let appStateChangeHandler: ((nextAppState: AppStateStatus) => void) | undefined;
  let removeAppStateSubscription: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(1710000000 * 1000));
    jest.clearAllMocks();
    removeAppStateSubscription = jest.fn();
    appStateChangeHandler = undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(
      (_event, handler) => {
        appStateChangeHandler = handler;
        return { remove: removeAppStateSubscription } as any;
      }
    );
    mockUseIsFocused.mockReturnValue(true);
    mockGetSliderMinUnix.mockReturnValue(1710000000);
    mockGetSliderMaxUnix.mockReturnValue(1710007200);
    mockGetSliderStepSeconds.mockReturnValue(3600);
    mockGetSliderStepOffsetSeconds.mockReturnValue(0);
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders steps and current observation label', () => {
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 1710000000,
        overlay: {
          step: 60,
          observation: { end: '2024-03-09T16:00:00Z' },
        },
        clockType: 24,
        animationSpeed: 50,
      },
    });

    const { getByText, getByTestId } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );

    const expectedTime = moment
      .unix(1710000000)
      .locale('en')
      .format('ddd HH:mm');

    expect(getByTestId('slider-step-1710000000')).toBeTruthy();
    expect(getByTestId('slider-step-1710003600')).toBeTruthy();
    expect(getByTestId('slider-step-1710007200')).toBeTruthy();
    expect(getByText(expectedTime)).toBeTruthy();
    expect(getByText('Observation')).toBeTruthy();
  });

  it('shows activity indicator when slider time is zero', () => {
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 0,
        overlay: {
          step: 60,
          observation: { end: '2024-03-09T16:00:00Z' },
        },
        clockType: 24,
        animationSpeed: 50,
      },
    });

    const { UNSAFE_getByType: unsafeGetByType } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );

    expect(unsafeGetByType(require('react-native').ActivityIndicator)).toBeTruthy();
  });

  it('starts animation and tracks play event from play button', () => {
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 1710000000,
        overlay: {
          step: 60,
          observation: { end: '2024-03-09T16:00:00Z' },
        },
        clockType: 24,
        animationSpeed: 50,
      },
    });

    const { getByA11yLabel } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );

    fireEvent.press(getByA11yLabel('Play'));

    expect(mockTrackMatomoEvent).toHaveBeenCalledWith(
      'User action',
      'Map',
      'Animation - START'
    );
  });

  it('pauses animation when app goes to background', () => {
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 1710000000,
        overlay: {
          step: 60,
          observation: { end: '2024-03-09T16:00:00Z' },
        },
        clockType: 24,
        animationSpeed: 50,
      },
    });

    const { getByA11yLabel } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );

    fireEvent.press(getByA11yLabel('Play'));
    expect(getByA11yLabel('Pause')).toBeTruthy();

    act(() => {
      appStateChangeHandler?.('background');
    });

    expect(getByA11yLabel('Play')).toBeTruthy();
  });

  it('selects the first tick when it matches the current time and triggers haptics after layout', () => {
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 1710000000,
        overlay: {
          step: 60,
          observation: { end: '2024-03-09T16:00:00Z' },
        },
        clockType: 24,
        animationSpeed: 50,
      },
    });

    const { UNSAFE_getByType: unsafeGetByType } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );

    const scrollView = unsafeGetByType(ScrollView);

    act(() => {
      fireEvent(scrollView, 'layout');
    });

    expect(mockUpdateSliderTime).toHaveBeenCalledWith(1710000000);
    expect(store.dispatch).toHaveBeenCalledWith({
      type: 'MAP/UPDATE_SLIDER_TIME',
      payload: 1710000000,
    });
    expect(mockHapticTrigger).toHaveBeenCalled();
  });

  it.each([
    {
      scenario: 'selects the latest daily observation when today is unavailable',
      start: '2026-11-27T06:00:00Z',
      end: '2026-12-03T06:00:00Z',
      now: '2026-12-04T07:30:00Z',
      step: 24 * 60,
      offset: 6 * 3600,
      expectedIndex: 6,
    },
    {
      scenario: 'selects the latest hourly observation when observations are delayed',
      start: '2026-12-04T03:00:00Z',
      end: '2026-12-04T05:00:00Z',
      now: '2026-12-04T07:30:00Z',
      step: 60,
      offset: 0,
      expectedIndex: 2,
    },
    {
      scenario: 'selects the rounded current time when later ticks are available',
      start: '2026-12-04T06:00:00Z',
      end: '2026-12-04T08:00:00Z',
      now: '2026-12-04T07:30:00Z',
      step: 60,
      offset: 0,
      expectedIndex: 1,
    },
  ])('$scenario', ({ start, end, now, step, offset, expectedIndex }) => {
    jest.setSystemTime(new Date(now));
    mockGetSliderMinUnix.mockReturnValue(Date.parse(start) / 1000);
    mockGetSliderMaxUnix.mockReturnValue(Date.parse(end) / 1000);
    mockGetSliderStepSeconds.mockReturnValue(step * 60);
    mockGetSliderStepOffsetSeconds.mockReturnValue(offset);
    const scrollTo = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => {});
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 0,
        overlay: { step, observation: { start, end } },
        clockType: 24,
        animationSpeed: 50,
      },
    });
    const { UNSAFE_getByType: unsafeGetByType } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );
    const scrollView = unsafeGetByType(ScrollView);
    const { width } = require('react-native').Dimensions.get('window');
    const x = expectedIndex * 4 * Math.round(width / 400) * 15;

    fireEvent(scrollView, 'layout');

    expect(scrollTo).toHaveBeenCalledWith({ x, animated: false });
    // Native scrolling reports the new position through onScroll.
    fireEvent(scrollView, 'scroll', {
      nativeEvent: { contentOffset: { x } },
    });

    expect(store.dispatch).toHaveBeenLastCalledWith({
      type: 'MAP/UPDATE_SLIDER_TIME',
      payload: Date.parse(start) / 1000 + expectedIndex * step * 60,
    });
  });

  it('wraps the animation to the start when iOS clamps the scroll offset', () => {
    const store = createStore({
      mock: {
        activeOverlayId: 1,
        sliderTime: 1710000000,
        overlay: {
          step: 60,
          observation: { end: '2024-03-09T16:00:00Z' },
        },
        clockType: 24,
        animationSpeed: 50,
      },
    });

    const { UNSAFE_getByType: unsafeGetByType, getByA11yLabel } = render(
      <Provider store={store as any}>
        <TimeSlider />
      </Provider>
    );

    const { width } = require('react-native').Dimensions.get('window');
    const stepWidth = 4 * Math.round(width / 400) * 15;
    const lastIndex = 2;
    // iOS clamps scrollTo to the content end, a little past the last tick,
    // and reports that offset through onMomentumScrollEnd.
    const clampedX = lastIndex * stepWidth + 20;
    const scrollView = unsafeGetByType(ScrollView);

    act(() => {
      fireEvent(scrollView, 'layout');
      fireEvent(scrollView, 'scroll', {
        nativeEvent: { contentOffset: { x: lastIndex * stepWidth } },
      });
    });
    expect(mockUpdateSliderTime).toHaveBeenLastCalledWith(1710007200);

    fireEvent.press(getByA11yLabel('Play'));
    mockUpdateSliderTime.mockClear();

    for (let i = 0; i < 40; i += 1) {
      act(() => {
        jest.advanceTimersByTime(50);
      });
      act(() => {
        fireEvent(scrollView, 'momentumScrollEnd', {
          nativeEvent: { contentOffset: { x: clampedX } },
        });
      });
    }

    expect(mockUpdateSliderTime).toHaveBeenCalledWith(1710000000);
  });
});
