(() => {
  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function isSafeHttpUrl(value) {
    if (!value) return false;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function initScrollProgress() {
    const bar = document.querySelector('.scroll-progress');
    if (!bar || prefersReducedMotion) return;

    let ticking = false;
    const update = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  function initHeroEntrance() {
    const hero = document.querySelector('.hero');
    if (!hero) return;

    if (prefersReducedMotion) {
      hero.classList.add('is-ready');
      return;
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        hero.classList.add('is-ready');
      });
    });
  }

  function initScrollReveal() {
    const targets = Array.from(document.querySelectorAll('[data-reveal]'));
    if (!targets.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      for (const el of targets) {
        el.classList.add('is-visible');
      }
      return;
    }

    const staggerContainers = document.querySelectorAll('.workgrid, .campaigns');
    for (const container of staggerContainers) {
      const children = container.querySelectorAll('[data-reveal]');
      children.forEach((child, idx) => {
        const delay = Math.min(idx * 60, 240);
        child.style.setProperty('--delay', `${delay}ms`);
      });
    }

    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      if (rect.top < viewportHeight * 0.92) {
        el.classList.add('is-visible');
      }
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );

    for (const el of targets) {
      if (!el.classList.contains('is-visible')) {
        observer.observe(el);
      }
    }
  }

  function initNavActive() {
    const navLinks = Array.from(document.querySelectorAll('.navlinks a[href^="#"]'));
    if (!navLinks.length || !('IntersectionObserver' in window)) return;

    const sectionMap = new Map();
    for (const link of navLinks) {
      const id = link.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (target) {
        sectionMap.set(target, link);
      }
    }

    if (!sectionMap.size) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          for (const link of navLinks) {
            link.classList.remove('is-active');
          }
          const activeLink = sectionMap.get(entry.target);
          if (activeLink) {
            activeLink.classList.add('is-active');
          }
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );

    for (const section of sectionMap.keys()) {
      observer.observe(section);
    }
  }

  function initMetricCountUp() {
    const metricsContainer = document.querySelector('#results .metrics');
    if (!metricsContainer || prefersReducedMotion || !('IntersectionObserver' in window)) return;

    const counters = Array.from(metricsContainer.querySelectorAll('[data-count]')).map((el) => ({
      el,
      target: parseFloat(el.dataset.count),
      decimals: parseInt(el.dataset.decimals || '0', 10),
      suffix: el.dataset.suffix || ''
    }));
    if (!counters.length) return;

    const formatValue = (num, decimals, suffix) => {
      const fixed = num.toFixed(decimals);
      const formatted = decimals > 0 ? fixed.replace('.', ',') : fixed;
      return `${formatted}${suffix}`;
    };

    const setCountersProgress = (factor) => {
      for (const { el, target, decimals, suffix } of counters) {
        el.textContent = formatValue(target * factor, decimals, suffix);
      }
    };

    let rafId = 0;
    let inView = false;

    const stopAnimation = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const animateCounters = () => {
      stopAnimation();
      const duration = 900;
      const start = performance.now();

      const step = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCountersProgress(eased);

        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          setCountersProgress(1);
          rafId = 0;
        }
      };

      rafId = window.requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !inView) {
            inView = true;
            animateCounters();
          } else if (!entry.isIntersecting && inView) {
            inView = false;
            stopAnimation();
            setCountersProgress(0);
          }
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(metricsContainer);
  }

  async function loadPortfolioProjects() {
    const url = window.SHERINA_SUPABASE_URL;
    const anonKey = window.SHERINA_SUPABASE_ANON_KEY;

    if (
      !url ||
      !anonKey ||
      url.includes('PASTE_') ||
      anonKey.includes('PASTE_') ||
      !window.supabase
    ) {
      return;
    }

    const client = window.supabase.createClient(url, anonKey);
    const { data, error } = await client
      .from('projects')
      .select('id,title,brand,category,description,views,thumbnail_path,video_path,video_url')
      .eq('is_published', true)
      .order('created_at', { ascending: false });

    if (error || !data?.length) return;

    const grid = document.querySelector('.workgrid');
    if (!grid) return;

    for (const project of data) {
      const article = document.createElement('article');
      article.className = 'work';

      const thumbUrl = project.thumbnail_path
        ? client.storage.from('ugc-media').getPublicUrl(project.thumbnail_path).data.publicUrl
        : '';

      const videoHref = isSafeHttpUrl(project.video_url)
        ? project.video_url
        : project.video_path
          ? client.storage.from('ugc-media').getPublicUrl(project.video_path).data.publicUrl
          : '';

      if (thumbUrl) {
        const media = document.createElement(videoHref ? 'a' : 'div');
        media.className = 'work-media';
        if (videoHref) {
          media.href = videoHref;
          media.target = '_blank';
          media.rel = 'noopener noreferrer';
        }

        const img = document.createElement('img');
        img.src = thumbUrl;
        img.alt = project.title || 'Portfolio thumbnail';
        img.loading = 'lazy';
        img.decoding = 'async';
        media.appendChild(img);

        if (videoHref) {
          const cue = document.createElement('span');
          cue.className = 'work-cue';
          cue.setAttribute('aria-hidden', 'true');
          cue.textContent = 'Play Video ↗';
          media.appendChild(cue);
        }

        article.appendChild(media);
      }

      const body = document.createElement('div');
      body.className = 'work-body';

      const heading = document.createElement('h3');
      heading.textContent = project.title;
      body.appendChild(heading);

      const metaText = [project.brand, project.category].filter(Boolean).join(' · ');
      if (metaText) {
        const meta = document.createElement('p');
        meta.textContent = metaText;
        body.appendChild(meta);
      }

      if (project.views) {
        const views = document.createElement('div');
        views.className = 'views';
        views.textContent = project.views;
        body.appendChild(views);
      }

      if (project.description) {
        const desc = document.createElement('p');
        desc.textContent = project.description;
        body.appendChild(desc);
      }

      if (videoHref) {
        const link = document.createElement('a');
        link.className = 'btn work-link';
        link.href = videoHref;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Watch video ';

        const arrow = document.createElement('span');
        arrow.className = 'arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        link.appendChild(arrow);

        body.appendChild(link);
      }

      article.appendChild(body);
      grid.appendChild(article);
    }
  }

  if (!prefersReducedMotion) {
    document.documentElement.classList.add('js-motion');
  }

  initScrollProgress();
  initHeroEntrance();
  initScrollReveal();
  initNavActive();
  initMetricCountUp();

  loadPortfolioProjects().catch((err) => {
    console.warn('Portfolio projects could not be loaded', err);
  });
})();
