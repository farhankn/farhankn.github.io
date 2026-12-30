---
layout: default
title: About
description: Mohammed Farhan is a security engineer at Amazon in Dublin, working on product security, cloud security and penetration testing.
permalink: /about/
---
{% assign me = site.data.profile %}
{% assign first = 2017 %}
{% assign month = site.time | date: "%m" | plus: 0 | divided_by: 12.0 %}
{% assign now = site.time | date: "%Y" | plus: month %}
{% assign span = now | minus: first %}
{% assign last = site.time | date: "%Y" | plus: 0 %}
<div class="cv">
<header>
    <h1>{{ me.name }}</h1>
    <p class="lead">{{ me.headline }}</p>
    <p class="cv-links"><a href="https://www.linkedin.com/in/{{ site.author.linkedin }}">LinkedIn</a> <a href="https://github.com/{{ site.author.github }}">GitHub</a> <a href="https://twitter.com/{{ site.author.twitter }}">Twitter</a> <a href="{{ '/writeups/' | relative_url }}">Writeups</a></p>
</header>

<section aria-labelledby="about">
    <h2 id="about">About</h2>
    {% for p in me.about %}<p>{{ p }}</p>
    {% endfor %}
</section>

<section aria-labelledby="experience">
    <h2 id="experience">Experience</h2>
    <nav class="cv-time" aria-label="Career timeline">
        {% for r in me.roles %}{% assign to = r.to | default: now %}{% assign left = r.from | minus: first | times: 100 | divided_by: span %}{% assign width = to | minus: r.from | times: 100 | divided_by: span %}
        <a href="#{{ r.id }}" data-role="{{ r.id }}"><span>{{ r.org }}</span><span class="track"><span class="bar" style="left:{{ left | round: 2 }}%;width:{{ width | round: 2 }}%"></span></span></a>
        {% endfor %}
        <div class="years" aria-hidden="true"><span></span><span class="track">{% for y in (first..last) %}{% assign left = y | minus: first | times: 100 | divided_by: span %}<span style="left:{{ left | round: 2 }}%"{% assign odd = forloop.index0 | modulo: 3 %}{% unless odd == 0 %} class="minor"{% endunless %}>{{ y }}</span>{% endfor %}</span></div>
    </nav>
    <div class="cv-pick" id="cv-pick" hidden>
        <p id="cv-pick-label">Pick a skill to see where I have used it</p>
        <div role="group" aria-labelledby="cv-pick-label">
            <button type="button" data-area="" aria-pressed="true">Everything</button>
            {% for a in me.areas %}<button type="button" data-area="{{ a.id }}" aria-pressed="false">{{ a.title }}</button>
            {% endfor %}
        </div>
        <p id="cv-found" role="status"></p>
    </div>
    {% for r in me.roles %}
    <article class="cv-row" id="{{ r.id }}" tabindex="-1">
        <p class="when">{{ r.when }}</p>
        <div>
            <h3>{{ r.org }}<span>, {{ r.title }}</span></h3>
            <p class="where">{{ r.where }}</p>
            <ul>{% for p in r.points %}<li data-areas="{{ p.areas | join: ' ' }}">{{ p.text }}</li>{% endfor %}</ul>
        </div>
    </article>
    {% endfor %}
</section>

<section aria-labelledby="skills">
    <h2 id="skills">Skills</h2>
    {% for a in me.areas %}<div class="cv-row"><h3 class="when">{{ a.title }}</h3><p data-skills="{{ a.id }}">{{ a.skills | join: ", " }}</p></div>
    {% endfor %}
</section>

<section aria-labelledby="certifications">
    <h2 id="certifications">Certifications</h2>
    {% for c in me.certifications %}<div class="cv-row"><p class="when">{{ c.short }}</p><p>{{ c.name }}, <span class="muted">{{ c.by }}</span></p></div>
    {% endfor %}
</section>

<section aria-labelledby="research">
    <h2 id="research">Research and recognition</h2>
    {% for r in me.research %}<div class="cv-row"><p class="when">{% if r.url %}<a href="{{ r.url }}">{{ r.title }}</a>{% else %}{{ r.title }}{% endif %}</p><p>{{ r.text }}</p></div>
    {% endfor %}
</section>

<section aria-labelledby="writing">
    <h2 id="writing">Writing</h2>
    {% assign shown = 0 %}{% for post in site.posts %}{% if shown < 5 %}{% if post.categories contains "tutorials" or post.categories contains "writeups" %}{% assign shown = shown | plus: 1 %}<div class="cv-row"><p class="when">{{ post.date | date: "%b %Y" }}</p><p><a href="{{ post.url | relative_url }}">{{ post.title }}</a></p></div>
    {% endif %}{% endif %}{% endfor %}
    <p>I also keep <a href="{{ '/interview/' | relative_url }}">security interview notes</a> with diagrams and demos.</p>
</section>

<section aria-labelledby="projects">
    <h2 id="projects">Earlier projects</h2>
    {% for p in me.projects %}<div class="cv-row"><h3 class="when">{{ p.title }}</h3><p>{{ p.text }}</p></div>
    {% endfor %}
</section>

<section aria-labelledby="education">
    <h2 id="education">Education</h2>
    {% for e in me.education %}<div class="cv-row"><p class="when">{{ e.when }}</p><p><strong>{{ e.title }}</strong>, <span class="muted">{{ e.place }}</span></p></div>
    {% endfor %}
</section>

<section aria-labelledby="community">
    <h2 id="community">Competitions and community</h2>
    <ul>{% for c in me.community %}<li>{{ c }}</li>{% endfor %}</ul>
</section>

<blockquote><p>{{ me.quote.text }}</p><footer>{{ me.quote.by }}</footer></blockquote>
</div>
<script defer src="{{ '/assets/js/about.js' | relative_url }}"></script>
