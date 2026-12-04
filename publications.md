---
layout: page
permalink: /publications/index.html
title: Publications
description: 金才淇的论文与评论文章 / Research and commentary by Caiqi Jin
---

<link rel="stylesheet" href="/assets/css/academic-profile.css">

<div class="academic-profile">
  <header class="profile-heading">
    <p class="profile-kicker">PUBLICATIONS</p>
    <h1>发表成果 <span lang="en">/ Publications</span></h1>
  </header>
  <section aria-labelledby="research-articles">
    <h2 id="research-articles">学术论文 <span lang="en">/ Research Articles</span></h2>
    {% for paper in site.data.publications.articles %}{% include publication-entry.html paper=paper %}{% endfor %}
  </section>
  <section aria-labelledby="commentary">
    <h2 id="commentary">评论文章 <span lang="en">/ Commentary</span></h2>
    {% for paper in site.data.publications.commentary %}{% include publication-entry.html paper=paper %}{% endfor %}
  </section>
</div>
