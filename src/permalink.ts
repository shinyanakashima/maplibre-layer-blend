import type {Map as MlMap} from 'maplibre-gl';
import {BLEND_MODES, type BlendMode} from './blendModes';
import {BASES} from './layers';
import {COLORMAPS, type ColormapId} from './ndvi';
import {SCENARIOS, scenarioState, type AppState, type View} from './state';

/**
 * 表示状態を URL のクエリで表す（固定リンク）。シナリオの既定値と同じ項目は省き、URL を短く保つ。
 *   demo   シナリオ ID（demo1 / demo2 / demo3 / free）
 *   layer  操作対象のレイヤー
 *   mode   操作対象のブレンドモード
 *   blend  対象以外で既定と異なるモード（id:mode をカンマ区切り）
 *   show   表示するレイヤー（既定と異なる場合のみ、カンマ区切り・下から順）
 *   order  描画順（既定と異なる場合のみ、カンマ区切り・下から順）
 *   ol/or  操作対象の左右の不透明度
 *   base   背景地図
 *   cmap   NDVI のカラーマップ
 *   view   split / swipe
 *   at     zoom/lat/lng/bearing/pitch（地図を動かした場合のみ）
 */

const isMode = (v: string | null): v is BlendMode => !!v && (BLEND_MODES as readonly string[]).includes(v);
const num = (v: string | null, min: number, max: number) => {
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};

export interface Restored {
  state: AppState;
  view: View | null;
}

/** URL から状態を復元する。不正な値は無視してシナリオの既定値を使う */
export function readPermalink(ids: string[], search = location.search): Restored {
  const q = new URLSearchParams(search);
  const scenario = SCENARIOS.find((s) => s.id === q.get('demo')) ?? SCENARIOS[0];
  const state = scenarioState(scenario, ids);

  const order = q.get('order')?.split(',').filter((id) => ids.includes(id));
  if (order?.length) state.order = [...order, ...state.order.filter((id) => !order.includes(id))];

  const show = q.get('show');
  if (show !== null) {
    const visible = show.split(',').filter((id) => ids.includes(id));
    for (const id of ids) state.layers[id].visible = visible.includes(id);
  }

  for (const pair of q.get('blend')?.split(',') ?? []) {
    const [id, mode] = pair.split(':');
    if (ids.includes(id) && isMode(mode)) state.layers[id].blend = mode;
  }

  const layer = q.get('layer');
  if (layer && ids.includes(layer)) state.target = layer;
  const t = state.layers[state.target];
  const mode = q.get('mode');
  if (isMode(mode)) {
    t.blend = mode;
    // show があればそちらを優先。なければモードを指定した対象は表示する
    if (show === null) t.visible = true;
  }
  const ol = num(q.get('ol'), 0, 1);
  const or = num(q.get('or'), 0, 1);
  if (ol !== null) t.opacityLeft = ol;
  if (or !== null) t.opacityRight = or;

  const base = q.get('base');
  if (base && BASES.some((b) => b.id === base)) state.base = base;
  const cmap = q.get('cmap');
  if (cmap && cmap in COLORMAPS) state.colormap = cmap as ColormapId;
  const v = q.get('view');
  if (v === 'split' || v === 'swipe') state.compareMode = v;

  let view: View | null = null;
  const at = q.get('at')?.split('/').map(Number);
  if (at && at.length >= 3 && at.slice(0, 3).every(Number.isFinite)) {
    view = {zoom: at[0], center: [at[2], at[1]], bearing: at[3] || 0, pitch: at[4] || 0};
  }
  return {state, view};
}

/** 現在の状態から固定リンクのクエリを作る */
export function buildPermalink(state: AppState, ids: string[], map: MlMap | null): string {
  const scenario = SCENARIOS.find((s) => s.id === state.scenarioId)!;
  const def = scenarioState(scenario, ids, state);
  const q = new URLSearchParams();
  q.set('demo', state.scenarioId);
  if (state.target !== def.target) q.set('layer', state.target);
  q.set('mode', state.layers[state.target].blend);

  const others = ids.filter((id) => id !== state.target && state.layers[id].blend !== def.layers[id].blend);
  if (others.length) q.set('blend', others.map((id) => `${id}:${state.layers[id].blend}`).join(','));

  // 読み込み時は「既定の表示 ＋ 操作対象」が表示される。それと違う場合だけ show を付ける
  const visible = state.order.filter((id) => state.layers[id].visible).sort();
  const expected = ids.filter((id) => def.layers[id].visible || id === state.target).sort();
  if (visible.join() !== expected.join()) q.set('show', visible.join(','));
  if (state.order.join() !== def.order.join()) q.set('order', state.order.join(','));

  const t = state.layers[state.target];
  const dt = def.layers[state.target];
  if (t.opacityLeft !== dt.opacityLeft) q.set('ol', String(t.opacityLeft));
  if (t.opacityRight !== dt.opacityRight) q.set('or', String(t.opacityRight));
  if (state.base !== def.base) q.set('base', state.base);
  if (state.colormap !== (scenario.colormap ?? 'rdylgn')) q.set('cmap', state.colormap);

  if (map) {
    const c = map.getCenter();
    const sv = scenario.view;
    const moved =
      Math.abs(map.getZoom() - sv.zoom) > 0.01 ||
      Math.abs(c.lng - sv.center[0]) > 1e-4 ||
      Math.abs(c.lat - sv.center[1]) > 1e-4 ||
      Math.abs(map.getBearing() - (sv.bearing ?? 0)) > 0.1 ||
      Math.abs(map.getPitch() - (sv.pitch ?? 0)) > 0.1;
    if (moved) {
      const parts = [map.getZoom().toFixed(2), c.lat.toFixed(5), c.lng.toFixed(5)];
      if (Math.abs(map.getBearing()) > 0.1 || map.getPitch() > 0.1) parts.push(map.getBearing().toFixed(1), map.getPitch().toFixed(1));
      q.set('at', parts.join('/'));
    }
  }
  return `?${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/')}`;
}
