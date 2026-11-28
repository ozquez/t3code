import {
  resolveSidebarFolderDrop,
  type SidebarFolderDrop,
  type SidebarFolderDropTarget,
} from "@t3tools/client-runtime/state/thread-folder-drop";
import type { LegendListRef } from "@legendapp/list/react-native";
import * as Haptics from "expo-haptics";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Animated, View, type ViewInstance } from "react-native";
import { Gesture, type GestureType } from "react-native-gesture-handler";

import type { ThreadListV2ListItem } from "./threadListV2";
import {
  buildThreadListV2FolderDropTargets,
  resolveThreadListV2FolderDropHighlight,
} from "./threadListFolderDrop";
import { threadListV2RowAt } from "./threadListFolders";

/**
 * Drag and drop of thread rows between Sidebar folders on mobile. Pressing a row and holding
 * still opens its menu, as before; pressing, holding briefly and then moving lifts it instead.
 * The lifted row follows the finger, the folder or project row it would move into lights up,
 * and dropping it there moves it with the row menu's own Move to folder action.
 */

/** How long a press holds before moving lifts the row instead of scrolling or swiping. */
const LIFT_DELAY_MS = 200;
/** Movement before the hold that still counts as holding still (UIKit's long-press slop). */
const HOLD_SLOP = 10;
/** Movement after the hold that lifts the row. */
const LIFT_DISTANCE = 6;
/** Distance from the list's top or bottom edge where a lifted row scrolls the list. */
const AUTOSCROLL_EDGE = 72;
const AUTOSCROLL_MAX_SPEED = 14;
/** Rows recycle while the list scrolls, so their places are measured again this often. */
const REMEASURE_INTERVAL_MS = 120;

interface DragSnapshot {
  /** The lifted thread's key. */
  readonly activeKey: string | null;
  /** The folder or project row a drop would move the thread into. */
  readonly highlightId: string | null;
}

const IDLE: DragSnapshot = { activeKey: null, highlightId: null };

interface ThreadFolderDragContextValue {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => DragSnapshot;
  /** Registers a row's view under its drop id; returns the unregistration. */
  readonly registerRow: (id: string, view: ViewInstance) => () => void;
  readonly canDrag: (threadKey: string) => boolean;
  /** The row menu of `threadKey` opened or closed; an open menu keeps its press. */
  readonly setMenuOpen: (threadKey: string, open: boolean) => void;
  readonly isMenuOpen: (threadKey: string) => boolean;
  readonly begin: (threadKey: string, y: number) => void;
  readonly move: (y: number) => void;
  readonly end: (threadKey: string, cancelled: boolean) => void;
}

const ThreadFolderDragContext = createContext<ThreadFolderDragContextValue | null>(null);

export const ThreadFolderDragProvider = ThreadFolderDragContext.Provider;

const noopSubscribe = () => () => {};

/**
 * Makes a row a drop target while a thread is dragged: pass `registerView` as its outer view's
 * ref. `highlighted` is true while a drop would move the thread into this row's folder, and
 * `lifted` while this row is the dragged one.
 */
export function useThreadFolderDropRow(id: string | null): {
  readonly registerView: ((view: ViewInstance | null) => (() => void) | undefined) | undefined;
  readonly highlighted: boolean;
  readonly lifted: boolean;
} {
  const context = useContext(ThreadFolderDragContext);
  const subscribe = context?.subscribe ?? noopSubscribe;
  const highlighted = useSyncExternalStore(
    subscribe,
    () => id !== null && context?.getSnapshot().highlightId === id,
  );
  const lifted = useSyncExternalStore(
    subscribe,
    () => id !== null && context?.getSnapshot().activeKey === id,
  );
  const registerRow = context?.registerRow;
  const registerView = useMemo(
    () =>
      registerRow === undefined || id === null
        ? undefined
        : (view: ViewInstance | null) => (view === null ? undefined : registerRow(id, view)),
    [registerRow, id],
  );
  return { registerView, highlighted, lifted };
}

function createFolderDragGesture(
  context: ThreadFolderDragContextValue,
  threadKey: string,
): GestureType {
  const press = { at: 0, x: 0, y: 0 };
  return Gesture.Pan()
    .manualActivation(true)
    .shouldCancelWhenOutside(false)
    .runOnJS(true)
    .onTouchesDown((event) => {
      const touch = event.allTouches[0];
      if (touch === undefined) return;
      press.at = Date.now();
      press.x = touch.absoluteX;
      press.y = touch.absoluteY;
    })
    .onTouchesMove((event, manager) => {
      const touch = event.allTouches[0];
      if (touch === undefined) return;
      if (context.isMenuOpen(threadKey) || !context.canDrag(threadKey)) {
        manager.fail();
        return;
      }
      const distance = Math.hypot(touch.absoluteX - press.x, touch.absoluteY - press.y);
      // Moving before the hold is a scroll or a swipe.
      if (Date.now() - press.at < LIFT_DELAY_MS) {
        if (distance > HOLD_SLOP) manager.fail();
        return;
      }
      if (distance > LIFT_DISTANCE) manager.activate();
    })
    .onTouchesCancelled((_event, manager) => manager.fail())
    .onStart((event) => context.begin(threadKey, event.absoluteY))
    .onUpdate((event) => context.move(event.absoluteY))
    .onEnd((_event, success) => context.end(threadKey, !success))
    .onFinalize(() => context.end(threadKey, true));
}

/**
 * The gesture that lifts a thread row, or null outside a drag-enabled list, and the handler
 * its row menu reports opening and closing to: an open menu keeps the press.
 */
export function useThreadFolderDragGesture(input: {
  readonly threadKey: string;
  readonly enabled: boolean;
}): {
  readonly gesture: GestureType | null;
  readonly onMenuOpenChange: ((open: boolean) => void) | undefined;
} {
  const context = useContext(ThreadFolderDragContext);
  const { threadKey } = input;
  const enabled = input.enabled && context !== null;
  return useMemo(
    () =>
      context === null || !enabled
        ? { gesture: null, onMenuOpenChange: undefined }
        : {
            gesture: createFolderDragGesture(context, threadKey),
            onMenuOpenChange: (open: boolean) => context.setMenuOpen(threadKey, open),
          },
    [context, enabled, threadKey],
  );
}

interface DragControllerInput {
  /** The list's rows with Sidebar folders on; null turns dragging off. */
  readonly rows: ReadonlyArray<ThreadListV2ListItem> | null;
  readonly listRef: RefObject<LegendListRef | null>;
  /** The view the overlay is positioned in, around the list. */
  readonly containerRef: RefObject<ViewInstance | null>;
  /** The lowest scroll offset (a top content inset scrolls below zero). */
  readonly minScrollOffset: number;
  readonly onDrop: (threadKey: string, drop: SidebarFolderDrop) => void;
  readonly renderLifted: (threadKey: string) => ReactNode;
}

interface LiftedState {
  readonly threadKey: string;
  readonly height: number;
}

interface ActiveDrag {
  readonly threadKey: string;
  y: number;
  /** Finger distance from the lifted row's top. */
  grabOffset: number;
  overId: string | null;
}

function measure(view: ViewInstance): Promise<{ top: number; height: number } | null> {
  return new Promise((resolve) => {
    try {
      view.measureInWindow((_x, top, _width, height) =>
        resolve(Number.isFinite(top) && height > 0 ? { top, height } : null),
      );
    } catch {
      resolve(null);
    }
  });
}

/** The drag state of one list, outside React: gestures and frames drive it. */
function createDragController(view: {
  readonly setLifted: (lifted: LiftedState | null) => void;
  readonly setDragging: (dragging: boolean) => void;
}) {
  const translateY = new Animated.Value(0);
  const scale = new Animated.Value(1);
  let input: DragControllerInput | null = null;
  let targets: ReadonlyMap<string, SidebarFolderDropTarget> | null = null;
  let snapshot = IDLE;
  const listeners = new Set<() => void>();
  const views = new Map<string, ViewInstance>();
  let measured: Array<{ id: string; top: number; height: number }> = [];
  let container = { top: 0, height: 0 };
  let drag: ActiveDrag | null = null;
  let menuOpenKey: string | null = null;
  let frame: number | null = null;
  let lastMeasureAt = 0;
  let measuring = false;

  const publish = (next: DragSnapshot) => {
    if (next.activeKey === snapshot.activeKey && next.highlightId === snapshot.highlightId) {
      return;
    }
    snapshot = next;
    for (const listener of listeners) listener();
  };
  const placeLifted = () => {
    if (drag !== null) translateY.setValue(drag.y - container.top - drag.grabOffset);
  };
  const hitTest = () => {
    if (drag === null || targets === null) return;
    const overId = threadListV2RowAt(measured, drag.y);
    drag.overId = overId;
    const highlightId =
      overId === null
        ? null
        : resolveThreadListV2FolderDropHighlight(targets, drag.threadKey, overId);
    if (highlightId !== null && highlightId !== snapshot.highlightId) {
      void Haptics.selectionAsync();
    }
    publish({ activeKey: drag.threadKey, highlightId });
  };
  const measureRows = async () => {
    if (measuring) return;
    measuring = true;
    lastMeasureAt = Date.now();
    const entries = [...views];
    const rects = await Promise.all(entries.map(([, rowView]) => measure(rowView)));
    const containerView = input?.containerRef.current ?? null;
    const containerRect = containerView === null ? null : await measure(containerView);
    measuring = false;
    if (drag === null) return;
    measured = entries.flatMap(([id], index) => {
      const rect = rects[index];
      return rect ? [{ id, top: rect.top, height: rect.height }] : [];
    });
    if (containerRect !== null) container = containerRect;
    hitTest();
  };
  const autoscrollSpeed = () => {
    if (drag === null || container.height === 0) return 0;
    const fromTop = drag.y - container.top;
    const fromBottom = container.top + container.height - drag.y;
    if (fromTop < AUTOSCROLL_EDGE) {
      return -AUTOSCROLL_MAX_SPEED * (1 - Math.max(0, fromTop) / AUTOSCROLL_EDGE);
    }
    if (fromBottom < AUTOSCROLL_EDGE) {
      return AUTOSCROLL_MAX_SPEED * (1 - Math.max(0, fromBottom) / AUTOSCROLL_EDGE);
    }
    return 0;
  };
  const stopAutoscroll = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };
  const autoscroll = () => {
    frame = null;
    const speed = autoscrollSpeed();
    const list = input?.listRef.current ?? null;
    if (drag === null || input === null || speed === 0 || list === null) return;
    const state = list.getState();
    const minOffset = input.minScrollOffset;
    const maxOffset = Math.max(minOffset, state.contentLength - state.scrollLength);
    const offset = Math.min(maxOffset, Math.max(minOffset, state.scroll + speed));
    if (offset !== state.scroll) {
      void list.scrollToOffset({ offset, animated: false });
      // The measured places moved with the content; shift them until they are measured again.
      const delta = offset - state.scroll;
      measured = measured.map((row) => ({ ...row, top: row.top - delta }));
      hitTest();
      if (Date.now() - lastMeasureAt > REMEASURE_INTERVAL_MS) void measureRows();
    }
    frame = requestAnimationFrame(autoscroll);
  };
  const finish = () => {
    stopAutoscroll();
    drag = null;
    measured = [];
    publish(IDLE);
    view.setLifted(null);
    view.setDragging(false);
    scale.setValue(1);
  };

  const context: ThreadFolderDragContextValue = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    registerRow: (id, rowView) => {
      views.set(id, rowView);
      return () => {
        if (views.get(id) === rowView) views.delete(id);
      };
    },
    canDrag: (threadKey) => targets?.get(threadKey)?.threadKey === threadKey,
    setMenuOpen: (threadKey, open) => {
      if (open) menuOpenKey = threadKey;
      else if (menuOpenKey === threadKey) menuOpenKey = null;
    },
    isMenuOpen: (threadKey) => menuOpenKey === threadKey,
    begin: (threadKey, y) => {
      if (targets?.get(threadKey)?.threadKey !== threadKey) return;
      const current: ActiveDrag = { threadKey, y, grabOffset: 0, overId: null };
      drag = current;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      view.setDragging(true);
      publish({ activeKey: threadKey, highlightId: null });
      const source = views.get(threadKey);
      void (async () => {
        const rect = source === undefined ? null : await measure(source);
        if (drag !== current) return;
        current.grabOffset = rect === null ? 0 : y - rect.top;
        await measureRows();
        if (drag !== current) return;
        placeLifted();
        view.setLifted({ threadKey, height: rect?.height ?? 0 });
        Animated.spring(scale, {
          toValue: 1.03,
          useNativeDriver: true,
          speed: 24,
          bounciness: 6,
        }).start();
      })();
    },
    move: (y) => {
      if (drag === null) return;
      drag.y = y;
      placeLifted();
      hitTest();
      if (frame === null && autoscrollSpeed() !== 0) frame = requestAnimationFrame(autoscroll);
    },
    end: (threadKey, cancelled) => {
      if (drag === null || drag.threadKey !== threadKey) return;
      const overId = drag.overId;
      const dropTargets = targets;
      const onDrop = input?.onDrop;
      finish();
      if (cancelled || overId === null || dropTargets === null || onDrop === undefined) return;
      const drop = resolveSidebarFolderDrop(dropTargets, threadKey, overId);
      if (drop !== null) onDrop(threadKey, drop);
    },
  };

  return {
    context,
    translateY,
    scale,
    setInput: (next: DragControllerInput) => {
      if (input?.rows !== next.rows) {
        targets = next.rows === null ? null : buildThreadListV2FolderDropTargets(next.rows);
      }
      input = next;
    },
  };
}

/**
 * Runs folder drags for one thread list. Wrap the list in `ThreadFolderDragProvider` with
 * `contextValue`, render `overlay` above it, and turn its scrolling off while `dragging`.
 */
export function useThreadFolderDragController(input: DragControllerInput): {
  readonly contextValue: ThreadFolderDragContextValue;
  readonly overlay: ReactNode;
  readonly dragging: boolean;
} {
  const [lifted, setLifted] = useState<LiftedState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [controller] = useState(() => createDragController({ setLifted, setDragging }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the latest rows and drop handler to the drag controller, which gestures drive outside render
  useLayoutEffect(() => {
    controller.setInput(input);
  });

  const overlay =
    lifted === null ? null : (
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 8,
          right: 8,
          top: 0,
          transform: [{ translateY: controller.translateY }, { scale: controller.scale }],
        }}
      >
        <View
          className="justify-center rounded-2xl bg-screen"
          style={{
            minHeight: lifted.height,
            shadowColor: "#000",
            shadowOpacity: 0.18,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
          }}
        >
          {input.renderLifted(lifted.threadKey)}
        </View>
      </Animated.View>
    );

  return { contextValue: controller.context, overlay, dragging };
}
