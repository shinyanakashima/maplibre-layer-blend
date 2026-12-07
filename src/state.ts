import type {BlendMode} from './blendModes';
import type {ColormapId} from './ndvi';

export interface LayerState {
  visible: boolean;
  /** 左画面（通常合成）の不透明度 */
  opacityLeft: number;
  /** 右画面（Layer Blend）の不透明度 */
  opacityRight: number;
  /** 右画面のブレンドモード（左画面は常に normal） */
  blend: BlendMode;
}

export interface View {
  center: [number, number];
  zoom: number;
  bearing?: number;
  pitch?: number;
}

export interface Scenario {
  id: string;
  tab: string;
  title: string;
  base: string;
  /** 下から上への描画順 */
  order: string[];
  target: string;
  layers: Record<string, Partial<LayerState>>;
  colormap?: ColormapId;
  view: View;
  lead: string;
  points: string[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'demo1',
    tab: 'デモ1',
    title: '航空写真 × 陰影起伏図',
    base: 'photo',
    order: ['relief', 'slope', 'hillshade'],
    target: 'hillshade',
    layers: {
      hillshade: {visible: true, opacityLeft: 0.5, opacityRight: 1, blend: 'multiply'}
    },
    view: {center: [142.93, 42.87], zoom: 11.4},
    lead: '日高山脈のふもとから十勝平野にかけて、航空写真に陰影起伏図を重ねています。',
    points: [
      '左は透明度 0.5 で重ねた通常の表示です。陰影の灰色が全体にかかるので、畑や森の色がくすんで見えます。',
      '右は乗算です。平らな場所や日の当たる斜面では写真の色がそのまま残り、影になる斜面だけが暗くなります。',
      '「輝度」にすると、写真の色に陰影の明暗が乗ります。「カラー」は上に重ねたレイヤーの色を使うため、灰色の陰影を上に置くと写真が白黒になります。',
      '色別標高図を表示して陰影起伏図より上に移し、「カラー」にすると、陰影の明暗に標高の色が付きます。重ねる順番で結果が変わる例です。'
    ]
  },
  {
    id: 'demo2',
    tab: 'デモ2',
    title: '航空写真 × NDVI',
    base: 'photo',
    order: ['ndvi'],
    target: 'ndvi',
    colormap: 'rdylgn',
    layers: {
      ndvi: {visible: true, opacityLeft: 0.6, opacityRight: 1, blend: 'color'}
    },
    view: {center: [143.13, 42.93], zoom: 12.4},
    lead: '帯広市周辺の畑作地帯に、Sentinel-2（2025年6月24日撮影）から計算した植生指数 NDVI を色付けして重ねています。',
    points: [
      '右は「カラー」です。NDVI の色を写真の明暗に乗せるので、畑の区画や防風林の様子が見えたままになります。',
      'ブレンドした後の色は凡例の色と一致しません。NDVI の値は、地図の左下に出るカーソル位置の数値で確認してください。',
      '「乗算」では暗い畑ほど色の違いが分かりにくくなり、「スクリーン」では全体が白っぽくなります。'
    ]
  },
  {
    id: 'demo3',
    tab: 'デモ3',
    title: '背景地図 × 道路・河川',
    base: 'photo',
    order: ['water', 'rivers', 'roads'],
    target: 'roads',
    layers: {
      water: {visible: true, opacityLeft: 0.6, opacityRight: 0.6, blend: 'normal'},
      rivers: {visible: true, opacityLeft: 0.8, opacityRight: 1, blend: 'screen'},
      roads: {visible: true, opacityLeft: 0.8, opacityRight: 1, blend: 'screen'}
    },
    view: {center: [143.2, 42.925], zoom: 13.2},
    lead: '帯広の市街地と十勝川の周辺で、OpenStreetMap の道路と河川を航空写真に重ねています。',
    points: [
      '右は「スクリーン」です。線が必ず下の写真より明るくなるので、森や河川敷のような暗い場所では線がよく目立ちます。',
      '反対に、明るい市街地では線が白っぽくなり、道路の種類ごとの色の違いは左より分かりにくくなります。',
      '背景を「ダーク」に切り替えると、線の色がほぼそのまま見えます。スクリーンでは黒い部分は色が変わらないためです。',
      '河川を「オーバーレイ」にして道路との順番を入れ替えると、橋の部分の色が変わります。スクリーン同士や乗算同士なら、順番を入れ替えても結果は同じです。'
    ]
  },
  {
    id: 'free',
    tab: '自由',
    title: 'すべてのレイヤー',
    base: 'photo',
    order: ['relief', 'slope', 'hillshade', 'ndvi', 'water', 'buildings', 'rivers', 'roads'],
    target: 'hillshade',
    colormap: 'rdylgn',
    layers: {},
    view: {center: [143.05, 42.92], zoom: 10.5},
    lead: '用意したレイヤーをすべて使えます。表示するレイヤーや重ねる順番、モードを自由に組み合わせてください。',
    points: ['レイヤー名をクリックして選ぶと、そのレイヤーのブレンドモード・透明度・重ねる順番を変えられます。']
  }
];

export const DEFAULT_LAYER: LayerState = {visible: false, opacityLeft: 1, opacityRight: 1, blend: 'normal'};

export interface AppState {
  scenarioId: string;
  base: string;
  order: string[];
  target: string;
  layers: Record<string, LayerState>;
  colormap: ColormapId;
  compareMode: 'split' | 'swipe';
  swipe: number;
}

export function scenarioState(s: Scenario, ids: string[], prev?: AppState): AppState {
  const layers: Record<string, LayerState> = {};
  for (const id of ids) layers[id] = {...DEFAULT_LAYER, ...s.layers[id]};
  const order = [...s.order, ...ids.filter((id) => !s.order.includes(id))];
  return {
    scenarioId: s.id,
    base: s.base,
    order,
    target: s.target,
    layers,
    colormap: s.colormap ?? prev?.colormap ?? 'rdylgn',
    compareMode: prev?.compareMode ?? (window.matchMedia('(max-width: 760px)').matches ? 'swipe' : 'split'),
    swipe: prev?.swipe ?? 0.5
  };
}
