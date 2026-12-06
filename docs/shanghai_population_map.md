# 上海人口密度图

首页展示上海市 2026 年人口密度微浮雕。图面仅展示英文标题与地图，引用保存在 WebP 的 XMP 元数据及 `images/shanghai-population-credits.txt`。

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
