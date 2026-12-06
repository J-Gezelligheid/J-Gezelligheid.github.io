# 上海人口密度图

首页展示 2020 年上海市人口密度，使用 WorldPop / CIESIN 的公开模型估算。图像为数据可视化，柱体表示栅格人口密度。

- 人口栅格：[WorldPop 中国 2020 年人口计数数据](https://hub.worldpop.org/geodata/summary?id=29818)，文件 `chn_ppp_2020_1km_Aggregated.tif`，WGS84、30 角秒（约 1 km），单位为人/格。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 边界：[geoBoundaries 中国 ADM1 元数据](https://www.geoboundaries.org/api/current/gbOpen/CHN/ADM1/)，2019 边界，`CHN-ADM1-43563684`，上海要素 `43563684B32591653033375`。原始边界标记为公有领域，来自 geoBoundaries 与 Wikimedia Commons。[源 GeoJSON](https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/CHN/ADM1/geoBoundaries-CHN-ADM1.geojson)。
- 处理：以栅格中心是否位于市界内进行裁切，每格人口除以椭球面面积得到人/km²。保留 7,546 个估算人口大于零的格子。边界使用数据集原有的几何精度。
- 渲染：柱高与颜色使用单调非线性映射，在正值密度的第 99.8 百分位（约 88,781 人/km²）封顶。最低正值使用暖米色，背景透明。显示角度和柱高是制图参数。

将全国栅格与提取出的上海 WGS84 GeoJSON 放入已忽略的 `.local/shanghai/`。使用已安装 `numpy Pillow rasterio shapely pyproj` 的 Python 运行：

```powershell
python scripts/render_population_relief.py --population .local/shanghai/chn_ppp_2020_1km_Aggregated.tif --boundary .local/shanghai/shanghai-full.geojson --output images/shanghai-population-2020.webp
```

用 `--width 2400 --height 2100` 并将输出后缀改为 `.png` 可以另存高分辨率 PNG。更换城市时传入对应的 WGS84 人口计数栅格与城市边界即可。
