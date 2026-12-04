# 2026-12-04 个人简介与论文页更新

- 首页 `index.md`：中文在前、对应英文在后，保留现有研究方向、博士生身份、合作邀请与个人格言；完整教育经历移至 Biography。
- 新增 `biography.md`，固定 `/biography/`，导航新增 Biography。三段学校、专业、学位、起止月均沿用修改前首页，不推断新经历。硕士起始时间原为 2022.06，保留该值。
- `publications.md` 改为题名、英文题名、合作者、期刊及已知年份的条目式展示。去掉引用序号、文献类型标记、卷期页码和整个工作论文 / In Progress 栏目；原文可由 Git 历史回溯。
- 新增 `_data/publications.json`，共 7 篇学术论文、1 篇评论文章；英文题名为本轮阅读译名，不声称期刊官方英译。原有 6 篇论文的中文题名、作者及年份来自修改前论文页，未改变已知事实。
- 《消费新场景建设对企业经营绩效的影响与机制》：正式中文题名、已发表状态、期刊及来源链接由作者本轮确认。公开搜索未取到该记录的其他元数据，期刊链接返回验证码页；未尝试绕过验证。暂不填年份、合作者、卷期或 DOI。来源：https://zglt.cbpt.cnki.net/WKB3/WebPublication/paperDigest.aspx?paperID=596d0cc4-a461-469a-97a1-27944ba51e06 。此前口头简称《消费新场景建设与企业绩效》不用于页面。
- 《破解中国创新药崛起之谜》：与寇宗来合著，期刊《复旦金融评论》，2026 年；核验刊物官网目录与复旦经济学院转载页。官网 https://fisf.fudan.edu.cn/ffr/index/28（列作者、题名和 2026-10-15 日期）；文章 https://fisf.fudan.edu.cn/ffr/content/597 ；学院转载 https://econ.fudan.edu.cn/info/1025/47699.htm 。不同页面日期有差异，公开页仅展示已确认年份。
- 新增 `academic-profile.css`，只作用于这三个页面，中文/英文通过 `lang` 标记；不依赖语言切换脚本，两种语言直接可读。
- Codex with ChatGPT：已读取并按技能检查连接，提升权限重试后本地服务正常，但未启用外部连接，所需浏览器接口未就绪；没有执行 ChatGPT 网页规划/审查。按原主页写法整理中英文简介。CORDIS 工具未暴露，未虚构调用。
- 内容提交 `65fafc4fab4c8f362fffb0e43e9136dcdf5531fb` 已普通快进发布。GitHub Pages run `47307219694`；线上首页、Biography、Publications 的双语结构、3段教育经历、8篇中文在前的成果、导航、旧格式移除与CSS版本均核对通过。
- 构建与部署：https://github.com/J-Gezelligheid/J-Gezelligheid.github.io/actions/runs/47307219694 。本地三页 Liquid 渲染检查通过，离线站点检查0错误。未使用截图级视觉验收代替内容核对。
