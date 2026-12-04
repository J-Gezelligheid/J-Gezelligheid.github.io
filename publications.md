---
layout: page
permalink: /publications/index.html
title: Publications
description: 金才淇的论文与评论文章 / Research and commentary by Caiqi Jin
---

<link rel="stylesheet" href="/assets/css/academic-profile.css">

<div class="academic-profile publication-page">
  <h1><span lang="zh-CN">发表成果</span> <span lang="en">/ Publications</span></h1>
  <section aria-labelledby="research-articles">
    <h2 id="research-articles"><span lang="zh-CN">学术论文</span> <span lang="en">/ Research Articles</span></h2>
    <ul class="publication-list">
{% for paper in site.data.publications.articles %}{% include publication-entry.html paper=paper %}{% endfor %}
    </ul>
  </section>
  <section aria-labelledby="commentary">
    <h2 id="commentary"><span lang="zh-CN">评论文章</span> <span lang="en">/ Commentary</span></h2>
    <ul class="publication-list">
{% for paper in site.data.publications.commentary %}{% include publication-entry.html paper=paper %}{% endfor %}
    </ul>
  </section>
</div>
