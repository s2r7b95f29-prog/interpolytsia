import React, { useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Platform, useWindowDimensions, SafeAreaView, StatusBar,
} from 'react-native';
import Svg, { Path, Line, Circle, Text as SvgText } from 'react-native-svg';

/* ========================================================================
 *  ЧИСЛОВЕ ЯДРО: квадратичний інтерполяційний сплайн
 *  На кожному відрізку [x_i, x_{i+1}]:
 *      S_i(x) = a_i + b_i (x - x_i) + c_i (x - x_i)^2
 *  Умови: S_i(x_i)=y_i, S_i(x_{i+1})=y_{i+1}, S'_{i-1}(x_i)=S'_i(x_i).
 *  Невідомих 3n, умов 3n-1 -> потрібна ще одна (крайова) умова:
 *     mode 'linear' : c_0 = 0   (перший відрізок — пряма)
 *     mode 'zero'   : S'(x_0) = 0
 * ======================================================================= */
function buildQuadraticSpline(points, mode = 'linear') {
  const n = points.length - 1;
  const h = [], d = [];
  for (let i = 0; i < n; i++) {
    h[i] = points[i + 1].x - points[i].x;
    d[i] = (points[i + 1].y - points[i].y) / h[i]; // розділена різниця
  }
  const b = new Array(n);
  b[0] = mode === 'zero' ? 0 : d[0];
  // з умови гладкості: b_{i+1} = 2*d_i - b_i
  for (let i = 0; i < n - 1; i++) b[i + 1] = 2 * d[i] - b[i];

  const segments = [];
  for (let i = 0; i < n; i++) {
    const a = points[i].y;
    const c = (d[i] - b[i]) / h[i];
    segments.push({ x0: points[i].x, x1: points[i + 1].x, a, b: b[i], c });
  }
  return segments;
}

function evalSpline(segments, x) {
  if (x < segments[0].x0 || x > segments[segments.length - 1].x1) return null;
  let s = segments.find((g) => x >= g.x0 && x <= g.x1);
  const t = x - s.x0;
  return s.a + s.b * t + s.c * t * t;
}

const num = (s) => parseFloat(String(s).replace(',', '.'));
const fmt = (v) => (Math.abs(v) < 1e-10 ? '0' : Number(v.toFixed(4)).toString());

const PRESETS = {
  'sin(x)': [0, 1, 2, 3, 4, 5, 6].map((x) => ({ x: String(x), y: Math.sin(x).toFixed(3) })),
  'x²': [-3, -2, -1, 0, 1, 2, 3].map((x) => ({ x: String(x), y: String(x * x) })),
  'Довільні': [
    { x: '0', y: '1' }, { x: '1', y: '3' }, { x: '2', y: '2' },
    { x: '3', y: '5' }, { x: '4', y: '4' },
  ],
};

/* ============================ ГРАФІК ==================================== */
function Chart({ segments, points, width }) {
  const height = 280;
  const pad = { l: 40, r: 16, t: 16, b: 28 };

  const { minX, maxX, minY, maxY } = useMemo(() => {
    let ys = points.map((p) => p.y);
    segments.forEach((s) => {
      for (let k = 0; k <= 20; k++) {
        const t = ((s.x1 - s.x0) * k) / 20;
        ys.push(s.a + s.b * t + s.c * t * t);
      }
    });
    let mnY = Math.min(...ys), mxY = Math.max(...ys);
    if (mnY === mxY) { mnY -= 1; mxY += 1; }
    const m = (mxY - mnY) * 0.1;
    return { minX: segments[0].x0, maxX: segments[segments.length - 1].x1, minY: mnY - m, maxY: mxY + m };
  }, [segments, points]);

  const sx = (x) => pad.l + ((x - minX) / (maxX - minX)) * (width - pad.l - pad.r);
  const sy = (y) => height - pad.b - ((y - minY) / (maxY - minY)) * (height - pad.t - pad.b);

  // Парабола точно задається квадратичною кривою Без'є:
  // контрольна точка — на середині відрізка, y = a + b*h/2
  const path = segments
    .map((s, i) => {
      const hh = s.x1 - s.x0;
      const cx = s.x0 + hh / 2;
      const cy = s.a + (s.b * hh) / 2;
      const y1 = s.a + s.b * hh + s.c * hh * hh;
      const start = i === 0 ? `M ${sx(s.x0)} ${sy(s.a)} ` : '';
      return `${start}Q ${sx(cx)} ${sy(cy)} ${sx(s.x1)} ${sy(y1)}`;
    })
    .join(' ');

  const ticks = 5;
  const xt = Array.from({ length: ticks + 1 }, (_, i) => minX + ((maxX - minX) * i) / ticks);
  const yt = Array.from({ length: ticks + 1 }, (_, i) => minY + ((maxY - minY) * i) / ticks);

  return (
    <Svg width={width} height={height}>
      {xt.map((v, i) => (
        <React.Fragment key={'x' + i}>
          <Line x1={sx(v)} y1={pad.t} x2={sx(v)} y2={height - pad.b} stroke="#e5e7eb" />
          <SvgText x={sx(v)} y={height - 8} fontSize="10" fill="#6b7280" textAnchor="middle">{fmt(v)}</SvgText>
        </React.Fragment>
      ))}
      {yt.map((v, i) => (
        <React.Fragment key={'y' + i}>
          <Line x1={pad.l} y1={sy(v)} x2={width - pad.r} y2={sy(v)} stroke="#e5e7eb" />
          <SvgText x={pad.l - 4} y={sy(v) + 3} fontSize="10" fill="#6b7280" textAnchor="end">{fmt(v)}</SvgText>
        </React.Fragment>
      ))}
      <Path d={path} stroke="#2563eb" strokeWidth="2.5" fill="none" />
      {points.map((p, i) => (
        <Circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="5" fill="#dc2626" />
      ))}
    </Svg>
  );
}

/* ============================ ЗАСТОСУНОК ================================ */
export default function App() {
  const { width } = useWindowDimensions();
  const chartWidth = Math.min(width, 720) - 32;

  const [rows, setRows] = useState(PRESETS['Довільні']);
  const [mode, setMode] = useState('linear');
  const [query, setQuery] = useState('');

  const setCell = (i, key, val) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, [key]: val } : row)));
  const addRow = () => {
    const last = rows[rows.length - 1];
    const nx = last && !isNaN(num(last.x)) ? String(num(last.x) + 1) : '0';
    setRows([...rows, { x: nx, y: '0' }]);
  };
  const delRow = (i) => setRows(rows.filter((_, idx) => idx !== i));

  // Валідація та побудова
  const { segments, points, error } = useMemo(() => {
    const pts = rows.map((r) => ({ x: num(r.x), y: num(r.y) }));
    if (pts.length < 2) return { error: 'Потрібно щонайменше 2 вузли.' };
    if (pts.some((p) => isNaN(p.x) || isNaN(p.y))) return { error: 'Усі значення мають бути числами.' };
    pts.sort((a, b) => a.x - b.x);
    for (let i = 0; i < pts.length - 1; i++)
      if (pts[i].x === pts[i + 1].x) return { error: 'Значення x мають бути різними.' };
    return { segments: buildQuadraticSpline(pts, mode), points: pts };
  }, [rows, mode]);

  const qx = num(query);
  const qy = segments && !isNaN(qx) ? evalSpline(segments, qx) : null;

  const kb = Platform.select({ ios: 'numbers-and-punctuation', default: 'numeric' });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Інтерполяція квадратичними сплайнами</Text>
        <Text style={styles.sub}>S_i(x) = a_i + b_i(x − x_i) + c_i(x − x_i)²</Text>

        {/* Приклади */}
        <View style={styles.rowWrap}>
          {Object.keys(PRESETS).map((k) => (
            <TouchableOpacity key={k} style={styles.chip} onPress={() => setRows(PRESETS[k])}>
              <Text style={styles.chipText}>{k}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Крайова умова */}
        <Text style={styles.label}>Додаткова (крайова) умова</Text>
        <View style={styles.rowWrap}>
          {[['linear', 'c₀ = 0'], ['zero', "S'(x₀) = 0"]].map(([k, t]) => (
            <TouchableOpacity key={k} style={[styles.chip, mode === k && styles.chipActive]} onPress={() => setMode(k)}>
              <Text style={[styles.chipText, mode === k && styles.chipTextActive]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Вузли */}
        <Text style={styles.label}>Вузли інтерполяції</Text>
        {rows.map((r, i) => (
          <View key={i} style={styles.pointRow}>
            <Text style={styles.idx}>{i}</Text>
            <TextInput style={styles.input} value={r.x} onChangeText={(v) => setCell(i, 'x', v)}
              keyboardType={kb} placeholder="x" />
            <TextInput style={styles.input} value={r.y} onChangeText={(v) => setCell(i, 'y', v)}
              keyboardType={kb} placeholder="y" />
            <TouchableOpacity style={styles.del} onPress={() => delRow(i)}>
              <Text style={styles.delText}>✕</Text>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={styles.btn} onPress={addRow}>
          <Text style={styles.btnText}>+ Додати вузол</Text>
        </TouchableOpacity>

        {error ? (
          <Text style={styles.error}>{error}</Text>
        ) : (
          <>
            <Text style={styles.label}>Графік</Text>
            <View style={styles.card}>
              <Chart segments={segments} points={points} width={chartWidth} />
            </View>

            <Text style={styles.label}>Обчислити S(x)</Text>
            <View style={styles.pointRow}>
              <TextInput style={[styles.input, { flex: 1 }]} value={query} onChangeText={setQuery}
                keyboardType={kb} placeholder={`x ∈ [${fmt(points[0].x)}; ${fmt(points[points.length - 1].x)}]`} />
            </View>
            {query !== '' && (
              <Text style={styles.result}>
                {qy === null ? 'x поза проміжком інтерполяції' : `S(${fmt(qx)}) = ${fmt(qy)}`}
              </Text>
            )}

            <Text style={styles.label}>Коефіцієнти сплайна</Text>
            <View style={styles.card}>
              <View style={styles.tr}>
                {['i', '[xᵢ; xᵢ₊₁]', 'a', 'b', 'c'].map((h, k) => (
                  <Text key={h} style={[styles.td, styles.th, k === 1 && { flex: 2 }]}>{h}</Text>
                ))}
              </View>
              {segments.map((s, i) => (
                <View key={i} style={styles.tr}>
                  <Text style={styles.td}>{i}</Text>
                  <Text style={[styles.td, { flex: 2 }]}>[{fmt(s.x0)}; {fmt(s.x1)}]</Text>
                  <Text style={styles.td}>{fmt(s.a)}</Text>
                  <Text style={styles.td}>{fmt(s.b)}</Text>
                  <Text style={styles.td}>{fmt(s.c)}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <StatusBar barStyle="dark-content" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f9fafb' },
  container: { padding: 16, maxWidth: 720, width: '100%', alignSelf: 'center', paddingBottom: 48 },
  title: { fontSize: 20, fontWeight: '700', color: '#111827', marginTop: Platform.OS === 'android' ? 24 : 8 },
  sub: { fontSize: 13, color: '#6b7280', marginBottom: 12, marginTop: 4 },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginTop: 16, marginBottom: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: '#e5e7eb' },
  chipActive: { backgroundColor: '#2563eb' },
  chipText: { color: '#374151', fontSize: 13 },
  chipTextActive: { color: '#fff' },
  pointRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  idx: { width: 18, color: '#6b7280', textAlign: 'center' },
  input: {
    flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db',
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15,
  },
  del: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#fee2e2', alignItems: 'center', justifyContent: 'center' },
  delText: { color: '#dc2626', fontWeight: '700' },
  btn: { backgroundColor: '#2563eb', borderRadius: 8, paddingVertical: 10, alignItems: 'center', marginTop: 6 },
  btnText: { color: '#fff', fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 8, borderWidth: 1, borderColor: '#e5e7eb' },
  error: { color: '#dc2626', marginTop: 16, fontWeight: '600' },
  result: { fontSize: 16, fontWeight: '600', color: '#111827', marginTop: 4 },
  tr: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  td: { flex: 1, fontSize: 12, color: '#374151', textAlign: 'center' },
  th: { fontWeight: '700', color: '#111827' },
});
