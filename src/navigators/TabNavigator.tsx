import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import {
  Appearance,
  Platform,
  StyleSheet,
  StatusBar,
  StyleProp,
  ViewStyle,
  AppState,
} from 'react-native';
import { connect, ConnectedProps, useStore } from 'react-redux';
import {
  CommonActions,
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { HeaderBackButton } from '@react-navigation/elements';
import {
  StackHeaderLeftProps,
  StackHeaderProps,
  StackNavigationOptions,
  StackNavigationProp,
} from '@react-navigation/stack';
import type { NavigationState, Route } from '@react-navigation/routers';
import BottomSheet, {
  type BottomSheetRef,
} from '@components/common/BottomSheet';

import { useTranslation } from 'react-i18next';
import { LaunchArguments } from 'react-native-launch-arguments';

import MapStackScreen from './stacks/MapStackScreen';
import WeatherStackScreen from './stacks/WeatherStackScreen';
import WarningsStackScreen from './stacks/WarningsStackScreen';
import OthersStackScreen from './stacks/OthersStackScreen';
import SetupStackScreen from './stacks/SetupStackScreen';
import type { MapStackParamList, WeatherStackParamList } from './stacks/types';

import SearchInfoBottomSheet from '@components/search/SearchInfoBottomSheet';

import Icon from '@components/common/ScalableIcon';
import AccessibleTouchableOpacity from '@components/common/AccessibleTouchableOpacity';
import HeaderButton from '@components/common/HeaderButton';
import CommonHeaderTitle from '@components/common/CommonHeaderTitle';
import AnnouncementsHeader from '@components/announcements/AnnouncementsHeader';

import { State } from '@store/types';
import { selectTheme } from '@store/settings/selectors';
import {
  useIsPlatformDetectionComplete,
  useIsRunningOnMac,
} from '@components/common/MacContentSizeContext';
import { setCurrentLocation as setCurrentLocationAction } from '@store/location/actions';
import { setAnimateToArea as setAnimateToAreaAction } from '@store/map/actions';
import { fetchAnnouncements as fetchAnnouncementsAction } from '@store/announcements/actions';
import { getGeolocation } from '@utils/helpers';
import { usesVerticalBarLayout } from '@utils/hooks';
import {
  PRIMARY_BLUE,
  WHITE,
  GRAY_1,
  TRANSPARENT,
  SHADOW_DARK,
  SHADOW_LIGHT,
} from '@assets/colors';
import {
  selectInitialTab,
  selectDidLaunchApp,
  selectTermsOfUseAccepted,
} from '@store/navigation/selectors';
import { setNavigationTab as setNavigationTabAction } from '@store/navigation/actions';
import { NavigationTabValues, NavigationTab } from '@store/navigation/types';
import ErrorComponent from '@components/common/ErrorComponent';

import { Config } from '@config';
import { lightTheme, darkTheme } from '../assets/themes';
import { TabParamList, LaunchArgs } from './types';
import WarningsTabIcon from './WarningsTabIcon';
import { sendMatomoEvents, trackMatomoEvent } from '@utils/matomo';
import { setNavigationBarTheme } from '@utils/navigationBar';
import HeaderBackImage from '@components/common/HeaderBackImage';
import HeaderTitle from '@components/common/HeaderTitle';
import packageJSON from '../../package.json';
import { MEDIUM_FONT, BOLD_FONT } from '@assets/constants';

// Avoid the iOS pointer hover effect changing Fabric's native child indices.
const renderSearchBackButton = (props: StackHeaderLeftProps) => (
  <HeaderBackButton {...props} style={[props.style, styles.searchBackButton]} />
);

const mapStateToProps = (state: State) => ({
  initialTab: selectInitialTab(state),
  theme: selectTheme(state),
  didLaunchApp: selectDidLaunchApp(state),
  termsOfUseAccepted: selectTermsOfUseAccepted(state),
});

const mapDispatchToProps = {
  setCurrentLocation: setCurrentLocationAction,
  setAnimateToArea: setAnimateToAreaAction,
  setNavigationTab: setNavigationTabAction,
  fetchAnnouncements: fetchAnnouncementsAction,
};

const connector = connect(mapStateToProps, mapDispatchToProps);

type PropsFromRedux = ConnectedProps<typeof connector>;

type Props = PropsFromRedux & {};

const Tab = createBottomTabNavigator<TabParamList>();

const Navigator: React.FC<Props> = ({
  setCurrentLocation,
  setAnimateToArea,
  setNavigationTab,
  theme,
  initialTab,
  didLaunchApp,
  termsOfUseAccepted,
  fetchAnnouncements,
}) => {
  const isRunningOnMac = useIsRunningOnMac();
  const { bottom } = useSafeAreaInsets();
  const verticalBarLayout = usesVerticalBarLayout();
  const store = useStore<State>();
  const isPlatformDetectionComplete = useIsPlatformDetectionComplete();
  const { t, ready, i18n } = useTranslation(['navigation', 'setUp'], {
    useSuspense: false,
  });
  const searchInfoSheetRef = useRef<BottomSheetRef>(null);
  const navigationRef = useNavigationContainerRef();
  const [navReady, setNavReady] = React.useState(false);
  const [currentRoute, setCurrentRoute] = React.useState<Route<string> | null>(
    null
  );
  const appState = useRef(AppState.currentState);
  const isDark = (currentTheme: string | undefined): boolean =>
    currentTheme === 'dark' ||
    ((!currentTheme || currentTheme === 'automatic') &&
      Appearance.getColorScheme() === 'dark');

  const warningsEnabled = Config.get('warnings').enabled;
  const onboardingWizardEnabled = Config.get('onboardingWizard').enabled;
  const weatherLayout = Config.get('weather').layout;
  const [useDarkTheme, setUseDarkTheme] = useState<boolean>(isDark(theme));
  const [didChangeLanguage, setDidChangeLanguage] = useState<boolean>(false);
  const [warningsSeverity, setWarningsSeverity] = useState<number>(0);

  const launchArgs = LaunchArguments.value<LaunchArgs>();

  const handleState = React.useCallback(() => {
    const r = navigationRef.getCurrentRoute();
    setCurrentRoute(r ?? null);
  }, [navigationRef]);

  const handleLanguageChanged = useCallback(() => {
    setDidChangeLanguage(true);
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const navigationTabChanged = useCallback(
    (state: NavigationState | undefined) => {
      const r = navigationRef.getCurrentRoute();
      setCurrentRoute(r ?? null);
      const navigationTab = state?.routeNames[state?.index] as NavigationTab;
      if (Number.isInteger(NavigationTabValues[navigationTab])) {
        setNavigationTab(navigationTab);
      }
    },
    [navigationRef, setNavigationTab]
  );

  const closeSearchInfoSheet = useCallback(() => {
    searchInfoSheetRef.current?.close();
  }, []);

  useEffect(() => {
    i18n.on('languageChanged', handleLanguageChanged);
    return () => {
      i18n.off('languageChanged', handleLanguageChanged);
    };
  }, [handleLanguageChanged, i18n]);

  useEffect(() => {
    if (didLaunchApp && !didChangeLanguage && isPlatformDetectionComplete) {
      trackMatomoEvent('Init', 'Geolocation', 'Launch app');
      if (isRunningOnMac) {
        trackMatomoEvent(
          'Init',
          'Platform',
          'MacOS' + ' - ' + packageJSON.version
        );
      } else {
        trackMatomoEvent(
          'Init',
          'Platform',
          Platform.OS + ' - ' + packageJSON.version
        );
      }
      getGeolocation(
        setCurrentLocation,
        t,
        true,
        () => store.getState().location.current
      );
      fetchAnnouncements();
    }
  }, [
    didLaunchApp,
    store,
    setCurrentLocation,
    t,
    didChangeLanguage,
    fetchAnnouncements,
    isRunningOnMac,
    isPlatformDetectionComplete,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (appState.current?.match(/active/) && nextAppState === 'background') {
        // Make sure that events are sent before app goes to background
        sendMatomoEvents();
      }

      appState.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    // Listen to system theme changes
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      if (theme === 'automatic') {
        setUseDarkTheme(isDark(colorScheme || undefined));
      }
    });

    return () => subscription.remove();
  }, [theme]);

  useEffect(() => {
    // Update theme when changed in settings
    const colorScheme = Appearance.getColorScheme();
    if (theme === 'automatic') {
      setUseDarkTheme(isDark(colorScheme || undefined));
    } else {
      setUseDarkTheme(isDark(theme));
    }
  }, [theme]);

  useEffect(() => {
    setNavigationBarTheme(useDarkTheme);
  }, [useDarkTheme]);

  const CommonHeaderOptions: StackNavigationOptions = useMemo(
    () => ({
      headerBackTestID: 'header-back',
      headerTintColor: useDarkTheme ? WHITE : PRIMARY_BLUE,
      headerTitleStyle: {
        fontFamily: BOLD_FONT,
      },
      headerStyle: {
        ...styles.header,
        shadowColor:
          useDarkTheme || Platform.OS === 'android'
            ? SHADOW_DARK
            : SHADOW_LIGHT,
      },
      headerTitleAlign: 'center',
      headerBackImage: HeaderBackImage,
      headerBackTitle: '',
      headerBackAccessibilityLabel: t('navigation:backAccessibilityLabel'),
    }),
    [useDarkTheme, t]
  );

  const LocationHeaderOptions = useMemo(
    () =>
      ({
        navigation,
        centerMap = false,
      }: {
        navigation: StackNavigationProp<
          MapStackParamList | WeatherStackParamList
        >;
        centerMap?: boolean;
      }) => ({
        ...CommonHeaderOptions,
        // eslint-disable-next-line react/no-unstable-nested-components
        headerLeft: () => (
          <HeaderButton
            accessibilityLabel={t('navigation:locate')}
            accessibilityHint={t('navigation:locateAccessibilityLabel')}
            icon="locate"
            onPress={() => {
              trackMatomoEvent('User action', 'Map', 'Geolocation');
              getGeolocation(
                (location, isGeolocation) => {
                  setCurrentLocation(location, isGeolocation);
                  if (centerMap) setAnimateToArea(true);
                },
                t,
                undefined,
                () => store.getState().location.current
              );
            }}
          />
        ),
        // eslint-disable-next-line react/no-unstable-nested-components
        headerTitle: () => (
          <CommonHeaderTitle
            onPress={() => {
              trackMatomoEvent('User action', 'Map', 'Open search - location');
              navigation.navigate('Search');
            }}
          />
        ),
        // eslint-disable-next-line react/no-unstable-nested-components
        headerRight: () => (
          <HeaderButton
            testID="search_header_button"
            accessibilityLabel={t('navigation:search')}
            accessibilityHint={t('navigation:searchAccessibilityLabel')}
            icon="search"
            onPress={() => {
              trackMatomoEvent('User action', 'Map', 'Open search - button');
              navigation.navigate('Search');
            }}
            right
          />
        ),
      }),
    [CommonHeaderOptions, setCurrentLocation, setAnimateToArea, t, store]
  );

  const SearchScreenOptions = useMemo(
    () => ({
      ...CommonHeaderOptions,
      path: 'search',
      headerBackTitleVisible: false,
      headerLeft: Platform.OS === 'ios' ? renderSearchBackButton : undefined,
      // eslint-disable-next-line react/no-unstable-nested-components
      headerTitle: () => (
        <HeaderTitle title={t('navigation:search')} isDark={useDarkTheme} />
      ),
      // eslint-disable-next-line react/no-unstable-nested-components
      headerRight: () => (
        <HeaderButton
          testID="search_header_info_button"
          accessibilityLabel="info"
          accessibilityHint={t('navigation:searchInfoAccessibilityHint')}
          icon="info"
          onPress={() => {
            trackMatomoEvent(
              'User action',
              'Search',
              'Open search info bottomsheet'
            );
            searchInfoSheetRef.current?.open();
          }}
        />
      ),
    }),
    [CommonHeaderOptions, t, useDarkTheme]
  );

  /** Navigates back to initial route on blur */
  const stackScreenListener = useMemo(
    () =>
      ({ navigation }: { navigation: any }) => ({
        blur: () => {
          navigation.popToTop();
        },
      }),
    []
  );

  const mapScreenOptions = useMemo(
    () => ({
      ...LocationHeaderOptions({
        navigation: navigationRef as any,
        centerMap: true,
      }),
      // eslint-disable-next-line react/no-unstable-nested-components
      header: (props: StackHeaderProps) => <AnnouncementsHeader {...props} />,
    }),
    [LocationHeaderOptions, navigationRef]
  );

  const nativeLocationHeaderItems = useCallback(
    (
      screen: 'Map' | 'Weather' | 'Warnings'
    ): NonNullable<NativeStackNavigationOptions['unstable_headerRightItems']> =>
      () => [
        {
          type: 'button',
          label: t('navigation:locate'),
          accessibilityLabel: t('navigation:locate'),
          accessibilityHint: t('navigation:locateAccessibilityLabel'),
          icon: { type: 'sfSymbol', name: 'dot.scope' },
          onPress: () => {
            trackMatomoEvent('User action', screen, 'Geolocation');
            getGeolocation(
              setCurrentLocation,
              t,
              undefined,
              () => store.getState().location.current
            );
          },
        },
        {
          type: 'button',
          label: t('navigation:search'),
          accessibilityLabel: t('navigation:search'),
          accessibilityHint: t('navigation:searchAccessibilityLabel'),
          icon: { type: 'sfSymbol', name: 'magnifyingglass' },
          onPress: () => {
            trackMatomoEvent('User action', screen, 'Open search - button');
            navigationRef.dispatch(CommonActions.navigate('Search'));
          },
        },
      ],
    [navigationRef, setCurrentLocation, t, store]
  );

  const nativeMapOptions = useMemo<NativeStackNavigationOptions>(
    () => ({
      headerShown: true,
      headerTitle: LocationHeaderOptions({ navigation: navigationRef as any })
        .headerTitle,
      headerTintColor: useDarkTheme ? WHITE : PRIMARY_BLUE,
      unstable_headerLeftItems: (props) =>
        nativeLocationHeaderItems('Map')(props).slice(
          0,
          verticalBarLayout ? 2 : 1
        ),
      unstable_headerRightItems: verticalBarLayout
        ? undefined
        : (props) => nativeLocationHeaderItems('Map')(props).slice(1),
    }),
    [
      LocationHeaderOptions,
      navigationRef,
      nativeLocationHeaderItems,
      useDarkTheme,
      verticalBarLayout,
    ]
  );

  const weatherScreenOptions = useMemo(
    () =>
      weatherLayout === 'vertical'
        ? { headerShown: false }
        : LocationHeaderOptions({ navigation: navigationRef as any }),
    [LocationHeaderOptions, navigationRef, weatherLayout]
  );

  const nativeWeatherOptions = useMemo<NativeStackNavigationOptions>(
    () => ({
      headerShown: weatherLayout !== 'vertical' || verticalBarLayout,
      headerTransparent: weatherLayout === 'vertical',
      title: weatherLayout === 'vertical' ? '' : t('navigation:weather'),
      headerTitle:
        weatherLayout === 'vertical'
          ? undefined
          : LocationHeaderOptions({ navigation: navigationRef as any })
              .headerTitle,
      headerTintColor: useDarkTheme ? WHITE : PRIMARY_BLUE,
      unstable_headerLeftItems:
        !verticalBarLayout && weatherLayout !== 'vertical'
          ? (props) => nativeLocationHeaderItems('Weather')(props).slice(0, 1)
          : undefined,
      unstable_headerRightItems:
        weatherLayout !== 'vertical' || verticalBarLayout
          ? (props) =>
              nativeLocationHeaderItems('Weather')(props).slice(
                verticalBarLayout ? 0 : 1
              )
          : undefined,
    }),
    [
      LocationHeaderOptions,
      navigationRef,
      nativeLocationHeaderItems,
      t,
      useDarkTheme,
      verticalBarLayout,
      weatherLayout,
    ]
  );

  const nativeSearchOptions = useMemo<NativeStackNavigationOptions>(
    () => ({
      title: t('navigation:search'),
      headerTintColor: useDarkTheme ? WHITE : PRIMARY_BLUE,
      headerTitleStyle: { fontFamily: BOLD_FONT },
      headerBackButtonDisplayMode: 'minimal',
      unstable_headerRightItems: () => [
        {
          type: 'button',
          label: t('navigation:searchInfoAccessibilityHint'),
          accessibilityLabel: t('navigation:searchInfoAccessibilityHint'),
          icon: { type: 'sfSymbol', name: 'info.circle' },
          onPress: () => {
            trackMatomoEvent(
              'User action',
              'Search',
              'Open search info bottomsheet'
            );
            searchInfoSheetRef.current?.open();
          },
        },
      ],
    }),
    [t, useDarkTheme]
  );

  const warningsScreenOptions = useMemo(
    () => ({
      ...LocationHeaderOptions({ navigation: navigationRef as any }),
      // eslint-disable-next-line react/no-unstable-nested-components
      header: (props: StackHeaderProps) => <AnnouncementsHeader {...props} />,
    }),
    [LocationHeaderOptions, navigationRef]
  );

  const nativeWarningsOptions = useMemo<NativeStackNavigationOptions>(
    () => ({
      headerShown: true,
      headerTitle: LocationHeaderOptions({ navigation: navigationRef as any })
        .headerTitle,
      headerTintColor: useDarkTheme ? WHITE : PRIMARY_BLUE,
      unstable_headerLeftItems: verticalBarLayout
        ? undefined
        : (props) => nativeLocationHeaderItems('Warnings')(props).slice(0, 1),
      unstable_headerRightItems: (props) =>
        nativeLocationHeaderItems('Warnings')(props).slice(
          verticalBarLayout ? 0 : 1
        ),
    }),
    [
      LocationHeaderOptions,
      navigationRef,
      nativeLocationHeaderItems,
      useDarkTheme,
      verticalBarLayout,
    ]
  );

  const tabBarStyle = useMemo(() => {
    if (Platform.OS === 'android' && Platform.Version < 35) {
      // The total height includes React Navigation's bottom safe area padding.
      return { height: 70 + bottom };
    }
    if (isRunningOnMac) return { height: 70 };
    return {};
  }, [bottom, isRunningOnMac]);

  if (!ready || !theme) {
    return null;
  }

  if (
    (!didLaunchApp || !termsOfUseAccepted) &&
    onboardingWizardEnabled &&
    launchArgs?.e2e !== true
  ) {
    return (
      <NavigationContainer theme={useDarkTheme ? darkTheme : lightTheme}>
        <SetupStackScreen
          commonHeaderOptions={CommonHeaderOptions}
          useDarkTheme={useDarkTheme}
        />
      </NavigationContainer>
    );
  }

  const linking = {
    prefixes: ['fmiweather://'],
    config: {
      screens: {
        Weather: {
          screens: {
            Search: 'search',
          },
        },
      },
    },
  };

  return (
    <>
      <StatusBar barStyle={useDarkTheme ? 'light-content' : 'dark-content'} />
      <NavigationContainer
        ref={navigationRef}
        onReady={() => {
          setNavReady(true);
          handleState();
        }}
        onStateChange={navigationTabChanged}
        theme={useDarkTheme ? darkTheme : lightTheme}
        /* @ts-ignore */
        linking={linking}>
        <Tab.Navigator
          initialRouteName={initialTab}
          screenOptions={{
            tabBarHideOnKeyboard: false,
            tabBarActiveTintColor: useDarkTheme
              ? darkTheme.colors.tabBarActive
              : lightTheme.colors.tabBarActive,
            tabBarInactiveTintColor: useDarkTheme
              ? darkTheme.colors.tabBarInactive
              : lightTheme.colors.tabBarInactive,
            tabBarLabelStyle: {
              ...styles.tabText,
              fontSize: isRunningOnMac ? 18 : 14,
            },
            tabBarStyle,
            // eslint-disable-next-line react/no-unstable-nested-components
            tabBarButton: ({ style, accessibilityState, ...rest }) => {
              const activeColor = useDarkTheme
                ? darkTheme.colors.tabBarActive
                : lightTheme.colors.tabBarActive;

              return (
                // @ts-ignore
                <AccessibleTouchableOpacity
                  {...rest}
                  accessibilityRole="tab"
                  accessibilityState={accessibilityState}
                  style={[
                    ...(style as StyleProp<ViewStyle>[]),
                    styles.tabItem,
                    {
                      borderTopColor: accessibilityState?.selected
                        ? activeColor
                        : TRANSPARENT,
                    },
                  ]}
                />
              );
            },
          }}>
          <Tab.Screen
            name="Weather"
            options={{
              tabBarAccessibilityLabel: `${t('navigation:weather')}, 1 ${t(
                'navigation:slash'
              )} 4 `,
              headerShown: false,
              tabBarButtonTestID: 'navigation_weather',
              tabBarLabel: `${t('navigation:weather')}`,
              // eslint-disable-next-line react/no-unstable-nested-components
              tabBarIcon: ({ color, size }) => (
                <Icon
                  name="weather"
                  style={{ color }}
                  width={size}
                  height={size}
                  maxScaleFactor={1.2}
                />
              ),
            }}
            listeners={{
              tabPress: () => {
                trackMatomoEvent('User action', 'Navigation', 'Weather');
              },
            }}>
            {() => (
              <WeatherStackScreen
                weatherOptions={weatherScreenOptions}
                nativeWeatherOptions={nativeWeatherOptions}
                nativeSearchOptions={nativeSearchOptions}
                searchOptions={SearchScreenOptions}
                stackScreenListener={stackScreenListener}
              />
            )}
          </Tab.Screen>
          <Tab.Screen
            name="Map"
            options={{
              tabBarAccessibilityLabel: `${t('navigation:map')}, 2 ${t(
                'navigation:slash'
              )} 4`,
              headerShown: false,
              tabBarButtonTestID: 'navigation_map',
              tabBarLabel: `${t('navigation:map')}`,
              // eslint-disable-next-line react/no-unstable-nested-components
              tabBarIcon: ({ color, size }) => (
                <Icon
                  name="map"
                  style={{ color }}
                  width={size}
                  height={size}
                  maxScaleFactor={1.2}
                />
              ),
            }}
            listeners={{
              tabPress: () => {
                trackMatomoEvent('User action', 'Navigation', 'Map');
              },
            }}>
            {() => (
              <MapStackScreen
                mapOptions={mapScreenOptions}
                nativeMapOptions={nativeMapOptions}
                nativeSearchOptions={nativeSearchOptions}
                searchOptions={SearchScreenOptions}
                stackScreenListener={stackScreenListener}
              />
            )}
          </Tab.Screen>
          {warningsEnabled && (
            <Tab.Screen
              name="Warnings"
              options={{
                tabBarAccessibilityLabel: `${t('navigation:warnings')}, 3 ${t(
                  'navigation:slash'
                )} 4, ${t(
                  warningsSeverity > 0
                    ? 'warnings:hasWarnings'
                    : 'warnings:noWarnings'
                )}`,
                headerShown: false,
                tabBarButtonTestID: 'navigation_warnings',
                tabBarLabel: `${t('navigation:warnings')}`,
                // eslint-disable-next-line react/no-unstable-nested-components
                tabBarIcon: ({ color, size }) => (
                  <WarningsTabIcon
                    color={color}
                    size={size}
                    updateWarningsSeverity={setWarningsSeverity}
                    maxScaleFactor={1.2}
                  />
                ),
              }}
              listeners={{
                tabPress: () => {
                  trackMatomoEvent('User action', 'Navigation', 'Warnings');
                },
              }}>
              {() => (
                <WarningsStackScreen
                  warningsOptions={warningsScreenOptions}
                  nativeWarningsOptions={nativeWarningsOptions}
                  nativeSearchOptions={nativeSearchOptions}
                  searchOptions={SearchScreenOptions}
                  stackScreenListener={stackScreenListener}
                />
              )}
            </Tab.Screen>
          )}
          <Tab.Screen
            name="Others"
            options={{
              tabBarAccessibilityLabel: `${t('navigation:others')}, 4 ${t(
                'navigation:slash'
              )} 4`,
              headerShown: false,
              tabBarButtonTestID: 'navigation_others',
              tabBarLabel: `${t('navigation:others')}`,
              // eslint-disable-next-line react/no-unstable-nested-components
              tabBarIcon: ({ color, size }) => (
                <Icon
                  name="menu"
                  style={{ color }}
                  width={size}
                  height={size}
                  maxScaleFactor={1.2}
                />
              ),
            }}
            listeners={{
              tabPress: () => {
                trackMatomoEvent('User action', 'Navigation', 'Others');
              },
            }}>
            {() => (
              <OthersStackScreen
                commonHeaderOptions={CommonHeaderOptions}
                useDarkTheme={useDarkTheme}
                stackScreenListener={stackScreenListener}
              />
            )}
          </Tab.Screen>
        </Tab.Navigator>
        <BottomSheet
          ref={searchInfoSheetRef}
          height={250}
          backgroundStyle={{
            ...styles.sheetContainer,
            backgroundColor: useDarkTheme
              ? darkTheme.colors.headerBackground
              : lightTheme.colors.headerBackground,
          }}
          handleIndicatorStyle={styles.draggableIcon}>
          <SearchInfoBottomSheet onClose={closeSearchInfoSheet} />
        </BottomSheet>
        <ErrorComponent navReady={navReady} currentRoute={currentRoute} />
      </NavigationContainer>
    </>
  );
};

const styles = StyleSheet.create({
  searchBackButton: {
    cursor: 'auto',
  },
  tabText: {
    fontFamily: MEDIUM_FONT,
    fontSize: 14,
  },
  sheetContainer: {
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  draggableIcon: {
    backgroundColor: GRAY_1,
    width: 65,
  },
  tabItem: {
    borderTopWidth: 3,
  },
  header: {
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowRadius: 4,
    shadowOpacity: 1,
    elevation: 8,
  },
});

export default connector(Navigator);
