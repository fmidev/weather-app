import React from 'react';
import {
  AccessibilityInfo,
  View,
  Text,
  ScrollView,
  DeviceEventEmitter,
  NativeModules,
  Platform,
  findNodeHandle,
} from 'react-native';
import type { LayoutChangeEvent, ViewInstance, ViewProps } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';

import {
  useAccessibilityFocusOnScreenEntry,
  useAccessibilityHintLanguage,
  useAccessibilityLanguage,
  useDragAutoScroll,
  usesVerticalBarLayout,
  useVerticalScrollEdges,
} from '../../src/utils/hooks';

let mockIsFocused = true;

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    const { useEffect } = require('react');
    const isFocused = mockIsFocused;
    // Match the hook's callback dependency and focus/blur cleanup behavior.
    useEffect(() => isFocused ? callback() : undefined, [callback, isFocused]);
  },
}));

const LanguageFixture = () => {
  const accessibilityLanguage = useAccessibilityLanguage();
  return (
    <View
      testID="language-view"
      accessibilityLanguage={accessibilityLanguage}
    />
  );
};

const Fixture = ({ accessibilityHint, onLayout }: ViewProps) => {
  const handleLayout = useAccessibilityHintLanguage(
    accessibilityHint,
    onLayout
  );
  return <View testID="hinted-view" onLayout={handleLayout} />;
};

const originalPlatform = Platform.OS;
const originalModule = NativeModules.AppLanguage;
const layoutEvent = {
  currentTarget: {},
  nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 40 } },
} as LayoutChangeEvent;

describe('useAccessibilityLanguage', () => {
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform });
  });

  it('updates mounted iOS elements when the app language changes', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios' });
    const instance = createInstance();
    await instance.init({
      lng: 'fi',
      fallbackLng: 'en',
      resources: {
        fi: { translation: { title: 'Asetukset' } },
        sv: { translation: { title: 'Inställningar' } },
        en: { translation: { title: 'Settings' } },
      },
    });
    const view = render(
      <I18nextProvider i18n={instance}>
        <LanguageFixture />
      </I18nextProvider>
    );
    expect(view.getByTestId('language-view').props.accessibilityLanguage).toBe(
      'fi-FI'
    );

    for (const [language, expected] of [
      ['sv', 'sv-SE'],
      ['en', 'en-GB'],
      ['fi', 'fi-FI'],
    ]) {
      await act(async () => {
        await instance.changeLanguage(language);
      });
      expect(
        view.getByTestId('language-view').props.accessibilityLanguage
      ).toBe(expected);
    }
  });

  it('preserves an explicitly configured regional locale', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios' });
    const instance = createInstance();
    await instance.init({ lng: 'en-US', fallbackLng: false, resources: {} });
    const view = render(
      <I18nextProvider i18n={instance}>
        <LanguageFixture />
      </I18nextProvider>
    );
    expect(view.getByTestId('language-view').props.accessibilityLanguage).toBe(
      'en-US'
    );
  });

  it('leaves Android pronunciation to the native app language implementation', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    const instance = createInstance();
    await instance.init({ lng: 'fi', resources: {} });
    const view = render(
      <I18nextProvider i18n={instance}>
        <LanguageFixture />
      </I18nextProvider>
    );
    expect(
      view.getByTestId('language-view').props.accessibilityLanguage
    ).toBeUndefined();
  });
});

describe('useAccessibilityHintLanguage', () => {
  const localizeAccessibilityHint = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    NativeModules.AppLanguage = { localizeAccessibilityHint };
    jest.spyOn(require('react-native'), 'findNodeHandle').mockReturnValue(42);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', { value: originalPlatform });
    NativeModules.AppLanguage = originalModule;
  });

  it('localizes the mounted host view and forwards its layout event', () => {
    const onLayout = jest.fn();
    const view = render(
      <Fixture accessibilityHint="Vaihda kieli" onLayout={onLayout} />
    );

    fireEvent(view.getByTestId('hinted-view'), 'layout', layoutEvent);

    expect(findNodeHandle).toHaveBeenCalledWith(layoutEvent.currentTarget);
    expect(localizeAccessibilityHint).toHaveBeenCalledWith(42);
    expect(onLayout).toHaveBeenCalledWith(layoutEvent);
  });

  it('handles a hint added or translated after the initial layout', () => {
    const view = render(<Fixture />);
    fireEvent(view.getByTestId('hinted-view'), 'layout', layoutEvent);
    expect(localizeAccessibilityHint).not.toHaveBeenCalled();

    view.rerender(<Fixture accessibilityHint="Vaihda kieli" />);
    expect(localizeAccessibilityHint).toHaveBeenCalledWith(42);
    localizeAccessibilityHint.mockClear();
    view.rerender(<Fixture accessibilityHint="Ändra språk" />);
    expect(localizeAccessibilityHint).toHaveBeenCalledWith(42);
    localizeAccessibilityHint.mockClear();
    view.rerender(<Fixture />);
    expect(localizeAccessibilityHint).toHaveBeenCalledWith(42);
  });

  it('does not bind an unmounted view before layout', () => {
    render(<Fixture accessibilityHint="Vaihda kieli" />);

    expect(localizeAccessibilityHint).not.toHaveBeenCalled();
  });

  it('keeps the iOS layout handler and native behavior', () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios' });
    const onLayout = jest.fn();
    const view = render(
      <Fixture accessibilityHint="Vaihda kieli" onLayout={onLayout} />
    );
    fireEvent(view.getByTestId('hinted-view'), 'layout', layoutEvent);

    expect(onLayout).toHaveBeenCalledWith(layoutEvent);
    expect(findNodeHandle).not.toHaveBeenCalled();
    expect(localizeAccessibilityHint).not.toHaveBeenCalled();
  });

  it('handles a missing module and a view without a native handle', () => {
    NativeModules.AppLanguage = undefined;
    const view = render(<Fixture accessibilityHint="Vaihda kieli" />);
    fireEvent(view.getByTestId('hinted-view'), 'layout', layoutEvent);
    NativeModules.AppLanguage = { localizeAccessibilityHint };
    jest.mocked(findNodeHandle).mockReturnValue(undefined);
    fireEvent(view.getByTestId('hinted-view'), 'layout', layoutEvent);

    expect(localizeAccessibilityHint).not.toHaveBeenCalled();
  });
});

const FocusFixture = ({ visible = true, label = 'Target' }) => {
  const focusProps = useAccessibilityFocusOnScreenEntry();
  return visible ? (
    <View testID="focus-target" accessible accessibilityLabel={label} {...focusProps} />
  ) : null;
};

const renderFocusFixture = (visible = true) =>
  render(<FocusFixture visible={visible} />);

const layoutFocusTarget = (view: ReturnType<typeof render>) =>
  fireEvent(view.getByTestId('focus-target'), 'layout');

describe('useAccessibilityFocusOnScreenEntry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFocused = true;
    jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('focuses once after the target has completed its first native layout', () => {
    const findNodeHandleSpy = jest.spyOn(require('react-native'), 'findNodeHandle');
    const view = renderFocusFixture();
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();

    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledWith(
      view.UNSAFE_getByType(View).instance,
      'focus'
    );
    expect(findNodeHandleSpy).not.toHaveBeenCalled();

    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
  });

  it('waits for a target that mounts after the screen is focused', () => {
    const view = renderFocusFixture(false);
    view.rerender(<FocusFixture />);
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();

    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
  });

  it('keeps the same bindings and does not refocus when the target updates', () => {
    const view = renderFocusFixture();
    layoutFocusTarget(view);
    const target = view.getByTestId('focus-target');
    const onLayout = target.props.onLayout;

    view.rerender(<FocusFixture label="Updated target" />);

    expect(view.getByTestId('focus-target')).toBe(target);
    expect(target.props.onLayout).toBe(onLayout);
    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
  });

  it('cancels pending focus on blur and focuses on the next screen entry', () => {
    const view = renderFocusFixture(false);
    mockIsFocused = false;
    view.rerender(<FocusFixture />);
    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();

    mockIsFocused = true;
    view.rerender(<FocusFixture />);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
  });

  it('focuses an already laid out target again when returning to the screen', () => {
    const view = renderFocusFixture();
    layoutFocusTarget(view);

    mockIsFocused = false;
    view.rerender(<FocusFixture />);
    mockIsFocused = true;
    view.rerender(<FocusFixture />);

    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(2);
    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(2);
  });

  it('does not refocus when the target remounts during the same screen visit', () => {
    const view = renderFocusFixture();
    layoutFocusTarget(view);

    view.rerender(<FocusFixture visible={false} />);
    view.rerender(<FocusFixture />);
    layoutFocusTarget(view);

    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
  });

  it('waits for a replacement target to lay out on the next screen entry', () => {
    const view = renderFocusFixture();
    layoutFocusTarget(view);

    mockIsFocused = false;
    view.rerender(<FocusFixture visible={false} />);
    mockIsFocused = true;
    view.rerender(<FocusFixture visible={false} />);
    view.rerender(<FocusFixture />);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);

    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(2);
  });

  it('ignores a late layout event after the target unmounts', () => {
    const view = renderFocusFixture();
    const onLayout = view.getByTestId('focus-target').props.onLayout;
    view.rerender(<FocusFixture visible={false} />);

    act(() => onLayout());
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();

    view.rerender(<FocusFixture />);
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
    layoutFocusTarget(view);
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledTimes(1);
  });
});

describe('usesVerticalBarLayout', () => {
  const originalVerticalBarModule = NativeModules.VerticalBarLayout;
  const eventName = 'verticalBarLayoutDidChange';
  const mockModule = {
    getUsesVerticalBarLayout: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  };

  const VerticalBarLayoutFixture = () => {
    const vertical = usesVerticalBarLayout();
    return <Text testID="vertical-layout">{String(vertical)}</Text>;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'ios' });
    NativeModules.VerticalBarLayout = mockModule;
    mockModule.getUsesVerticalBarLayout.mockResolvedValue(false);
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform });
    NativeModules.VerticalBarLayout = originalVerticalBarModule;
  });

  it.each([true, false])(
    'reads the native initial layout (%s)',
    async (vertical) => {
      mockModule.getUsesVerticalBarLayout.mockResolvedValue(vertical);
      const view = render(<VerticalBarLayoutFixture />);
      await act(async () => {});
      expect(view.getByTestId('vertical-layout').props.children).toBe(
        String(vertical)
      );
    }
  );

  it('updates mounted components when the device layout changes', async () => {
    const view = render(<VerticalBarLayoutFixture />);
    await act(async () => {});
    act(() => DeviceEventEmitter.emit(eventName, true));
    expect(view.getByTestId('vertical-layout').props.children).toBe('true');
    act(() => DeviceEventEmitter.emit(eventName, false));
    expect(view.getByTestId('vertical-layout').props.children).toBe('false');
  });

  it('ignores a stale initial response after receiving a layout change', async () => {
    let resolveInitial!: (value: boolean) => void;
    mockModule.getUsesVerticalBarLayout.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveInitial = resolve;
      })
    );
    const view = render(<VerticalBarLayoutFixture />);
    act(() => DeviceEventEmitter.emit(eventName, true));
    await act(async () => resolveInitial(false));
    expect(view.getByTestId('vertical-layout').props.children).toBe('true');
  });

  it('removes the native listener when unmounted, including while the initial read is pending', async () => {
    let resolveInitial!: (value: boolean) => void;
    mockModule.getUsesVerticalBarLayout.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveInitial = resolve;
      })
    );
    const view = render(<VerticalBarLayoutFixture />);
    view.unmount();
    expect(mockModule.removeListeners).toHaveBeenCalledWith(1);
    await act(async () => resolveInitial(true));
  });

  it('keeps controls available if the native query fails', async () => {
    mockModule.getUsesVerticalBarLayout.mockRejectedValue(
      new Error('unavailable')
    );
    const view = render(<VerticalBarLayoutFixture />);
    await act(async () => {});
    expect(view.getByTestId('vertical-layout').props.children).toBe('false');
  });

  it('returns false outside iOS without querying or observing the native module', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    const view = render(<VerticalBarLayoutFixture />);
    expect(view.getByTestId('vertical-layout').props.children).toBe('false');
    expect(mockModule.getUsesVerticalBarLayout).not.toHaveBeenCalled();
    expect(mockModule.addListener).not.toHaveBeenCalled();
  });

  it('returns false if the native module is unavailable', () => {
    delete NativeModules.VerticalBarLayout;
    const view = render(<VerticalBarLayoutFixture />);
    expect(view.getByTestId('vertical-layout').props.children).toBe('false');
  });
});

const mountScroll = ({
  offset = 0,
  height = 300,
  contentHeight = 1200,
} = {}) => {
  let controller: ReturnType<typeof useDragAutoScroll>['autoScroll'];
  const DragScrollFixture = () => {
    const { scrollViewRef, autoScroll, ...handlers } = useDragAutoScroll();
    controller = autoScroll;
    return <ScrollView testID="scroll" ref={scrollViewRef} {...handlers} />;
  };
  const view = render(<DragScrollFixture />);
  const scroll = view.getByTestId('scroll');
  const scrollTo = jest
    .spyOn(ScrollView.prototype, 'scrollTo')
    .mockImplementation(() => {});
  const measure = jest
    .spyOn(view.UNSAFE_getByType(ScrollView).instance, 'measureInWindow')
    .mockImplementation((callback: any) => callback(0, 100, 320, height));
  const emitScroll = (y: number) =>
    fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y } } });
  fireEvent(scroll, 'layout', { nativeEvent: { layout: { height } } });
  fireEvent(scroll, 'contentSizeChange', 320, contentHeight);
  emitScroll(offset);
  const rowsView = (top: number, rowsHeight: number) =>
    ({
      measureInWindow: jest.fn((callback) =>
        callback(0, 100 + top - controller.getOffset(), 320, rowsHeight)
      ),
    }) as unknown as ViewInstance;
  return {
    ...view,
    controller: controller!,
    scrollTo,
    measure,
    emitScroll,
    rowsView,
  };
};

describe('useDragAutoScroll', () => {
  let frames: Map<number, FrameRequestCallback>;
  let nextFrame: number;
  let time: number;
  const advanceFrame = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    time += 16;
    act(() => callbacks.forEach((callback) => callback(time)));
  };

  beforeEach(() => {
    jest.clearAllMocks();
    frames = new Map();
    nextFrame = 0;
    time = 0;
    jest
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        frames.set(++nextFrame, callback);
        return nextFrame;
      });
    jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
      if (id != null) frames.delete(id);
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    [390, 200, 1],
    [110, 500, -1],
  ])(
    'keeps scrolling at pageY %s with a stationary finger',
    (pageY, offset, direction) => {
      const view = mountScroll({ offset });
      const onScroll = jest.fn();
      act(() => view.controller.start(pageY, onScroll));
      advanceFrame();
      const first = view.scrollTo.mock.calls[0][0] as { y: number };
      expect((first.y - offset) * direction).toBeGreaterThan(0);
      expect(view.scrollTo).toHaveBeenCalledWith({
        y: first.y,
        animated: false,
      });
      // Follow the native position, even if it differs from the request.
      const actual = offset + direction * 3;
      view.emitScroll(actual);
      expect(onScroll).toHaveBeenLastCalledWith(actual);
      expect(view.controller.getOffset()).toBe(actual);
      advanceFrame();
      const second = view.scrollTo.mock.calls[1][0] as { y: number };
      expect((second.y - actual) * direction).toBeGreaterThan(0);
    }
  );

  it('stops in the middle and resumes in the opposite edge', () => {
    const view = mountScroll({ offset: 400 });
    act(() => view.controller.start(390, jest.fn()));
    advanceFrame();
    view.scrollTo.mockClear();
    act(() => view.controller.move(250));
    advanceFrame();
    expect(view.scrollTo).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
    act(() => view.controller.move(110));
    advanceFrame();
    expect((view.scrollTo.mock.calls[0][0] as { y: number }).y).toBeLessThan(
      400
    );
  });

  it.each([
    [110, 1, 0],
    [390, 899, 900],
  ])(
    'clamps scrolling at the content boundary (%s)',
    (pageY, offset, boundary) => {
      const view = mountScroll({ offset });
      act(() => view.controller.start(pageY, jest.fn()));
      advanceFrame();
      expect(view.scrollTo).toHaveBeenLastCalledWith({
        y: boundary,
        animated: false,
      });
      view.emitScroll(boundary);
      view.scrollTo.mockClear();
      advanceFrame();
      expect(view.scrollTo).not.toHaveBeenCalled();
      expect(frames.size).toBe(0);
    }
  );

  it('does not scroll content that fits in the viewport', () => {
    const view = mountScroll({ contentHeight: 200 });
    act(() => view.controller.start(390, jest.fn()));
    advanceFrame();
    expect(view.scrollTo).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it.each([
    [390, 399, 400, 110],
    [110, 201, 200, 390],
  ])(
    'stops at the draggable list boundary at pageY %s and allows reversing direction',
    (pageY, offset, boundary, reverseY) => {
      // The draggable rows occupy [200, 700] within a much longer ScrollView.
      // The remaining space represents search results above and recent searches below.
      const view = mountScroll({ offset });
      const rows = view.rowsView(200, 500);
      const onScroll = jest.fn();
      act(() => view.controller.start(pageY, onScroll, rows));
      advanceFrame();
      expect(view.scrollTo).toHaveBeenLastCalledWith({
        y: boundary,
        animated: false,
      });
      view.emitScroll(boundary);
      expect(onScroll).toHaveBeenLastCalledWith(boundary);
      view.scrollTo.mockClear();
      advanceFrame();
      advanceFrame();
      expect(view.scrollTo).not.toHaveBeenCalled();
      expect(frames.size).toBe(0);
      act(() => view.controller.move(reverseY));
      advanceFrame();
      const next = (view.scrollTo.mock.calls[0][0] as { y: number }).y;
      expect(next).toBeGreaterThanOrEqual(200);
      expect(next).toBeLessThanOrEqual(400);
      expect((next - boundary) * (reverseY > pageY ? 1 : -1)).toBeGreaterThan(
        0
      );
    }
  );

  it.each([110, 390])(
    'keeps a short, fully visible list in place at pageY %s despite surrounding content',
    (pageY) => {
      const view = mountScroll({ offset: 100 });
      act(() =>
        view.controller.start(pageY, jest.fn(), view.rowsView(200, 90))
      );
      advanceFrame();
      expect(view.scrollTo).not.toHaveBeenCalled();
      expect(frames.size).toBe(0);
    }
  );

  it('waits for row measurements and ignores them after the drag is stopped', () => {
    const view = mountScroll();
    const rows = view.rowsView(200, 500);
    let complete = () => {};
    jest.spyOn(rows, 'measureInWindow').mockImplementation((callback) => {
      complete = () => callback(0, 300, 320, 500);
    });
    act(() => view.controller.start(390, jest.fn(), rows));
    advanceFrame();
    expect(view.scrollTo).not.toHaveBeenCalled();
    act(() => view.controller.stop());
    act(() => complete());
    advanceFrame();
    expect(view.scrollTo).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it.each(['stop', 'unmount'])(
    'cancels pending frames and scroll callbacks on %s',
    (action) => {
      const view = mountScroll();
      const onScroll = jest.fn();
      act(() => view.controller.start(390, onScroll));
      expect(frames.size).toBe(1);
      if (action === 'stop') {
        act(() => view.controller.stop());
        view.emitScroll(20);
      } else view.unmount();
      advanceFrame();
      expect(frames.size).toBe(0);
      expect(view.scrollTo).not.toHaveBeenCalled();
      expect(onScroll).not.toHaveBeenCalled();
    }
  );

  it('ignores a viewport measurement arriving after the drag was stopped', () => {
    const view = mountScroll();
    let complete: () => void = () => {};
    view.measure.mockImplementation((callback: any) => {
      complete = () => callback(0, 100, 320, 300);
    });
    act(() => view.controller.start(390, jest.fn()));
    act(() => view.controller.stop());
    act(() => complete());
    advanceFrame();
    expect(view.scrollTo).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });
});

describe('useVerticalScrollEdges', () => {
  let edges: ReturnType<typeof useVerticalScrollEdges>;
  const EdgesFixture = () => {
    edges = useVerticalScrollEdges();
    return null;
  };

  it('reports content above and below the visible area', () => {
    render(<EdgesFixture />);
    expect(edges.scrollEdges).toEqual({ top: false, bottom: false });

    act(() => edges.updateScrollEdges({ height: 400, contentHeight: 380 }));
    expect(edges.scrollEdges).toEqual({ top: false, bottom: false });

    act(() => edges.updateScrollEdges({ contentHeight: 520 }));
    expect(edges.scrollEdges).toEqual({ top: false, bottom: true });

    act(() => edges.updateScrollEdges({ offset: 60 }));
    expect(edges.scrollEdges).toEqual({ top: true, bottom: true });

    // Overscroll past the end still counts as being at the bottom.
    act(() => edges.updateScrollEdges({ offset: 140 }));
    expect(edges.scrollEdges).toEqual({ top: true, bottom: false });
  });
});
