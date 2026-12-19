// Interactive home lab map: explore nodes, watch traffic flows, or play "Route the Packet".
// Plain JavaScript + SVG, no libraries.
(function () {
    'use strict';

    const svgNS = 'http://www.w3.org/2000/svg';
    const root = document.getElementById('lab-map');
    if (!root) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- Nodes -------------------------------------------------------------
    const nodes = {
        remote:  { x: 110, y: 60,  icon: '📱', label: 'Remote Devices', kind: 'edge',
                   title: 'Remote / Mobile Devices',
                   text: 'Phones, tablets and laptops away from home. They reach the lab only through Twingate or Tailscale, never through an open management port.' },
        internet:{ x: 500, y: 60,  icon: '🌐', label: 'Internet', kind: 'edge',
                   title: 'Public Internet',
                   text: 'Everything outside the house. Only a short list of game ports is forwarded inward.' },
        cf:      { x: 880, y: 60,  icon: '☁️', label: 'Cloudflare', kind: 'edge',
                   title: 'Cloudflare DNS',
                   text: 'Public DNS for the domain, plus the API that proves domain ownership for wildcard certificates (DNS-01).' },
        modem:   { x: 500, y: 150, icon: '📶', label: 'ISP Modem', kind: 'net',
                   title: 'ISP Modem',
                   text: 'Bridges the coax line to the firewall\'s WAN port.' },
        opn:     { x: 410, y: 250, icon: '🛡️', label: 'OPNsense', kind: 'core',
                   title: 'OPNsense Firewall (ZimaBoard 2)',
                   text: 'A VM on Proxmox VE. Routing, stateful firewall, DHCP reservations and the few port forwards the game servers need.' },
        pihole1: { x: 600, y: 250, icon: '🕳️', label: 'Pi-hole 1', kind: 'core',
                   title: 'Pi-hole Primary (ZimaBoard 2)',
                   text: 'LXC container next to the firewall. Network-wide ad and tracker blocking with about 270K blocklist domains.' },
        sw:      { x: 500, y: 350, icon: '🔀', label: 'Switches', kind: 'net',
                   title: 'Switching',
                   text: 'Unmanaged gigabit switches today. A managed switch is staged for VLAN-based IoT isolation.' },
        ap:      { x: 90,  y: 470, icon: '📡', label: 'Wi-Fi APs', kind: 'net',
                   title: 'Orbi Mesh (Access Points)',
                   text: 'The old mesh router, demoted to access points once OPNsense took over routing.' },
        pc1:     { x: 250, y: 470, icon: '🧪', label: 'pc-1', kind: 'host',
                   title: 'pc-1 · Lab Node',
                   text: 'Ryzen 9 3900X, RTX 2060 SUPER. Docker in WSL2 Ubuntu: Nginx Proxy Manager, Immich, Vaultwarden, Homepage, LiveSync, Penpot, game servers and the local AI stack.' },
        pc2:     { x: 410, y: 470, icon: '🖥️', label: 'pc-2', kind: 'host',
                   title: 'pc-2 · Main Workstation',
                   text: 'Ryzen 7 5800X, RTX 3070 Ti. Portainer server, RustDesk relay, Twingate connectors, and game servers when needed.' },
        pc3:     { x: 570, y: 470, icon: '🎮', label: 'pc-3', kind: 'host',
                   title: 'pc-3 · Media Node',
                   text: 'Game servers, a Portainer agent and Twingate connectors.' },
        pc5:     { x: 730, y: 470, icon: '🍓', label: 'pc-5', kind: 'host',
                   title: 'pc-5 · Raspberry Pi',
                   text: 'Secondary Pi-hole, synced nightly from the primary, monitored with Cockpit.' },
        pc4:     { x: 890, y: 470, icon: '💻', label: 'pc-4', kind: 'host',
                   title: 'pc-4 · Debian MacBook',
                   text: 'A 2015 MacBook Pro running Debian 13 as a Tailscale subnet router and SSH jump box.' },
        iot:     { x: 90,  y: 565, icon: '💡', label: 'IoT AP', kind: 'planned',
                   title: 'Planned · Separate IoT Access Point',
                   text: 'Coming soon: a dedicated Wi-Fi access point for smart plugs, cameras and TVs, on its own VLAN behind a new managed switch.' },
        npm:     { x: 250, y: 565, icon: '🚦', label: 'Proxy', kind: 'svc',
                   title: 'Nginx Proxy Manager (on pc-1)',
                   text: 'Reverse proxy for every subdomain, terminating wildcard TLS from Let\'s Encrypt.' }
    };

    // ---- Links -------------------------------------------------------------
    const links = [
        ['remote', 'internet'], ['internet', 'cf'], ['internet', 'modem'], ['modem', 'opn'],
        ['opn', 'sw'], ['pihole1', 'sw'], ['opn', 'pihole1', 'host'],
        ['sw', 'ap'], ['sw', 'pc1'], ['sw', 'pc2'], ['sw', 'pc3'], ['sw', 'pc5'], ['sw', 'pc4'],
        ['pc1', 'npm', 'host'],
        ['pihole1', 'pc5', 'sync'], ['cf', 'npm', 'acme'], ['sw', 'iot', 'planned']
    ];

    // ---- Traffic flows -----------------------------------------------------
    const flows = [
        { id: 'dash', name: 'Open the dashboard from away', tag: 'Zero Trust',
          path: ['remote', 'internet', 'modem', 'opn', 'sw', 'pc2', 'sw', 'pc1', 'npm'],
          steps: ['A phone away from home opens the dashboard.',
                  'The Twingate client builds an encrypted tunnel over the internet.',
                  'The tunnel arrives as outbound-initiated traffic, so no port is open for it.',
                  'OPNsense passes the established connection inward.',
                  'The switch carries it to the Twingate connector.',
                  'The connector on pc-2 checks the user\'s access policy.',
                  'Allowed traffic heads back across the switch.',
                  'pc-1 receives the request.',
                  'Nginx Proxy Manager serves the dashboard over TLS.'] },
        { id: 'dns', name: 'Look up a website', tag: 'DNS',
          path: ['pc3', 'sw', 'pihole1', 'opn', 'modem', 'internet'],
          steps: ['pc-3 asks for a website\'s address.',
                  'DHCP told it to ask the Pi-holes directly.',
                  'Pi-hole checks the name against its blocklists. Ads stop here.',
                  'Clean lookups go out through the firewall.',
                  'Out through the modem.',
                  'The answer comes back and is cached for next time.'] },
        { id: 'game', name: 'A friend joins the game server', tag: 'Port Forward',
          path: ['internet', 'modem', 'opn', 'sw', 'pc1'],
          steps: ['A friend connects to the game from the internet.',
                  'The modem hands the packet to the firewall.',
                  'OPNsense matches one of the few game port forwards.',
                  'The switch delivers it.',
                  'The game server on pc-1 lets them in.'] },
        { id: 'cert', name: 'Renew the wildcard certificate', tag: 'TLS',
          path: ['npm', 'pc1', 'sw', 'opn', 'modem', 'internet', 'cf'],
          steps: ['Nginx Proxy Manager sees the certificate is due.',
                  'It runs on pc-1.',
                  'Across the switch.',
                  'Out through the firewall. No inbound port 80 needed.',
                  'Through the modem.',
                  'Over the internet.',
                  'Cloudflare\'s API publishes a DNS-01 proof, and Let\'s Encrypt issues the new certificate.'] },
        { id: 'sync', name: 'Nightly Pi-hole sync', tag: 'Redundancy',
          path: ['pc1', 'sw', 'pihole1', 'sw', 'pc5'],
          steps: ['At 11 PM, nebula-sync wakes up on pc-1.',
                  'It crosses the switch.',
                  'It reads the primary Pi-hole\'s lists and settings.',
                  'Back across the switch.',
                  'It writes them to the secondary on pc-5, so DNS survives if either one goes down.'] },
        { id: 'tail', name: 'Reach the LAN through Tailscale', tag: 'VPN',
          path: ['remote', 'internet', 'modem', 'opn', 'sw', 'pc4', 'sw', 'pc2'],
          steps: ['A laptop on the road needs the whole LAN.',
                  'Tailscale connects peer to peer over the internet.',
                  'Through the modem.',
                  'OPNsense lets the established tunnel through.',
                  'Across the switch.',
                  'pc-4 is the subnet router and unwraps the tunnel.',
                  'Back across the switch.',
                  'The laptop reaches pc-2 as if it were at home.'] },
        { id: 'iot', name: 'Planned: a smart plug checks in', tag: 'IoT VLAN',
          path: ['iot', 'sw', 'opn', 'modem', 'internet'],
          steps: ['A smart plug on the separate IoT Wi-Fi wakes up.',
                  'The managed switch tags its traffic onto the IoT VLAN.',
                  'OPNsense blocks it from every home lab device but lets it reach the internet and the Pi-holes.',
                  'Out through the modem.',
                  'The plug reaches its cloud service and never sees the lab.'] }
    ];

    // ---- Build the DOM -----------------------------------------------------
    const el = (tag, attrs, parent) => {
        const e = document.createElementNS(svgNS, tag);
        for (const k in attrs) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    };

    root.innerHTML = `
      <div class="lm-toolbar">
        <div class="lm-modes" role="tablist" aria-label="Map mode">
          <button class="lm-mode active" data-mode="explore" role="tab" aria-selected="true">🔍 Explore</button>
          <button class="lm-mode" data-mode="watch" role="tab" aria-selected="false">▶ Watch Traffic</button>
          <button class="lm-mode" data-mode="play" role="tab" aria-selected="false">🎯 Route the Packet</button>
        </div>
        <div class="lm-score" aria-live="polite"><span>Score <strong id="lm-score">0</strong></span><span>Best <strong id="lm-best">0</strong></span></div>
      </div>
      <div class="lm-flows" id="lm-flows" hidden></div>
      <div class="lm-stage">
        <svg class="lm-svg" viewBox="0 0 1000 620" role="img" aria-label="Home lab network map"></svg>
      </div>
      <div class="lm-panel" id="lm-panel" aria-live="polite">
        <h3 id="lm-title">Tap any device to see what it does</h3>
        <p id="lm-text">Pick <strong>Watch Traffic</strong> to see how requests move through the lab, or <strong>Route the Packet</strong> to test yourself.</p>
      </div>`;

    const svg = root.querySelector('svg');
    const flowsBox = root.querySelector('#lm-flows');
    const titleEl = root.querySelector('#lm-title');
    const textEl = root.querySelector('#lm-text');
    const scoreEl = root.querySelector('#lm-score');
    const bestEl = root.querySelector('#lm-best');

    // Zone outlines
    el('rect', { x: 320, y: 205, width: 370, height: 105, rx: 14, fill: 'none', stroke: '#1e293b', class: 'lm-zone' }, svg);
    el('text', { x: 690, y: 195, class: 'lm-zone-label', 'text-anchor': 'end' }, svg).textContent = 'ZimaBoard 2 · Proxmox';
    el('rect', { x: 30, y: 420, width: 940, height: 185, rx: 14, fill: 'none', stroke: '#1e293b', class: 'lm-zone' }, svg);
    el('text', { x: 955, y: 595, class: 'lm-zone-label', 'text-anchor': 'end' }, svg).textContent = 'Home Lab LAN';

    const linkLayer = el('g', {}, svg);
    const nodeLayer = el('g', {}, svg);
    const fxLayer = el('g', {}, svg);

    const linkEls = {};
    links.forEach(([a, b, type]) => {
        const A = nodes[a], B = nodes[b];
        const line = el('line', { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: 'lm-link' + (type ? ' lm-link-' + type : '') }, linkLayer);
        linkEls[a + '|' + b] = linkEls[b + '|' + a] = line;
    });

    const nodeEls = {};
    Object.entries(nodes).forEach(([id, n]) => {
        const g = el('g', { class: 'lm-node lm-' + n.kind, transform: `translate(${n.x},${n.y})`, tabindex: 0, role: 'button', 'aria-label': n.title }, nodeLayer);
        el('circle', { r: 30, fill: '#131c31', stroke: '#1e293b', class: 'lm-ring' }, g);
        el('text', { y: 8, 'text-anchor': 'middle', class: 'lm-icon' }, g).textContent = n.icon;
        el('text', { y: 48, 'text-anchor': 'middle', fill: '#94a3b8', class: 'lm-label' }, g).textContent = n.label;
        g.addEventListener('click', () => onNode(id));
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNode(id); } });
        nodeEls[id] = g;
    });

    const packet = el('circle', { r: 9, class: 'lm-packet', cx: -50, cy: -50 }, fxLayer);
    const trail = el('polyline', { class: 'lm-trail', points: '' }, fxLayer);

    // ---- State ---------------------------------------------------------------
    let mode = 'explore';
    let score = 0;
    const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } } };
    let best = Number(store.get('lm-best') || 0);
    bestEl.textContent = best;
    let anim = null;
    let game = null;

    const setPanel = (title, html) => { titleEl.textContent = title; textEl.innerHTML = html; };
    const clearMarks = () => {
        Object.values(nodeEls).forEach(g => g.classList.remove('lm-on', 'lm-hint', 'lm-wrong', 'lm-start', 'lm-goal'));
        Object.values(linkEls).forEach(l => l.classList.remove('lm-hot'));
        trail.setAttribute('points', '');
    };
    const placePacket = (id) => { packet.setAttribute('cx', nodes[id].x); packet.setAttribute('cy', nodes[id].y); };
    const hidePacket = () => { packet.setAttribute('cx', -50); packet.setAttribute('cy', -50); };
    const addTrail = (id) => {
        const pts = trail.getAttribute('points');
        trail.setAttribute('points', (pts ? pts + ' ' : '') + nodes[id].x + ',' + nodes[id].y);
    };
    const markLink = (a, b) => { const l = linkEls[a + '|' + b]; if (l) l.classList.add('lm-hot'); };

    function moveTo(from, to, ms) {
        return new Promise(resolve => {
            if (reduceMotion || !from) { placePacket(to); return resolve(); }
            const A = nodes[from], B = nodes[to];
            const t0 = performance.now();
            const tick = (t) => {
                const k = Math.min(1, (t - t0) / ms);
                const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
                packet.setAttribute('cx', A.x + (B.x - A.x) * e);
                packet.setAttribute('cy', A.y + (B.y - A.y) * e);
                if (k < 1) anim = requestAnimationFrame(tick); else resolve();
            };
            anim = requestAnimationFrame(tick);
        });
    }

    // ---- Explore ---------------------------------------------------------------
    function onNode(id) {
        if (mode === 'play' && game) return guess(id);
        clearMarks();
        nodeEls[id].classList.add('lm-on');
        links.forEach(([a, b]) => { if (a === id || b === id) markLink(a, b); });
        setPanel(nodes[id].title, nodes[id].text);
    }

    // ---- Watch -----------------------------------------------------------------
    let runToken = 0;
    async function watch(flow) {
        const token = ++runToken;
        clearMarks();
        flowsBox.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.flow === flow.id));
        let prev = null;
        for (let i = 0; i < flow.path.length; i++) {
            const id = flow.path[i];
            if (token !== runToken) return;
            await moveTo(prev, id, 650);
            if (token !== runToken) return;
            nodeEls[id].classList.add('lm-on');
            if (prev) markLink(prev, id);
            addTrail(id);
            setPanel(`${flow.name} · step ${i + 1} of ${flow.path.length}`, `<strong>${nodes[id].label}:</strong> ${flow.steps[i]}`);
            prev = id;
            await new Promise(r => setTimeout(r, reduceMotion ? 900 : 1100));
        }
    }

    // ---- Play ------------------------------------------------------------------
    function newRound() {
        const flow = flows[Math.floor(Math.random() * flows.length)];
        game = { flow, i: 1, misses: 0 };
        clearMarks();
        const start = flow.path[0], goal = flow.path[flow.path.length - 1];
        nodeEls[start].classList.add('lm-start');
        nodeEls[goal].classList.add('lm-goal');
        placePacket(start); addTrail(start);
        setPanel(`Mission: ${flow.name}`,
            `Start at <strong>${nodes[start].label}</strong>, finish at <strong>${nodes[goal].label}</strong>. Tap each hop in order. ` +
            `<em>Hint:</em> ${flow.steps[0]}`);
    }

    async function guess(id) {
        if (game.busy) return;
        const { flow } = game;
        const want = flow.path[game.i];
        if (id !== want) {
            game.misses++;
            score = Math.max(0, score - 3);
            scoreEl.textContent = score;
            const g = nodeEls[id];
            g.classList.remove('lm-wrong'); void g.getBBox(); g.classList.add('lm-wrong');
            if (game.misses >= 2) nodeEls[want].classList.add('lm-hint');
            setPanel(`Mission: ${flow.name}`, `Not that hop. <em>Hint:</em> ${flow.steps[game.i]}`);
            return;
        }
        const from = flow.path[game.i - 1];
        nodeEls[want].classList.remove('lm-hint');
        const gained = game.misses === 0 ? 10 : 5;
        score += gained; game.misses = 0;
        scoreEl.textContent = score;
        game.busy = true;
        await moveTo(from, want, 450);
        if (!game) return;
        game.busy = false;
        markLink(from, want); addTrail(want); nodeEls[want].classList.add('lm-on');
        game.i++;
        if (game.i >= flow.path.length) {
            score += 20; scoreEl.textContent = score;
            if (score > best) { best = score; store.set('lm-best', best); bestEl.textContent = best; }
            setPanel(`Delivered! +20 bonus`, `${flow.steps[flow.steps.length - 1]} <button class="lm-next" type="button">Next mission →</button>`);
            textEl.querySelector('.lm-next').addEventListener('click', newRound);
            game = null;
            return;
        }
        setPanel(`Mission: ${flow.name} · +${gained}`, `${flow.steps[game.i - 1]} <em>Next:</em> ${flow.steps[game.i]}`);
    }

    // ---- Modes ----------------------------------------------------------------
    flows.forEach(f => {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.flow = f.id;
        b.innerHTML = `<span class="lm-tag">${f.tag}</span>${f.name}`;
        b.addEventListener('click', () => watch(f));
        flowsBox.appendChild(b);
    });

    root.querySelectorAll('.lm-mode').forEach(btn => btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        runToken++; if (anim) cancelAnimationFrame(anim);
        root.querySelectorAll('.lm-mode').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', b === btn); });
        flowsBox.hidden = mode !== 'watch';
        clearMarks(); hidePacket(); game = null;
        if (mode === 'explore') setPanel('Tap any device to see what it does', 'Each device shows its role and how it connects.');
        if (mode === 'watch') { setPanel('Pick a traffic flow', 'Watch a packet move hop by hop, with what happens at each stop.'); }
        if (mode === 'play') { score = 0; scoreEl.textContent = 0; newRound(); }
    }));
})();
