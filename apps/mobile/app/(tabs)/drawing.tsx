import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { Canvas, Path } from '@shopify/react-native-skia';
import { SOCKET_EVENTS, type DrawingStroke } from '@lj/shared';

import { API_URL } from '../../src/config';
import { useSession } from '../../src/auth/session';
import { openRealtime, type RealtimeSocket } from '../../src/chat/realtime';
import { applyServerState, mergeStrokes, readDrawingState } from '../../src/drawing/drawing-state';
import { sendClearDrawing, sendStrokeBatch } from '../../src/drawing/drawing-sync';
import { StrokeBatcher } from '../../src/drawing/stroke-batcher';
import { strokePath } from '../../src/drawing/skia-path';
import { saveDrawingAspect } from '../../src/drawing/drawing-aspect';
import { renderDrawingPng } from '../../src/drawing/snapshot';
import { skiaSnapshotDeps } from '../../src/drawing/snapshot-skia';
import { WIDGET_PNG_WIDTH } from '../../src/widget/DrawingWidget';
import { publishWidgetPng } from '../../src/widget/widget-device';
import { createWidgetUpdater, type WidgetUpdater } from '../../src/widget/widget-updater';
import { newId } from '../../src/lib/uuid';
import { strings } from '../../src/strings';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { Palette } from '../../src/theme/tokens';

/** Intervalo do envio em lote: o traço aparece no outro celular em uns 100 ms. */
const SEND_INTERVAL_MS = 100;
const STROKE_WIDTH = 4;

/**
 * Desenho ao vivo (F4-T02). Os traços são cores e espessura fixas do tema; o que se desenha
 * vai em lotes para o outro celular. Quem conecta recebe o desenho atual do servidor.
 */
export default function DrawingScreen() {
  const { tokens } = useTheme();
  const styles = useMemo(() => makeStyles(tokens), [tokens]);
  const { session } = useSession();
  const token = session?.token ?? null;
  const baseUrl = API_URL();

  const colors = useMemo(() => [tokens.primary, tokens.text, tokens.accent], [tokens]);
  const [colorIndex, setColorIndex] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [live, setLive] = useState<DrawingStroke | undefined>(undefined);

  const socketRef = useRef<RealtimeSocket | null>(null);
  const widgetRef = useRef<WidgetUpdater | null>(null);
  const batcherRef = useRef<StrokeBatcher | null>(null);
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const colorRef = useRef(colors[0] ?? tokens.primary);
  colorRef.current = colors[colorIndex] ?? tokens.primary;

  // Imagem do widget: acompanha o desenho do casal (F4-T04), com a proporção desta tela.
  useEffect(() => {
    const updater = createWidgetUpdater({
      render: (current, aspect) =>
        renderDrawingPng(
          current,
          { width: WIDGET_PNG_WIDTH, height: Math.round(WIDGET_PNG_WIDTH / aspect) },
          skiaSnapshotDeps,
        ),
      publish: publishWidgetPng,
      debounceMs: 1500,
    });
    widgetRef.current = updater;
    return () => {
      updater.cancel();
      widgetRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (size.width > 0 && size.height > 0) {
      widgetRef.current?.schedule(strokes, size.width / size.height);
      // A tarefa em segundo plano usa esta proporção para renderizar com o app fechado (F4-T04).
      void saveDrawingAspect(size.width / size.height).catch(() => undefined);
    }
  }, [strokes, size]);

  useEffect(() => {
    if (!token) {
      return;
    }
    const socket = openRealtime(baseUrl, token);
    socketRef.current = socket;
    const batcher = new StrokeBatcher({ newId });
    batcherRef.current = batcher;

    socket.on(SOCKET_EVENTS.drawingState, (raw?: unknown) => {
      setStrokes((current) => applyServerState(current, raw));
    });
    socket.on(SOCKET_EVENTS.drawingStroke, (raw?: unknown) => {
      const incoming = readDrawingState({ strokes: (raw as { strokes?: unknown })?.strokes });
      if (incoming) {
        setStrokes((current) => mergeStrokes(current, incoming));
      }
    });
    socket.on(SOCKET_EVENTS.drawingClear, () => {
      setStrokes([]);
    });

    const timer = setInterval(() => {
      batcher.flushOpen();
      for (const batch of batcher.take()) {
        setStrokes((current) => mergeStrokes(current, batch));
        void sendStrokeBatch(socketRef.current, batch);
      }
      setLive(batcher.live());
    }, SEND_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      socket.disconnect();
      socketRef.current = null;
      batcherRef.current = null;
    };
  }, [token, baseUrl]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const batcher = batcherRef.current;
          const { width, height } = sizeRef.current;
          if (!batcher || width === 0 || height === 0) {
            return;
          }
          batcher.begin(colorRef.current, STROKE_WIDTH);
          const { locationX, locationY } = event.nativeEvent;
          batcher.addPoint({ x: clamp01(locationX / width), y: clamp01(locationY / height) });
          setLive(batcher.live());
        },
        onPanResponderMove: (event) => {
          const batcher = batcherRef.current;
          const { width, height } = sizeRef.current;
          if (!batcher || width === 0 || height === 0) {
            return;
          }
          const { locationX, locationY } = event.nativeEvent;
          batcher.addPoint({ x: clamp01(locationX / width), y: clamp01(locationY / height) });
          setLive(batcher.live());
        },
        onPanResponderRelease: () => {
          batcherRef.current?.end();
          setLive(undefined);
        },
        onPanResponderTerminate: () => {
          batcherRef.current?.end();
          setLive(undefined);
        },
      }),
    [],
  );

  function clear() {
    batcherRef.current?.end();
    setLive(undefined);
    setStrokes([]);
    void sendClearDrawing(socketRef.current, newId());
  }

  const paths = useMemo(
    () =>
      [...strokes, ...(live ? [live] : [])].map((stroke) => ({
        id: stroke.id,
        color: stroke.color,
        width: stroke.width,
        path: strokePath(stroke, size.width, size.height),
      })),
    [strokes, live, size],
  );

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        {colors.map((color, index) => (
          <Pressable
            key={`${color}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={strings.drawingScreen.colorLabel}
            accessibilityState={{ selected: index === colorIndex }}
            onPress={() => setColorIndex(index)}
            style={[
              styles.swatch,
              { backgroundColor: color },
              index === colorIndex ? styles.swatchSelected : null,
            ]}
          />
        ))}
        <Pressable accessibilityRole="button" onPress={clear} style={styles.clear}>
          <Text style={styles.clearText}>{strings.drawingScreen.clear}</Text>
        </Pressable>
      </View>

      <View
        style={styles.canvasFrame}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setSize({ width, height });
        }}
        {...responder.panHandlers}
      >
        {size.width > 0 && size.height > 0 ? (
          <Canvas style={StyleSheet.absoluteFill}>
            {paths.map((item) => (
              <Path
                key={item.id}
                path={item.path}
                color={item.color}
                style="stroke"
                strokeWidth={item.width}
                strokeCap="round"
                strokeJoin="round"
              />
            ))}
          </Canvas>
        ) : null}
        {strokes.length === 0 && !live ? (
          // Decorativo: sem pointerEvents, o toque cai no texto e o traço começa deslocado.
          <Text style={styles.hint} pointerEvents="none">
            {strings.drawingScreen.hint}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function makeStyles(t: Palette) {
  return StyleSheet.create({
    container: { flex: 1, padding: 12, gap: 12, backgroundColor: t.background },
    toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: t.border },
    swatchSelected: { borderWidth: 3, borderColor: t.text },
    clear: { marginLeft: 'auto', padding: 8 },
    clearText: { color: t.text, fontSize: 16 },
    canvasFrame: {
      flex: 1,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
      overflow: 'hidden',
    },
    hint: {
      position: 'absolute',
      alignSelf: 'center',
      top: '45%',
      color: t.textMuted,
      padding: 16,
    },
  });
}
