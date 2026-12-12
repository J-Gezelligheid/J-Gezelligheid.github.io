# 上海人口密度图

首页的 Urban Gravity 以 2026 年上海人口估算为地形，叠加空间引力模型的模拟联系。数据署名见 `images/shanghai-population-credits.txt`。

## 交互版

### 四季与时段

默认由浏览器按 `Asia/Shanghai` 读取时钟，每分钟和标签页重新可见时检查。3–5 月为春，6–8 月为夏，9–11 月为秋，12–2 月为冬。Morning 从 05:00 开始，Noon 从 11:00 开始，Evening 从 17:00 开始，Night 从 21:00 开始。这些是固定的美术分段。远景、日月、花叶和萤雪均为装饰，没有接入天气、天文或分季人口数据。

调整任一选择器即进入手动预览。点 Auto 恢复跟随上海时间。光影变化保留相机、选点、β 和播放状态。暂停或启用减少动态效果会同时停止粒子飘动和模拟流动画。静态备用图导出前手动选择 Spring 和 Morning。

### 数据和渲染

以本文下方的上海栅格为输入，从仓库根目录运行以下命令。

```powershell
python scripts/build_shanghai_gravity.py .local/shanghai/worldpop-shanghai-unit-2026.tif
```

- 本次输入 SHA-256 为 `1dee9cc7ba79b82d5c199e68baadf4e5885eee32de92ef4f5db6b5ce08dbdd90`。栅格人口之和为 24,653,925.20。边缘以零填充到 3 的整数倍，3×3 汇总后共 94,805 个正人口格。按所在纬度的 WGS84 椭球面积计算每平方公里人口。高度采用非线性映射，显示上限取正密度第 99.95 百分位。
- 以约 5 公里宽的邻域人口总数为依据，依次选择 32 个中心，中心之间至少相距 11 公里。每个格子的人口分配到最近中心。中心位置和分区均为模型设定。生成的 `assets/data/shanghai-gravity.json` 保存量化后的密度、公里尺度和各中心覆盖人口（四舍五入到人）。
- `assets/js/urban-gravity.js` 使用平面近似直线距离。任意两中心的相对联系强度为 `P_i × P_j / d_ij^β`。弧线亮度表示相对权重，图面弱化或省略很弱的联系。平均联系距离包含全部 496 对中心，按各对模拟强度加权。选中一个中心后只计算与其相连的 31 对。β 是演示参数，动画方向、飞行时间和弧高是视觉设计。
- 全网 β 取 0、1.2 和 3 时，加权平均距离依次为 29.6、21.1 和 14.3 公里。人口数据为模型估算，经济联系为假设情景，不代表观测交易或通勤。
- 拖动或用方向键旋转，点选或按 Enter 切换中心。Home 或双击恢复默认视角，Esc 依次关闭说明、取消选点和退出放大。禁用脚本或数据加载失败时显示 `images/shanghai-gravity.webp`。备用图取自默认参数、减少动态效果模式的画布，浏览器视口 1440×1000，设备像素比 2，使用 `canvas.toDataURL('image/webp', 0.93)` 导出。

## 原始栅格和早期静态版

- 人口和边界使用 [WorldPop Global2 R2025A v1](https://doi.org/10.5258/SOTON/WP00839) 的 2026 年人口模型估算，[上海行政区 691](https://api.worldpop.org/v3/units/691?year=2026)。栅格为 WGS84、3 角秒（赤道处约 100 米）、人/格。2026-12-06 通过 [WorldPop API](https://api.worldpop.org/v3/documentation) 下载上海范围的栅格。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 每格人口除以 WGS84 椭球面面积，得到人/km²。使用原始 3 角秒栅格渲染 793,221 个估算人口大于零的格子，水域和无人口格显示为背景。
- 柱高和浅粉至深紫红的颜色随密度单调增加，在正值密度的第 99.8 百分位（约 40,427 人/km²）封顶。光照、视角和垂直比例是制图参数。

在仓库根目录使用安装了 `numpy Pillow rasterio shapely pyproj` 的 Python 和 `curl.exe`：

```powershell
New-Item -ItemType Directory -Force .local/shanghai
curl.exe --fail --output .local/shanghai/worldpop-shanghai-unit-2026.tif 'https://api.worldpop.org/v3/raster?unit_id=691&year=2026&resolution=100m'
python scripts/render_population_relief.py --population .local/shanghai/worldpop-shanghai-unit-2026.tif --output images/shanghai-population-2026.webp --credits images/shanghai-population-credits.txt
```

如果输入是尚未裁切的 WGS84 人口计数栅格，用 `--boundary` 传入对应的 GeoJSON 边界。
