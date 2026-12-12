---
layout: page
title: About Me
home_split: true
description: 金才淇，复旦大学经济学院博士生，研究国际贸易、企业创新与创新药产业。Caiqi Jin, Ph.D. student at Fudan University.
---

<div class="academic-profile home-split">
  <section class="home-intro profile-language" lang="zh-CN" aria-labelledby="profile-zh">
    <img class="profile-portrait" src="/images/CAIQI.jpg" alt="金才淇的个人形象照 / Portrait of Caiqi Jin" width="990" height="1440">
    <h1 id="profile-zh">金才淇 <span lang="en">Caiqi Jin</span></h1>
    <p>欢迎访问我的学术主页！我是复旦大学经济学院产业经济学博士生，也可以叫我 William。我的研究主要围绕国际贸易、企业创新与创新药产业展开。</p>
    <p>目前，我关注中国创新药产业为何崛起，重点研究产业链的演化及其制度环境。我也关注创新药研发中企业如何实现从 0 到 1 的突破，以理解原始创新形成的机制与路径。在研究方法上，我运用应用微观计量方法开展因果推断，并探索人工智能智能体在研究流程中的应用。</p>
    <p>欢迎就相关研究问题交流，也期待与不同领域的研究者开展合作。</p>
    <p class="profile-motto">路漫漫其修远兮，吾将上下而求索。</p>
    <nav class="profile-links" aria-label="个人主页栏目">
      <a href="/biography/">教育经历</a>
      <a href="/publications/">发表成果</a>
      <a href="mailto:{{ site.owner.email | escape }}">联系我</a>
      {% if site.owner.cv %}<a href="{{ site.owner.cv | escape }}">简历</a>{% endif %}
      {% if site.owner.github %}<a href="https://github.com/{{ site.owner.github | escape }}">GitHub</a>{% endif %}
    </nav>
  </section>

  <figure class="home-population" lang="en" aria-labelledby="gravity-title">
    <figcaption>
      <span class="gravity-kicker">Shanghai &nbsp; / &nbsp; 2026</span>
      <h2 id="gravity-title">Urban Gravity</h2>
      <div class="gravity-weather" role="group" aria-label="Shanghai scenery" hidden>
        <select aria-label="Season" id="gravity-season">
          <option value="spring">Spring</option>
          <option value="summer">Summer</option>
          <option value="autumn">Autumn</option>
          <option value="winter">Winter</option>
        </select>
        <select aria-label="Time of day" id="gravity-period">
          <option value="morning">Morning</option>
          <option value="noon">Noon</option>
          <option value="evening">Evening</option>
          <option value="night">Night</option>
        </select>
        <button type="button" aria-pressed="true" aria-label="Follow Shanghai time" title="Follow Shanghai time">Auto</button>
      </div>
    </figcaption>
    <div class="gravity-poster">
      <img src="/images/shanghai-gravity.webp?v=seasons1" width="1420" height="1469" alt="Shanghai’s estimated population density in 2026. Arcs show simulated economic links between population centers.">
      <span>Simulated flows · Distance decay β = 1.2</span>
    </div>
    <div class="gravity-scene" hidden>
      <canvas class="gravity-view" tabindex="0" role="img" aria-label="Shanghai population relief with simulated economic links. Drag or use the arrow keys to rotate. Click a center or press Enter to explore its links. Press Home to reset the view."></canvas>
      <div class="gravity-tools">
        <button class="gravity-motion" type="button" aria-label="Pause motion" title="Pause motion"></button>
        <button class="gravity-expand" type="button" aria-label="Expand view" title="Expand view"></button>
      </div>
      <div class="gravity-controls">
        <div class="gravity-meta">
          <details class="gravity-info">
            <summary>Simulated flows</summary>
            <div class="gravity-note">
              <strong>How the model works</strong>
              <p>Height shows estimated population density. Each of the 32 centers represents people living closer to it than to any other center.</p>
              <p><i>Fᵢⱼ ∝ Pᵢ Pⱼ / dᵢⱼ<sup>β</sup></i></p>
              <p>Larger populations strengthen links. Raising β favors nearby centers. Mean distance weights each pair by its simulated flow.</p>
              <p>Auto follows Shanghai time. Seasons and light change the scenery only.</p>
            </div>
          </details>
          <span class="gravity-hint">Drag to rotate · Select a center</span>
          <button class="gravity-clear" type="button" hidden>All centers</button>
        </div>
        <div class="gravity-values">
          <label for="gravity-beta">Distance decay <span>β</span> <output id="gravity-value" for="gravity-beta">1.2</output></label>
          <input id="gravity-beta" type="range" min="0" max="3" step="0.1" value="1.2" aria-describedby="gravity-mean">
          <span id="gravity-mean">Mean distance <output for="gravity-beta"></output></span>
        </div>
      </div>
    </div>
  </figure>

  <section class="home-english profile-language" lang="en" aria-labelledby="profile-en">
    <h2 id="profile-en">Caiqi Jin</h2>
    <p>Welcome to my academic homepage! I am a Ph.D. student in Industrial Economics at the School of Economics, Fudan University. I also go by William. My research focuses on international trade, firm innovation, and the innovative pharmaceutical industry.</p>
    <p>I study the rise of China’s innovative pharmaceutical industry, focusing on how its value chains have evolved and the institutions that have shaped them. I am also interested in how firms make initial breakthroughs in drug R&amp;D and how original innovation takes shape. I use applied microeconometric methods for causal inference and explore how AI agents can support the research process.</p>
    <p>I welcome conversations about these topics and opportunities to collaborate across fields.</p>
    <p class="profile-motto">The road ahead is long. I will keep seeking.</p>
    <nav class="profile-links" aria-label="Profile pages">
      <a href="/biography/">Biography</a>
      <a href="/publications/">Publications</a>
      <a href="mailto:{{ site.owner.email | escape }}">Contact</a>
      {% if site.owner.cv %}<a href="{{ site.owner.cv | escape }}">CV</a>{% endif %}
      {% if site.owner.github %}<a href="https://github.com/{{ site.owner.github | escape }}">GitHub</a>{% endif %}
    </nav>
  </section>
</div>

