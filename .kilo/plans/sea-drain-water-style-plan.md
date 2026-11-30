# SeaDrain 水表示スタイル切替プラン

## 方針
この切替は「地形をSurface/Solidにする」機能ではなく、海水の見せ方だけを変更する。

地形の形状切替:

```txt
Surface: 地表だけの面
Solid:   地表 + 側面 + 底面
```

SeaDrainの水表示切替:

```txt
Surface Water: 透明な水面plane
Depth Water:   深度に応じた海面カラー
```

TerrainShapeとWaterStyleは独立した2軸にする。

```txt
                 Surface Water   Depth Water
Terrain Surface       ○              ○
Terrain Solid         ○              ○
```

## 目的
現在のSeaDrainに、サイドバーから海水の見た目を切り替えるボタンを追加する。

- `surface`: 現在の透明な水面plane
- `depth`: 参考実装風の水深グラデーション

排水の水位、再生、リセット、最低水位は共通のまま利用する。

## 責務

### TerrainModel
地形だけを所有する。

- DEM geometry
- Surface / Solid形状
- 空中写真texture
- surface material / base material
- 海水の状態や表示styleは持たない

### SeaDrainPlugin
排水と海水だけを所有する。

- seaLevel
- minSeaLevel
- playing / reset
- 水表示style
- 水面meshまたは水深shader

### 依存方向
```txt
AppModel
├─ TerrainModel
│   └─ geometry / materials / texture / shape
└─ SeaDrainPlugin
    └─ terrainの公開API / geometry rangeを読む
```

`TerrainModel` は `SeaDrainPlugin` を参照しない。

## 水表示モード

### 1. Surface Water
現在の挙動を維持する。

```txt
地形 + 半透明PlaneGeometry
```

- photoが見える
- 水面は単色・半透明
- 回転時は海面planeとして見える
- height = seaLevel

### 2. Depth Water
参考実装風に、海面部分だけ深度色を付ける。

```txt
vHeight < seaLevel → 水深カラー
vHeight >= seaLevel → discard
```

- geometryの水中頂点を `max(elevation, seaLevel)` へClampし水面を平坦化
- 浅い部分は明るい水色
- 深い部分は暗い青
- 1000m単位などの薄い等深線
- 海面上の地形は元のterrain meshをそのまま表示
- 水中のterrainはdepth shaderが覆う

写真はDepth Water shader内で再描画しない。陸地写真は既存TerrainModel materialに任せ、shaderは海面以下だけを担当することで暗化を防ぐ。

## Surface / Solidとの組合せ

### Terrain Surface + Depth Water
- 海面shaderは平坦化表示
- 排水前は薄い地形面だが、水面表示自体は参照風

### Terrain Solid + Depth Water
- 海面shaderで水面を表現
- Terrainの側面・底面が残り、土台としての厚みを維持

回転時にSolidの側面を水面shaderが隠さないよう、plugin側で深度関係を確認する。

## UI
SeaDrainControlsまたはサイドバー内のSeaDrainセクションへ追加。

```txt
水の見た目
[ Surface ] [ Depth ]
```

- `Surface`: 透明水面
- `Depth`: 深度カラー
- 共通`ToggleButton`を利用
- `aria-pressed`はToggleButtonへ集約
- 状態はSeaDrainPlugin.waterStyle signalに保持

## データ連携

### Terrain公開API
SeaDrainが必要なものだけ公開する。

- geometry range / 水平サイズ
- geometry
- sea drainがshaderへ渡す標高attribute

可能ならSeaDrainPluginがmaterialを直接触らない。水面meshやshader materialはpluginが所有する。

### Geometry attribute
Depth Water shader向けに必要な場合のみ、geometryへ以下を持たせる。

```txt
aElev  = 標高(m)
aSlope = 傾斜計算値
```

属性追加は地形geometryの責務として扱えるが、SeaDrain名は使わない。

## 実装順序
1. 既存SeaDrainの水面planeを崩さず、水style signalとUIを追加
2. Depth Water shaderをSeaDrainPlugin内へ実装
3. Surface WaterとDepth Waterのmesh/materialをmodeで切替
4. TerrainのSolid/Surfaceと全4組合せを確認
5. 写真が暗くならないことを確認
6. 水位下降・リセット・最低標高・source変更を確認
7. dispose / viewer再attach / geometry再生成後の参照を確認
8. `git diff --check` と利用可能な型チェックを実行

## 旧stashとの関係
`stash@{0} sea-drain-toggle` は旧検討。

- そのまま`stash pop`しない
- 必要なshader/UI案だけ参照
- 現在のSurface/Solidとtexture ownership refactorを優先
- 水のstyleのみを現在のSeaDrainへ再実装

## 検証項目
- Surface Waterは現在の透明水面と同じ
- Depth Waterは海面を平坦化し、水深色を表示
- 写真の明るさがSurface/Depthで変わらない
- 地形Solid/Solid切替後も水面が再同期
- 0mから最低標高まで排水しても落ちない
- 0mへreset後にshader uniformが戻る
- GSI / Terrarium / merged切替後も動く
- terrain shape切替後もplugin materialが残留しない
