(function () {
    'use strict';

    /* ============================================================
     *                   sunset_red的web_log!!!
     * ============================================================ */
    const SITE_TITLE = 'sunset_red的web_log!!!';
    const SITE_START = new Date('2026-08-16'); // 建站日期 2026.8.16
    const HRT_DAY = new Date('2026-11-9');// // 2026.11.9

    
    const POSTS = [
        {
            id: 'Error_KV', title: 'Error_KV',
            excerpt: 'Error_KV 未能正确获得 BLOG_KV',
            category: '前端', tags: ['Workers', 'KV', '前端'], date: '2026-08-20', heat: 51, featured: true,
            content: `<h1>hello</h1>`
        }
    ];

    const CATEGORY_ICON = { '全部': 'apps', '前端': 'code', '生活': 'restaurant', 'game': 'sports_esports' };

    
    const $  = (s, c = document) => c.querySelector(s);
    const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
    // esc / plainCodeBlocks 等共享工具来自 sanitize.js（window.BlogHTML）
    const esc = window.BlogHTML.esc;
    const fmtDate = iso => {
        const m = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        return m ? `${m[1]} 年 ${+m[2]} 月 ${+m[3]} 日` : String(iso || '');
    };
    const plainText = html => String(html || '').replace(/<[^>]+>/g, '');
    const plainCodeBlocks = window.BlogHTML.plainCodeBlocks;
    // 字数：优先用服务端计算的 words（/api/posts 不再传正文），离线兜底时从 content 统计
    const countChars = p => p.words != null ? p.words : plainText(p.content).replace(/\s/g, '').length;
    const readMin = p => Math.max(1, Math.round(countChars(p) / 400));
    const fmtWords = n => n >= 10000 ? (n / 10000).toFixed(1) + ' 万' : String(n);
    const loadJSON = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch (e) { return f; } };

    
    const on = (sel, evt, fn) => {
        const el = document.querySelector(sel);
        if (el) el.addEventListener(evt, fn);
        else console.warn('元素不存在，已跳过绑定：' + sel);
    };
    const safe = fn => { try { fn(); } catch (e) { console.error('渲染出错：', e); } };

    
    const RANDOM_IMAGE = 'https://uapis.cn/api/v1/random/image';
    function coverUrl(p) {
        if (p.cover) return esc(p.cover); 
        return RANDOM_IMAGE;
    }

    async function loadPublicHrtCurve() {
        const container = document.getElementById('publicHrtCurve');
        if (!container) return;
        try {
            const [curveResponse, settingsResponse] = await Promise.all([
                fetch('/hrt/api/public-curve', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
                fetch('/api/public-hrt-curves', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
            ]);
            if (!curveResponse.ok) throw new Error(`Public curve request failed (${curveResponse.status})`);
            if (!settingsResponse.ok) throw new Error(`Public curve settings failed (${settingsResponse.status})`);
            const [payload, settings] = await Promise.all([curveResponse.json(), settingsResponse.json()]);
            if (
                !Array.isArray(payload?.curves) ||
                !Array.isArray(settings?.available) ||
                !Array.isArray(settings?.selected)
            ) {
                throw new Error('Public curve response is invalid');
            }
            const catalog = new Map(settings.available.map(curve => [curve.id, curve]));
            const curves = new Map();
            payload.curves.forEach(curve => {
                const definition = catalog.get(curve?.id);
                if (
                    !definition ||
                    curve.unit !== definition.unit ||
                    !Array.isArray(curve.points) ||
                    curve.points.length < 2 ||
                    curve.points.length > 240 ||
                    !curve.points.every(
                        point =>
                            Array.isArray(point) &&
                            point.length === 2 &&
                            Number.isFinite(point[0]) &&
                            point[0] >= 0 &&
                            point[0] <= 336 &&
                            Number.isFinite(point[1]) &&
                            point[1] >= 0,
                    )
                ) {
                    throw new Error('Public curve data is invalid');
                }
                curves.set(curve.id, { ...curve, label: definition.label });
            });
            const selectedCurves = settings.selected.map(id => curves.get(id)).filter(Boolean);
            if (!selectedCurves.length) {
                container.textContent = '目前没有公开的激素浓度曲线';
                return;
            }
            renderPublicHrtCurves(container, selectedCurves);
        } catch (error) {
            console.error('加载公开激素浓度曲线失败：', error);
            container.textContent = '暂时无法加载激素浓度曲线';
        }
    }

    function renderPublicHrtCurves(container, curves) {
        const groups = new Map();
        curves.forEach(curve => {
            if (!groups.has(curve.unit)) groups.set(curve.unit, []);
            groups.get(curve.unit).push(curve);
        });
        const sections = [];
        groups.forEach((unitCurves, unit) => {
            const section = document.createElement('section');
            section.className = 'public-curve-group';
            const title = document.createElement('p');
            title.className = 'public-curve-unit';
            title.textContent = `浓度（${unit}）`;
            section.append(title, createPublicHrtChart(unitCurves, unit));
            const legend = document.createElement('div');
            legend.className = 'public-curve-legend';
            unitCurves.forEach((curve, index) => {
                const item = document.createElement('span');
                item.className = 'public-curve-legend-item';
                const swatch = document.createElement('span');
                swatch.className = 'public-curve-legend-swatch';
                swatch.style.backgroundColor = publicCurveColor(index);
                const label = document.createElement('span');
                label.textContent = curve.label;
                item.append(swatch, label);
                legend.append(item);
            });
            section.append(legend);
            sections.push(section);
        });
        const caption = document.createElement('p');
        caption.className = 'public-curve-caption';
        caption.textContent = '估算浓度 ';
        container.replaceChildren(...sections, caption);
    }

    function publicCurveColor(index) {
        return `var(--hrt-chart-line-${index % 8})`;
    }

    function monotoneChartPath(points) {
        if (points.length < 2) return '';
        const slopes = [];
        for (let i = 0; i < points.length - 1; i++) {
            const dx = points[i + 1][0] - points[i][0];
            slopes.push(dx ? (points[i + 1][1] - points[i][1]) / dx : 0);
        }
        const tangents = new Array(points.length);
        tangents[0] = slopes[0];
        tangents[points.length - 1] = slopes[slopes.length - 1];
        for (let i = 1; i < points.length - 1; i++) {
            tangents[i] =
                slopes[i - 1] === 0 || slopes[i] === 0 || (slopes[i - 1] < 0) !== (slopes[i] < 0)
                    ? 0
                    : (slopes[i - 1] + slopes[i]) / 2;
        }
        for (let i = 0; i < slopes.length; i++) {
            if (slopes[i] === 0) {
                tangents[i] = 0;
                tangents[i + 1] = 0;
                continue;
            }
            const a = tangents[i] / slopes[i];
            const b = tangents[i + 1] / slopes[i];
            const magnitude = a * a + b * b;
            if (magnitude > 9) {
                const scale = 3 / Math.sqrt(magnitude);
                tangents[i] *= scale;
                tangents[i + 1] *= scale;
            }
        }
        let path = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
        for (let i = 0; i < slopes.length; i++) {
            const dx = (points[i + 1][0] - points[i][0]) / 3;
            path += `C${(points[i][0] + dx).toFixed(1)} ${(points[i][1] + tangents[i] * dx).toFixed(1)} `;
            path += `${(points[i + 1][0] - dx).toFixed(1)} ${(points[i + 1][1] - tangents[i + 1] * dx).toFixed(1)} `;
            path += `${points[i + 1][0].toFixed(1)} ${points[i + 1][1].toFixed(1)}`;
        }
        return path;
    }

    function curveValueAt(curve, hoursAgo) {
        const points = [...curve.points].sort((a, b) => a[0] - b[0]);
        if (hoursAgo <= points[0][0]) return points[0][1];
        if (hoursAgo >= points[points.length - 1][0]) return points[points.length - 1][1];
        let low = 0, high = points.length - 1;
        while (high - low > 1) {
            const middle = Math.floor((low + high) / 2);
            if (points[middle][0] <= hoursAgo) low = middle;
            else high = middle;
        }
        const portion = (hoursAgo - points[low][0]) / (points[high][0] - points[low][0]);
        return points[low][1] + portion * (points[high][1] - points[low][1]);
    }

    function createPublicHrtChart(curves, unit) {
        const width = 360, height = 224, left = 48, right = 12, top = 18, bottom = 30;
        const plotWidth = width - left - right, plotHeight = height - top - bottom;
        const maximum = Math.max(...curves.flatMap(curve => curve.points.map(point => point[1])), 0);
        const paddedMax = (maximum || 1) * 1.12;
        const roughStep = paddedMax / 4;
        const magnitude = 10 ** Math.floor(Math.log10(roughStep));
        const normalized = roughStep / magnitude;
        const step = (normalized < 1.5 ? 1 : normalized < 3 ? 2 : normalized < 7 ? 5 : 10) * magnitude;
        const yMax = Math.ceil(paddedMax / step) * step || 1;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `近 14 天药物浓度变化曲线 ${unit}`);
        svg.setAttribute('tabindex', '0');
        svg.setAttribute('class', 'public-curve-chart');
        const add = (name, attrs = {}, parent = svg) => {
            const element = document.createElementNS('http://www.w3.org/2000/svg', name);
            Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, String(value)));
            parent.appendChild(element);
            return element;
        };
        const yFor = value => top + plotHeight - (value / yMax) * plotHeight;
        const xFor = hoursAgo => left + ((336 - hoursAgo) / 336) * plotWidth;
        const xTicks = [
            { hoursAgo: 336, label: '14 天前', anchor: 'start' },
            { hoursAgo: 168, label: '7 天前', anchor: 'middle' },
            { hoursAgo: 0, label: '现在', anchor: 'end' },
        ];
        for (let index = 0; index <= 4; index++) {
            const value = yMax * index / 4;
            const y = yFor(value);
            add('line', { x1: left, y1: y, x2: width - right, y2: y, class: 'public-chart-grid' });
            const label = add('text', { x: left - 8, y: y + 4, 'text-anchor': 'end', class: 'public-chart-axis' });
            label.textContent = Number(value.toPrecision(3)).toString();
        }
        xTicks.forEach(({ hoursAgo, label: text, anchor }) => {
            const x = xFor(hoursAgo);
            add('line', {
                x1: x,
                y1: top,
                x2: x,
                y2: top + plotHeight,
                class: 'public-chart-grid public-chart-grid-vertical',
            });
            const tickLabel = add('text', {
                x: xFor(hoursAgo),
                y: height - 7,
                'text-anchor': anchor,
                class: 'public-chart-axis',
            });
            tickLabel.textContent = text;
        });
        add('line', {
            x1: left,
            y1: top + plotHeight,
            x2: width - right,
            y2: top + plotHeight,
            class: 'public-chart-axis-line',
        });
        curves.forEach((curve, curveIndex) => {
            const orderedPoints = [...curve.points]
                .sort((a, b) => b[0] - a[0])
                .map(([hoursAgo, value]) => [xFor(hoursAgo), yFor(value)]);
            add('path', {
                d: monotoneChartPath(orderedPoints),
                fill: 'none',
                stroke: publicCurveColor(curveIndex),
                'stroke-width': 2,
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                class: 'public-curve-line',
            });
        });
        const hoverLine = add('line', {
            x1: left,
            x2: left,
            y1: top,
            y2: top + plotHeight,
            class: 'public-chart-hover-line',
            visibility: 'hidden',
        });
        const markers = curves.map((curve, index) =>
            add('circle', {
                r: 4,
                fill: publicCurveColor(index),
                stroke: 'var(--md-surface)',
                'stroke-width': 2,
                class: 'public-chart-hover-dot',
                visibility: 'hidden',
            }),
        );
        const hitArea = add('rect', {
            x: left,
            y: top,
            width: plotWidth,
            height: plotHeight,
            fill: 'transparent',
            'pointer-events': 'all',
            class: 'public-chart-hit-area',
        });
        const wrapper = document.createElement('div');
        wrapper.className = 'public-curve-plot';
        wrapper.append(svg);
        const tooltip = document.createElement('div');
        tooltip.className = 'public-chart-tooltip';
        tooltip.setAttribute('role', 'status');
        tooltip.setAttribute('aria-live', 'polite');
        tooltip.hidden = true;
        wrapper.append(tooltip);

        const showAt = clientX => {
            const rect = svg.getBoundingClientRect();
            if (!rect.width) return;
            const svgX = ((clientX - rect.left) / rect.width) * width;
            const clampedX = Math.max(left, Math.min(width - right, svgX));
            const hoursAgo = 336 * (1 - (clampedX - left) / plotWidth);
            const x = xFor(hoursAgo);
            hoverLine.setAttribute('x1', String(x));
            hoverLine.setAttribute('x2', String(x));
            hoverLine.setAttribute('visibility', 'visible');
            const tooltipRows = [];
            curves.forEach((curve, index) => {
                const value = curveValueAt(curve, hoursAgo);
                markers[index].setAttribute('cx', String(x));
                markers[index].setAttribute('cy', String(yFor(value)));
                markers[index].setAttribute('visibility', 'visible');
                tooltipRows.push({ curve, value, color: publicCurveColor(index) });
            });
            const daysAgo = hoursAgo / 24;
            const time = daysAgo < 0.05 ? '现在' : `${daysAgo.toFixed(daysAgo < 1 ? 1 : 0)} 天前`;
            tooltip.replaceChildren();
            const timeLabel = document.createElement('div');
            timeLabel.className = 'public-chart-tooltip-time';
            timeLabel.textContent = time;
            tooltip.append(timeLabel);
            tooltipRows.forEach(row => {
                const line = document.createElement('div');
                line.className = 'public-chart-tooltip-row';
                const swatch = document.createElement('span');
                swatch.className = 'public-curve-legend-swatch';
                swatch.style.backgroundColor = row.color;
                const label = document.createElement('span');
                label.className = 'public-chart-tooltip-label';
                label.textContent = row.curve.label;
                const value = document.createElement('strong');
                value.textContent = Number(row.value.toPrecision(4)).toString();
                line.append(swatch, label, value);
                tooltip.append(line);
            });
            tooltip.hidden = false;
            const wrapperRect = wrapper.getBoundingClientRect();
            const tipWidth = tooltip.offsetWidth;
            const pointerX = clientX - wrapperRect.left;
            const tipLeft = Math.max(4, Math.min(wrapperRect.width - tipWidth - 4, pointerX + 10));
            tooltip.style.left = `${tipLeft}px`;
        };
        const hide = () => {
            hoverLine.setAttribute('visibility', 'hidden');
            markers.forEach(marker => marker.setAttribute('visibility', 'hidden'));
            tooltip.hidden = true;
        };
        hitArea.addEventListener('pointermove', event => {
            if (event.pointerType === 'touch') return;
            showAt(event.clientX);
        });
        hitArea.addEventListener('pointerup', event => {
            if (event.pointerType !== 'mouse') showAt(event.clientX);
        });
        hitArea.addEventListener('pointercancel', hide);
        svg.addEventListener('pointerleave', event => {
            if (event.pointerType === 'mouse') hide();
        });
        const dismissTooltip = event => {
            if (!wrapper.contains(event.target)) {
                hide();
                window.removeEventListener('pointerdown', dismissTooltip, true);
            }
        };
        wrapper.addEventListener('pointerup', event => {
            if (event.pointerType !== 'mouse') {
                window.removeEventListener('pointerdown', dismissTooltip, true);
                window.addEventListener('pointerdown', dismissTooltip, true);
            }
        });
        svg.addEventListener('keydown', event => {
            if (event.key === 'Escape') hide();
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                const rect = svg.getBoundingClientRect();
                const current = tooltip.hidden
                    ? event.key === 'ArrowRight' ? left : width - right
                    : Number(hoverLine.getAttribute('x1'));
                const next = Math.max(left, Math.min(width - right, current + (event.key === 'ArrowRight' ? 8 : -8)));
                showAt(rect.left + (next / width) * rect.width);
            }
        });
        return wrapper;
    }

    
    const root = document.documentElement;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.dataset.theme = localStorage.getItem('hy-blog-theme') ||
        (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    window.BlogHTML.syncHighlightTheme(root.dataset.theme);

    function syncThemeBtn() {
        const btn = document.getElementById('themeBtn');
        if (!btn) return;
        const dark = root.dataset.theme === 'dark';
        const icon = btn.querySelector('.msr');
        if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
        btn.setAttribute('aria-label', dark ? '切换到亮色主题' : '切换到暗色主题');
    }
    window.addEventListener('storage', e => {
        if (e.key !== 'hy-blog-theme' || (e.newValue !== 'light' && e.newValue !== 'dark')) return;
        root.dataset.theme = e.newValue;
        window.BlogHTML.syncHighlightTheme(e.newValue);
        syncThemeBtn();
    });
    function handleThemeToggle(e) {
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        const x = e.clientX || innerWidth - 40, y = e.clientY || 40;
        const doSwitch = () => {
            root.dataset.theme = next;
            localStorage.setItem('hy-blog-theme', next);
            window.BlogHTML.syncHighlightTheme(next);
            syncThemeBtn();
        };
        if (!document.startViewTransition || reducedMotion) { doSwitch(); return; }
        const vt = document.startViewTransition(doSwitch);
        vt.ready.then(() => {
            const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
            root.animate(
                { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
                { duration: 650, easing: 'cubic-bezier(.2, 0, 0, 1)', pseudoElement: '::view-transition-new(root)' }
            );
        }).catch(() => {});
    }

    
    let activeCat = '全部';
    let query = '';
    let currentRoute = 'home';
    let currentPost = null;
    let spyHeadings = [];
    let featuredPost = null;
    let pendingPostId = null;
    const likes = loadJSON('hy-likes', {});
    const marks = loadJSON('hy-marks', {});
    const viewIds = { home: 'view-home', archive: 'view-archive', tools: 'view-tools', about: 'view-about', post: 'view-post' };

    
    let snackTimer;
    function showSnack(msg, icon = 'check_circle') {
        const snack = document.getElementById('snackbar');
        if (!snack) return;
        const msgEl = document.getElementById('snackMsg');
        const iconEl = document.getElementById('snackIcon');
        if (msgEl) msgEl.textContent = msg;
        if (iconEl) iconEl.textContent = icon;
        snack.classList.add('show');
        clearTimeout(snackTimer);
        snackTimer = setTimeout(hideSnack, 3400);
    }
    function hideSnack() {
        const snack = document.getElementById('snackbar');
        if (snack) snack.classList.remove('show');
    }

    
    function buildChips() {
        const chipRow = document.getElementById('chipRow');
        if (!chipRow) return;
        const cats = ['全部', ...new Set(POSTS.map(p => p.category))];
        if (!cats.includes(activeCat)) activeCat = '全部';
        chipRow.innerHTML = cats.map(c => `
            <button class="chip ${c === activeCat ? 'selected' : ''}" data-cat="${esc(c)}" role="checkbox" aria-checked="${c === activeCat}">
                <span class="msr ${c === activeCat ? 'filled' : ''}">${c === activeCat ? 'check' : (CATEGORY_ICON[c] || 'label')}</span>${esc(c)}
            </button>`).join('');
    }

    
    function highlight(text, q) {
        const safeText = esc(text);
        if (!q) return safeText;
        // 搜索词先做与正文一致的 HTML 转义（& → &amp; 等），
        // 否则搜 "&"、"amp" 会命中实体内部产生 <mark>&</mark>amp; 这类错位
        const needle = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp('(' + needle + ')', 'gi');
        return safeText.replace(re, '<mark>$1</mark>');
    }
    function getFiltered() {
        const q = query.trim().toLowerCase();
        return POSTS.filter(p =>
            (activeCat === '全部' || p.category === activeCat) &&
            (!q || ((p.title || '') + ' ' + (p.excerpt || '') + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(q))
        );
    }
    function renderList() {
        const postList = document.getElementById('postList');
        const emptyState = document.getElementById('emptyState');
        const feedCount = document.getElementById('feedCount');
        if (!postList) return;
        const q = query.trim();
        const list = getFiltered();
        if (feedCount) feedCount.textContent = '共 ' + list.length + ' 篇';
        postList.innerHTML = list.map((p, i) => `
            <article class="post-item" data-id="${esc(p.id)}" style="animation-delay:${Math.min(i * 45, 320)}ms">
                <div class="pi-media"><img loading="lazy" src="${coverUrl(p)}" alt="${esc(p.title)} 的封面"></div>
                <div class="pi-body">
                    <div class="pi-meta">
                        <span class="assist-chip">${esc(p.category)}</span>
                        <time>${fmtDate(p.date)}</time><span class="dot">·</span><span>${readMin(p)} 分钟</span>
                    </div>
                    <h3 class="pi-title">${highlight(p.title, q)}</h3>
                    <p class="pi-excerpt">${highlight(p.excerpt, q)}</p>
                </div>
                <span class="msr pi-arrow">arrow_forward</span>
            </article>`).join('');
        if (emptyState) emptyState.hidden = list.length !== 0;
    }

    
    function renderFeatured() {
        const slot = document.getElementById('featuredSlot');
        if (!slot) return;
        featuredPost = POSTS.find(p => p.featured) || POSTS[0];
        if (!featuredPost) { slot.innerHTML = ''; return; }
        const p = featuredPost;
        slot.innerHTML = `
            <article class="featured" data-id="${esc(p.id)}">
                <div class="featured-media"><img src="${coverUrl(p)}" alt="${esc(p.title)} 的封面"></div>
                <div class="featured-body">
                    <span class="featured-tag"><span class="msr">auto_awesome</span>${p.featured ? '置顶推荐' : '最新一篇'}</span>
                    <h2>${esc(p.title)}</h2>
                    <p>${esc(p.excerpt)}</p>
                    <div class="featured-meta">
                        <span class="assist-chip">${esc(p.category)}</span>
                        <span>${fmtDate(p.date)}</span><span class="dot">·</span><span>${readMin(p)} 分钟</span>
                    </div>
                    <span class="featured-read">阅读全文<span class="msr">arrow_forward</span></span>
                </div>
            </article>`;
    }

    
    function renderPopular() {
        const box = document.getElementById('popularList');
        if (!box) return;
        const popular = [...POSTS].sort((a, b) => (b.heat || 0) - (a.heat || 0)).slice(0, 4);
        box.innerHTML = popular.map((p, i) => `
            <a class="pop-item" href="#/post/${esc(p.id)}">
                <span class="pop-rank">${String(i + 1).padStart(2, '0')}</span>
                <span class="pop-title">${esc(p.title)}</span>
            </a>`).join('');
    }
    function renderTagCloud() {
        const box = document.getElementById('tagCloud');
        if (!box) return;
        box.innerHTML = [...new Set(POSTS.flatMap(p => p.tags || []))]
            .map(t => `<button class="chip chip-tag" data-tag="${esc(t)}">${esc(t)}</button>`).join('');
    }

    
    function renderStats() {
        const el = id => document.getElementById(id);
        if (el('statPosts')) el('statPosts').textContent = POSTS.length;
        if (el('statWords')) el('statWords').textContent = fmtWords(POSTS.reduce((s, p) => s + countChars(p), 0));
        const latest = POSTS[0];
        if (latest && el('statUpdated')) {
            const dAgo = Math.max(0, Math.round((Date.now() - new Date(latest.date)) / 864e5));
            el('statUpdated').textContent = (dAgo >= 1 && dAgo < 30) ? dAgo + ' 天前' : fmtDate(latest.date);
        }
    }

    
    function renderArchive() {
        const box = document.getElementById('archiveList');
        if (!box) return;
        const byYear = {};
        POSTS.forEach(p => { const y = String(p.date || '').slice(0, 4) || '未知'; (byYear[y] ||= []).push(p); });
        box.innerHTML = Object.keys(byYear).sort((a, b) => b - a).map(y => `
            <section class="arch-year">
                <h2 class="arch-year-num">${esc(y)}</h2>
                <div class="arch-rows">${byYear[y].map(p => `
                    <a class="arch-item" href="#/post/${esc(p.id)}">
                        <time>${esc(String(p.date || '').slice(5).replace('-', '.'))}</time>
                        <h3>${esc(p.title)}</h3>
                        <span class="assist-chip">${esc(p.category)}</span>
                    </a>`).join('')}</div>
            </section>`).join('');
        const c = document.getElementById('archCount');
        if (c) c.textContent = POSTS.length;
    }

    
    function renderTimeline(items) {
        const box = document.getElementById('timelineList');
        if (!box) return;
        box.innerHTML = (Array.isArray(items) && items.length)
            ? items.map(i => `<div class="tl-item"><b>${esc(i.date)}</b><p>${esc(i.text)}</p></div>`).join('')
            : '<p class="tl-empty">时间线内容保存在 Workers KV 的 timeline 键中，暂时还没有条目。</p>';
    }

    
    const likeBase = p => Math.max(8, Math.round((p.heat || 40) / 5));

    function renderPost(p) {
        document.title = p.title + ' · ' + SITE_TITLE;
        spyHeadings = [];

        const head = document.getElementById('postHead');
        if (head) head.innerHTML = `
            <div class="post-meta-line">
                <button class="assist-chip assist-chip-btn" data-cat="${esc(p.category)}" title="查看该分类">${esc(p.category)}</button>
                <time>${fmtDate(p.date)}</time><span class="dot">·</span>
                <span>${readMin(p)} 分钟 · 约 ${fmtWords(countChars(p))} 字</span>
            </div>
            <h1 class="post-title">${esc(p.title)}</h1>
            <p class="post-lead">${esc(p.excerpt)}</p>`;

        
        const body = document.getElementById('postBody');
        if (body) {
            body.innerHTML = window.sanitizePostHtml(plainCodeBlocks(p.content || ''));

            
            const hs = $$('h2, h3', body);
            const toc = document.getElementById('toc');
            if (toc) {
                toc.innerHTML = hs.length
                    ? '<p class="toc-title">目录</p>' + hs.map((h, i) => {
                        h.id = 'sec-' + i;
                        return `<button class="toc-link ${h.tagName === 'H3' ? 'lv3' : ''}" data-target="sec-${i}">${esc(h.textContent)}</button>`;
                    }).join('')
                    : '';
            }
            spyHeadings = hs;

            
            $$('pre', body).forEach(pre => {
                const wrap = document.createElement('div');
                wrap.className = 'code-card';
                pre.parentNode.insertBefore(wrap, pre);
                wrap.innerHTML = `<div class="code-head"><span>${esc(pre.dataset.lang || 'text')}</span>
                    <button class="code-copy" type="button"><span class="msr">content_copy</span>复制</button></div>`;
                wrap.appendChild(pre);
            });
            window.BlogHTML.highlightCodeBlocks(body);
        }

        
        const idx = POSTS.indexOf(p);
        const prev = POSTS[idx + 1], next = POSTS[idx - 1];
        const nav = document.getElementById('postNav');
        if (nav) {
            nav.innerHTML = [
                prev ? navCard(prev, '上一篇', 'prev') : '<span></span>',
                next ? navCard(next, '下一篇', 'next') : '<span></span>'
            ].join('');
        }

        syncLikeBtn();
        syncMarkBtn();
    }
    function navCard(p, label, dir) {
        return `<a class="pn-card ${dir}" href="#/post/${esc(p.id)}">
            <span class="pn-label">${label}</span>
            <span class="pn-title">${esc(p.title)}</span>
            <span class="msr" style="font-size:18px;color:var(--md-primary)">${dir === 'prev' ? 'arrow_back' : 'arrow_forward'}</span>
        </a>`;
    }

    
    function syncLikeBtn() {
        const btn = document.getElementById('likeBtn');
        if (!btn) return;
        const liked = !!(currentPost && likes[currentPost.id]);
        btn.classList.toggle('liked', liked);
        btn.setAttribute('aria-pressed', liked);
        const n = document.getElementById('likeCount');
        if (n && currentPost) n.textContent = likeBase(currentPost) + (liked ? 1 : 0);
    }
    function syncMarkBtn() {
        const btn = document.getElementById('markBtn');
        if (!btn) return;
        const marked = !!(currentPost && marks[currentPost.id]);
        btn.classList.toggle('marked', marked);
        const icon = btn.querySelector('.msr');
        if (icon) icon.classList.toggle('filled', marked);
        btn.setAttribute('aria-label', marked ? '取消收藏' : '收藏');
    }
    function burst(btn) {
        for (let i = 0; i < 8; i++) {
            const s = document.createElement('span');
            s.className = 'burst-dot';
            const a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 30;
            s.style.setProperty('--bx', Math.cos(a) * d + 'px');
            s.style.setProperty('--by', Math.sin(a) * d + 'px');
            s.style.background = i % 2 ? 'var(--md-tertiary)' : 'var(--md-primary)';
            btn.appendChild(s);
            s.addEventListener('animationend', () => s.remove());
        }
    }
    function handleLike() {
        if (!currentPost) return;
        const id = currentPost.id;
        if (likes[id]) delete likes[id]; else likes[id] = true;
        localStorage.setItem('hy-likes', JSON.stringify(likes));
        const nowLiked = !!likes[id];
        syncLikeBtn();
        if (nowLiked) { burst(document.getElementById('likeBtn')); showSnack('感谢喜欢，已记下这一票', 'favorite'); }
    }
    function handleMark() {
        if (!currentPost) return;
        const id = currentPost.id;
        if (marks[id]) delete marks[id]; else marks[id] = true;
        localStorage.setItem('hy-marks', JSON.stringify(marks));
        syncMarkBtn();
        showSnack(marks[id] ? '已加入书签' : '已移出书签', 'bookmark');
    }
    // 剪贴板写入，带 execCommand 兜底（非 https 环境下 clipboard API 不可用）
    async function copyToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* 落到兜底 */ }
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        } catch (e) { return false; }
    }
    function handleShare() {
        copyToClipboard(location.href).then(ok =>
            showSnack(ok ? '链接已复制到剪贴板' : '复制失败，请从地址栏复制链接', ok ? 'link' : 'error'));
    }

    
    function handleBodyClick(e) {
        const btn = e.target.closest('.code-copy');
        if (!btn) return;
        const card = btn.closest('.code-card');
        const code = card && card.querySelector('code');
        if (code) {
            copyToClipboard(code.innerText).then(ok =>
                showSnack(ok ? '代码已复制' : '复制失败', ok ? 'content_copy' : 'error'));
        }
    }
    function handleHeadCatClick(e) {
        const c = e.target.closest('.assist-chip-btn');
        if (!c) return;
        activeCat = c.dataset.cat;
        query = '';
        const si = document.getElementById('searchInput');
        if (si) si.value = '';
        buildChips(); renderList();
        go('#/');
        setTimeout(() => {
            const anchor = document.getElementById('feedAnchor');
            if (anchor) anchor.scrollIntoView({ behavior: 'smooth' });
        }, 80);
    }
    function handleTocClick(e) {
        const b = e.target.closest('.toc-link');
        if (!b) return;
        const t = document.getElementById(b.dataset.target);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    
    function showView(name) {
        if (!viewIds[name]) name = 'home';
        Object.keys(viewIds).forEach(k => {
            const el = document.getElementById(viewIds[k]);
            if (el) el.classList.remove('active');
        });
        const target = document.getElementById(viewIds[name]);
        if (target) target.classList.add('active');
        currentRoute = name;

        const navName = name === 'post' ? 'home' : name;
        $$('[data-nav]').forEach(el => el.classList.toggle('active', el.dataset.nav === navName));

        try { window.scrollTo(0, 0); } catch (e) {}
        onScroll();
    }

    // 拉取单篇完整正文并缓存进 POSTS 列表项（/api/posts 列表不携带 content）
    async function fetchPostContent(p) {
        const r = await fetch('/api/post?id=' + encodeURIComponent(p.id), { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const full = await r.json();
        p.content = full.content;
        if (full.words != null) p.words = full.words;
        return p;
    }

    function route() {
        const h = location.hash.replace(/^#\/?/, '');
        const parts = h.split('/');
        const seg = parts[0] || '';
        const id = parts[1] || '';

        let name = 'home';
        let post = null;

        if (seg === 'archive') name = 'archive';
        else if (seg === 'tools') name = 'tools';
        else if (seg === 'about') name = 'about';
        else if (seg === 'post') {
            post = POSTS.find(p => p.id === id) || null;
            if (post) name = 'post';
            else pendingPostId = id;
        }

        if (name === 'post' && post) {
            currentPost = post;
            if (post.content != null) {
                safe(() => renderPost(post));
            } else {
                const body = document.getElementById('postBody');
                if (body) body.innerHTML = '<p class="tl-empty">正文加载中…</p>';
                fetchPostContent(post).then(full => {
                    if (currentPost === post && full.content != null) safe(() => renderPost(full));
                }).catch(() => {
                    if (body) body.innerHTML = '<p class="tl-empty">正文加载失败，请刷新重试。</p>';
                });
            }
        } else {
            currentPost = null;
            document.title = SITE_TITLE;
            if (seg !== '' && seg !== 'home' && seg !== 'tools' && seg !== 'post') {
                try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) {}
            }
        }

        showView(name);
    }

    
    function go(hash) {
        if (location.hash === hash) {
            route();
        } else {
            location.hash = hash;
        }
    }

    
    function interceptNavLinks() {
        document.addEventListener('click', e => {
            if (e.defaultPrevented) return;
            if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            const a = e.target.closest('a');
            if (!a) return;
            const href = a.getAttribute('href');
            if (!href || !href.startsWith('#/')) return;
            e.preventDefault();
            go(href);
        });
    }

    
    function spyToc() {
        if (!spyHeadings.length) return;
        let cur = 0;
        spyHeadings.forEach((h, i) => {
            if (h.isConnected && h.getBoundingClientRect().top < 150) cur = i;
        });
        $$('.toc-link').forEach((a, i) => a.classList.toggle('active', i === cur));
    }
    function onScroll() {
        const y = window.scrollY || 0;
        const appBar = document.getElementById('appBar');
        const fab = document.getElementById('backTop');
        const fill = document.getElementById('progressFill');
        if (appBar) appBar.classList.toggle('scrolled', y > 4);
        if (fab) fab.classList.toggle('show', y > 640);
        if (currentRoute === 'post' && currentPost) {
            const el = document.getElementById('view-post');
            if (fill) {
                const total = el ? Math.max(1, el.offsetHeight - window.innerHeight + 80) : 1;
                fill.style.transform = 'scaleX(' + Math.min(1, Math.max(0, y / total)) + ')';
            }
            spyToc();
        } else if (fill) {
            fill.style.transform = 'scaleX(0)';
        }
    }

    
    function setSearch(q) {
        query = q;
        const si = document.getElementById('searchInput');
        if (si) si.value = q;
        renderList();
        if (currentRoute !== 'home') go('#/');
        setTimeout(() => {
            const anchor = document.getElementById('feedAnchor');
            if (anchor) anchor.scrollIntoView({ behavior: 'smooth' });
        }, 80);
    }
    function handleSearchInput() {
        const si = document.getElementById('searchInput');
        if (!si) return;
        query = si.value;
        renderList();
    }
    function handleSearchKey(e) {
        if (e.key === 'Escape') {
            const si = e.target;
            si.value = ''; query = ''; renderList(); si.blur();
        }
    }

    /* ==================== Workers KV 加载 ==================== */
    let publishRefreshTimer = null;
    let kvSeq = 0; // 序号锁：丢弃交错返回的旧响应
    function schedulePublishRefresh(iso) {
        clearTimeout(publishRefreshTimer);
        publishRefreshTimer = null;
        const at = Date.parse(iso || '');
        if (!Number.isFinite(at)) return;
        const delay = Math.max(0, at - Date.now() + 1000);
        publishRefreshTimer = setTimeout(() => {
            if (Date.now() >= at) loadFromKV();
            else schedulePublishRefresh(iso);
        }, Math.min(delay, 2147483000));
    }

    async function loadFromKV() {
        if (location.protocol === 'file:') return;
        const seq = ++kvSeq;

        try {
            const r = await fetch('/api/posts?t=' + Date.now(), { headers: { Accept: 'application/json' } });
            if (seq !== kvSeq) return;
            if (r.ok) {
                schedulePublishRefresh(r.headers.get('X-Next-Publish-At'));
                const posts = await r.json();
                if (seq !== kvSeq) return;
                if (Array.isArray(posts) && posts.length) {
                    POSTS.length = 0;
                    POSTS.push(...posts);
                    renderAll();

                    if (currentRoute === 'post' && currentPost) {
                        const fresh = POSTS.find(p => p.id === currentPost.id);
                        if (fresh) {
                            // 保留已取回的正文，避免刷新时正文区被清空
                            if (fresh.content == null && currentPost.content != null) {
                                fresh.content = currentPost.content;
                                if (currentPost.words != null) fresh.words = currentPost.words;
                            }
                            currentPost = fresh;
                            if (fresh.content != null) safe(() => renderPost(fresh));
                            else fetchPostContent(fresh).then(full => {
                                if (currentPost === fresh && full.content != null) safe(() => renderPost(full));
                            }).catch(() => {});
                        }
                    }
                    if (pendingPostId) {
                        const found = POSTS.find(p => p.id === pendingPostId);
                        if (found) {
                            pendingPostId = null;
                            go('#/post/' + found.id);
                        }
                    }
                    console.info(' 已从 KV 加载 ' + posts.length + ' 篇文章。');
                }
            }
        } catch (e) {
            console.warn(' KV 文章读取失败，使用内置演示数据：', e && e.message);
        }

        try {
            const tr = await fetch('/api/timeline?t=' + Date.now());
            if (seq !== kvSeq) return;
            if (tr.ok) {
                const items = await tr.json();
                if (Array.isArray(items)) renderTimeline(items);
            }
        } catch (e) { /* 静默 */ }
    }

    
    function renderAll() {
        POSTS.sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
        safe(buildChips);
        safe(renderList);
        safe(renderFeatured);
        safe(renderPopular);
        safe(renderTagCloud);
        safe(renderStats);
        safe(renderArchive);
        safe(renderAboutStats);
    }
    function renderAboutStats() {
        const p = document.getElementById('asPosts');
        const d = document.getElementById('asDays');
        const hrt = document.getElementById('asHRT');   
        if (p) p.textContent = POSTS.length;
        if (d) d.textContent = Math.max(0, Math.floor((Date.now() - SITE_START) / 864e5));
        if (hrt) hrt.textContent = Math.max(0, Math.floor((Date.now() - HRT_DAY) / 864e5));
    }

   
     
    function bindEvents() {
        on('#themeBtn', 'click', handleThemeToggle);

        
        interceptNavLinks();

        on('#chipRow', 'click', e => {
            const chip = e.target.closest('.chip');
            if (!chip) return;
            activeCat = chip.dataset.cat;
            buildChips(); renderList();
        });
        on('#postList', 'click', e => {
            const it = e.target.closest('.post-item');
            if (it) go('#/post/' + it.dataset.id);
        });
        on('#featuredSlot', 'click', e => {
            if (featuredPost && e.target.closest('.featured')) go('#/post/' + featuredPost.id);
        });
        on('#heroRead', 'click', () => {
            if (featuredPost) go('#/post/' + featuredPost.id);
        });
        on('#tagCloud', 'click', e => {
            const b = e.target.closest('.chip-tag');
            if (b) setSearch(b.dataset.tag);
        });
        on('#likeBtn', 'click', handleLike);
        on('#markBtn', 'click', handleMark);
        on('#shareBtn', 'click', handleShare);
        on('#postBody', 'click', handleBodyClick);
        on('#postHead', 'click', handleHeadCatClick);
        on('#toc', 'click', handleTocClick);

        const toTop = () => { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); } };
        on('#backTop', 'click', toTop);
        on('#footerTop', 'click', toTop);

        on('#searchInput', 'input', handleSearchInput);
        on('#searchInput', 'keydown', handleSearchKey);
        on('#searchClear', 'click', () => {
            const si = document.getElementById('searchInput');
            if (si) { si.value = ''; query = ''; renderList(); si.focus(); }
        });
        on('#appSearchBtn', 'click', () => {
            if (currentRoute !== 'home') go('#/');
            setTimeout(() => {
                const si = document.getElementById('searchInput');
                if (si) si.focus();
            }, 100);
        });
        on('#emptyClear', 'click', () => {
            activeCat = '全部'; query = '';
            const si = document.getElementById('searchInput');
            if (si) si.value = '';
            buildChips(); renderList();
        });

        document.addEventListener('keydown', e => {
            if (e.key === '/' && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) {
                e.preventDefault();
                const btn = document.getElementById('appSearchBtn');
                if (btn) btn.click();
            }
        });

        window.addEventListener('hashchange', route);

        let ticking = false;
        window.addEventListener('scroll', () => {
            if (!ticking) {
                requestAnimationFrame(() => { onScroll(); ticking = false; });
                ticking = true;
            }
        }, { passive: true });

        
        const hero = document.querySelector('.hero');
        if (hero && !reducedMotion) {
            const pars = $$('.par', hero);
            hero.addEventListener('pointermove', e => {
                const r = hero.getBoundingClientRect();
                const dx = (e.clientX - r.left) / r.width - .5;
                const dy = (e.clientY - r.top) / r.height - .5;
                pars.forEach(p => {
                    const depth = +p.dataset.depth || 1;
                    p.style.transform = `translate(${(-dx * depth * 18).toFixed(1)}px, ${(-dy * depth * 14).toFixed(1)}px)`;
                });
            });
            hero.addEventListener('pointerleave', () => pars.forEach(p => { p.style.transform = ''; }));
        }
    }

   
    function forceHome() {
        const home = document.getElementById('view-home');
        if (home) home.classList.add('active');
    }

    function init() {
        void loadPublicHrtCurve();
        try {
            if (!location.hash || location.hash === '#') {
                try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) {}
            }
            bindEvents();
            syncThemeBtn();
            renderAll();
            renderTimeline([]);
            route();
            loadFromKV();
        } catch (e) {
            console.error(' 初始化出错：', e);
            forceHome();
        }
        
        setTimeout(() => {
            if (!document.querySelector('.view.active')) {
                console.warn('检测到无激活视图，已强制显示首页。');
                forceHome();
            }
        }, 400);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
