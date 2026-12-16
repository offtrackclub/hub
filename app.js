/* OFFTRACK Hub : application du site (sans dépendance, sans étape de compilation). */
(function () {
  'use strict';

  var CFG = window.OT_CONFIG || {};
  var API = String(CFG.API_URL || '').trim();
  var DEMO = !API;
  var app = document.getElementById('app');

  /* ---------- Petits outils ---------- */

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function hasName(list, name) { var n = norm(name); return (list || []).some(function (x) { return norm(x) === n; }); }
  function initial(s) { return esc(String(s || '?').trim().charAt(0).toUpperCase() || '?'); }
  function colorOf(s) { var h = 0; s = norm(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997; return 'c' + (h % 4); }
  function av(name) { return '<span class="av ' + colorOf(name) + '" aria-hidden="true">' + initial(name) + '</span>'; }
  function plural(n, one, many) { return n + ' ' + (n > 1 ? many : one); }
  function todayIso() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function daysTo(iso) {
    var p = String(iso || '').split('-').map(Number);
    if (p.length !== 3) return null;
    var t = new Date();
    return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
  }
  function jLabel(iso) {
    var n = daysTo(iso);
    if (n === null) return '';
    if (n > 0) return 'J-' + n;
    if (n === 0) return 'JOUR J';
    return 'BRAVO';
  }
  var JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  function dayLabel(iso) {
    var p = String(iso).split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    return { top: String(p[2]).padStart(2, '0') + '.' + String(p[1]).padStart(2, '0'), wd: JOURS[d.getDay()] };
  }
  function bigDate(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return '';
    return dayLabel(iso).wd.toUpperCase() + ' ' + p[2] + '.' + p[1] + '.' + p[0].slice(2);
  }
  function isoToShort(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }

  var ICON = {
    chev: '<svg class="chev" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    back: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    heart: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/>',
    poles: '<circle cx="8" cy="9" r="4"/><circle cx="17" cy="15" r="4"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    up: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    run: '<circle cx="14" cy="4.5" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-4h5l3 4 3 1M11 15l1-6"/>',
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    cam: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6"/>'
  };
  ICON.strava = '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">' + ICON.pulse + '</svg>';
  ICON.insta = '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">' + ICON.cam + '</svg>';
  var INSTA = 'https://www.instagram.com/offtrack.club/';
  function nextEventLabel() {
    var ev = ((data && data.agenda && data.agenda.events) || [])[0];
    if (!ev) return 'SPEED, SOCIAL et les courses du club';
    var t = String(ev.titre || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
    if (t.length > 34) t = t.slice(0, 33).trim() + '…';
    return 'Prochain : ' + t + ' · ' + isoToShort(ev.date);
  }
  function ic(name, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true" viewBox="0 0 24 24">' + ICON[name] + '</svg>'; }

  /* ---------- État ---------- */

  var data = DEMO ? JSON.parse(JSON.stringify(window.OT_DEMO || {})) : store.get('ot-data', null);
  var loadError = '';
  var ui = {
    pole: null, filter: 'all', todoAll: false,
    reg: { step: 'code', code: '', nb: 6, result: null, error: '' },
    team: { token: null, info: null, error: '', done: null },
    busy: false
  };
  var prenom = store.get('ot-prenom', '');
  var voted = store.get('ot-votes', []);

  /* ---------- Échanges avec le script Google ---------- */

  function apiGet(params) {
    if (DEMO) return Promise.resolve(demoGet(params));
    var url = API + (API.indexOf('?') < 0 ? '?' : '&') + new URLSearchParams(params).toString();
    return fetch(url, { redirect: 'follow' }).then(readJson);
  }
  function apiPost(body) {
    if (DEMO) return new Promise(function (res, rej) { setTimeout(function () { try { res(demoPost(body)); } catch (e) { rej(e); } }, 250); });
    return fetch(API, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(readJson);
  }
  function readJson(r) {
    return r.json().catch(function () { throw new Error('Réponse illisible du serveur.'); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || 'Erreur inconnue.');
      return j.data;
    });
  }
  function netMsg(e) {
    var m = String((e && e.message) || e || '');
    if (/fetch|network|load failed/i.test(m)) return 'Pas de connexion. Vérifie ton réseau et réessaie.';
    return m;
  }

  function loadData(silent) {
    return apiGet({ action: 'data' }).then(function (d) {
      data = d; loadError = '';
      if (!DEMO) store.set('ot-data', d);
      render(true);
    }).catch(function (e) {
      loadError = netMsg(e);
      if (!silent || !data) render(true);
    });
  }

  /* ---------- Mode démo : mêmes réponses que le script, en mémoire ---------- */

  var demoTeam = ['Camille', 'Tom'];
  function demoGet(p) {
    if (p.action === 'team') {
      if (p.token !== 'demo0000team') throw new Error("Ce lien d'équipe n'existe pas. Vérifie-le auprès de ton capitaine.");
      var dp = demoTeam; return { nom: 'Équipe démo', coureursPrevus: 6, coureursInscrits: dp.length, signataires: dp.slice(), terminee: dp.length >= 6, max: 6, dateLimite: '2027-04-29', waiverUrl: 'https://example.com/decharge', waiverVersion: 'v1', briefingUrl: 'https://example.com/briefing' };
    }
    return JSON.parse(JSON.stringify(data));
  }
  function demoSince(n, d) {
    if (!/^20\d\d-\d\d$/.test(d || '')) return;
    data.membres = data.membres || [];
    var m = data.membres.filter(function (x) { return norm(x.prenom) === norm(n); })[0];
    if (m) m.depuis = d; else data.membres.push({ prenom: n, depuis: d });
  }
  function demoPost(b) {
    function sujet(id) { var s = data.sujets.filter(function (x) { return x.id === id; })[0]; if (!s) throw new Error("Ce sujet n'existe pas ou plus."); return s; }
    function need(n) { if (String(n || '').trim().length < 2) throw new Error('Indique ton prénom.'); return String(n).trim(); }
    var s, n;
    switch (b.action) {
      case 'join':
        s = sujet(b.sujet); n = need(b.prenom);
        if (s.done) throw new Error('Ce sujet est déjà bouclé.');
        if (!hasName(s.benevoles, n)) s.benevoles.push(n);
        demoSince(n, b.depuis);
        s.statut = 'ongoing'; demoRebuild(); return {};
      case 'update':
        s = sujet(b.sujet); n = need(b.prenom);
        if (String(b.texte || '').trim().length < 3) throw new Error('Écris quelques mots pour ta mise à jour.');
        s.updates.unshift({ date: isoToShort(b.date) || isoToShort(todayIso()), prenom: n, texte: String(b.texte).trim() });
        return {};
      case 'done':
        s = sujet(b.sujet); n = need(b.prenom);
        s.done = true; s.statut = 'done'; s.doneBy = n; s.doneOn = new Date().toLocaleDateString('fr-FR'); demoRebuild(); return {};
      case 'idea':
        if (String(b.texte || '').trim().length < 5) throw new Error('Ton idée est un peu courte : ajoute quelques mots.');
        var id = 'D' + Date.now();
        data.idees.unshift({ id: id, texte: String(b.texte).trim(), prenom: String(b.prenom || '').trim(), votes: 0, date: isoToShort(todayIso()) });
        return { id: id };
      case 'vote':
        return {}; // le +1 est déjà affiché par le clic (affichage immédiat)
      case 'help':
        n = need(b.prenom);
        demoSince(n, b.depuis);
        data.todo.taches.forEach(function (t) { if (t.tache === b.tache && !hasName(t.aide, n)) t.aide.push(n); }); return {};
      case 'checkModif':
        if (norm(b.code) !== 'demo') throw new Error('Code incorrect. En démo, le code est DEMO.');
        return {};
      case 'profile':
        n = need(b.prenom);
        if (!/^20\d\d-\d\d$/.test(b.depuis || '')) throw new Error('Choisis depuis quand tu es au club.');
        data.membres = data.membres || [];
        var old = b.ancien ? data.membres.filter(function (x) { return norm(x.prenom) === norm(b.ancien); })[0] : null;
        var clash = data.membres.filter(function (x) { return norm(x.prenom) === norm(n) && x !== old; })[0];
        if (clash) throw new Error('Ce prénom est déjà pris. Ajoute une initiale ou choisis un surnom.');
        if (old && b.token !== old._tok && norm(b.code) !== 'demo') throw new Error('Code de modification incorrect.');
        var names = [norm(n)].concat(old ? [norm(old.prenom)] : []);
        function strip(list) { return list.filter(function (x) { return names.indexOf(norm(x)) < 0; }); }
        var m = old || { alias: [], _tok: 'demo' + Date.now() };
        if (!old) data.membres.push(m);
        m.prenom = n; m.depuis = b.depuis; m.avatar = b.avatar || ''; m.pole = b.pole || '';
        var c2c = String(b.c2c || '').split('\n').filter(String), club = String(b.club || '').split('\n').filter(String);
        data.sujets.forEach(function (x) { x.benevoles = strip(x.benevoles); if (c2c.indexOf(x.id) >= 0 && !x.done) x.benevoles.push(n); });
        data.todo.taches.forEach(function (t) { t.aide = strip(t.aide); if (club.indexOf(t.tache) >= 0) t.aide.push(n); });
        data.poles.forEach(function (p) { p.membres = strip(p.membres); if (m.pole && norm(p.nom) === norm(m.pole)) p.membres.push(n); });
        demoRebuild();
        return { prenom: n, token: m._tok };
      case 'checkCode':
        if (String(b.code || '').trim().toUpperCase() !== 'DEMO') throw new Error("Code incorrect. En démo, le code est DEMO.");
        return { places: data.c2c.limite - data.c2c.equipes };
      case 'registerTeam':
        if (data.c2c.equipes >= data.c2c.limite) throw new Error('Le C2C est complet.');
        data.c2c.equipes++; data.c2c.equipesNoms.push(String(b.equipe).trim());
        data.c2c.equipesListe.push({ nom: String(b.equipe).trim(), prevus: b.nb, signes: 0, terminee: false });
        return { equipe: String(b.equipe).trim(), token: 'demo0000team', rang: data.c2c.equipes, limite: data.c2c.limite };
      case 'registerRunner':
        if (!b.waiver) throw new Error('Tu dois lire le briefing et accepter la décharge pour courir.');
        demoTeam.push(need(b.prenom));
        return { equipe: 'Équipe démo', inscrits: demoTeam.length };
    }
    throw new Error('Action inconnue.');
  }
  function demoRebuild() {
    var by = {}, list = [];
    data.sujets.forEach(function (s) {
      var people = s.benevoles.slice();
      if (s.doneBy && norm(s.doneBy) !== 'orga' && !hasName(people, s.doneBy)) people.push(s.doneBy);
      people.forEach(function (p) {
        var k = norm(p);
        if (!by[k]) { by[k] = { prenom: p, sujets: [] }; list.push(by[k]); }
        by[k].sujets.push({ id: s.id, titre: s.titre, done: s.done });
      });
    });
    data.benevoles = list;
    var done = data.sujets.filter(function (x) { return x.done; }).length;
    data.chantiers.forEach(function (c) {
      if (c.c2c) { c.avancement = done / data.sujets.length; c.detail = plural(done, 'sujet bouclé', 'sujets bouclés') + ' sur ' + data.sujets.length; }
    });
  }

  /* ---------- Feuille du bas, toasts ---------- */

  var sheetEl = document.getElementById('sheet');
  var toastEl = document.getElementById('toast');
  var toastTimer;

  function toast(msg, bad) {
    toastEl.textContent = msg;
    toastEl.className = 'toast' + (bad ? ' bad' : '');
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, bad ? 5000 : 3200);
  }

  /** Demande le prénom (pré-rempli avec le dernier utilisé). Résout avec le prénom, ou null. */
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function monthLabel(ym) { var p = String(ym || '').split('-'); return p.length === 2 ? MOIS[Number(p[1]) - 1] + ' ' + p[0] : ''; }
  function canon(name) { return window.OTWorld ? window.OTWorld.canonical(data, name) : String(name || '').trim(); }
  function knownPeople() {
    if (!window.OTWorld) return [];
    return window.OTWorld.model(data).people.map(function (p) { return p.name; }).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }
  function knownSince(name) {
    var k = norm(canon(name));
    var m = (data.membres || []).filter(function (x) { return norm(x.prenom) === k && x.depuis; })[0];
    return m ? m.depuis : (norm(store.get('ot-depuis-nom', '')) === k ? store.get('ot-depuis', '') : '');
  }
  function sinceSelect(cur) {
    var d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, opts = '';
    while (y > 2025 || (y === 2025 && m >= 1)) {
      var v = y + '-' + ('0' + m).slice(-2);
      opts += '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + monthLabel(v) + (v === '2025-01' ? ' · la création du club' : '') + '</option>';
      m--; if (m === 0) { m = 12; y--; }
    }
    return '<label class="f">Au club depuis<select class="in" name="since" required><option value="">Choisis le mois</option>' + opts + '</select>' +
      '<span class="small muted">Ton ancienneté rapporte de l\'XP et des badges.</span></label>';
  }
  var lastSince = '';
  function askName(title, text, okLabel, withSince) {
    return new Promise(function (resolve) {
      sheetEl.innerHTML =
        '<form class="box" role="dialog" aria-modal="true" aria-labelledby="sh-t" novalidate>' +
        '<h3 id="sh-t">' + esc(title) + '</h3>' +
        (text ? '<p class="muted small">' + esc(text) + '</p>' : '') +
        (function () {
          var names = knownPeople(); if (!names.length) return '';
          var me = norm(canon(prenom));
          return '<div class="who"><span class="small muted">C\'est toi ? Touche ton prénom</span><div class="who-list">' +
            names.map(function (n) { return '<button type="button" class="who-n' + (norm(n) === me ? ' on' : '') + '" data-name="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div></div>';
        })() +
        '<label class="f">' + (knownPeople().length ? 'Sinon, tape ton prénom' : 'Ton prénom') + '<input class="in" name="p" autocomplete="given-name" maxlength="40" required value="' + esc(canon(prenom)) + '" placeholder="ex. Camille"></label>' +
        (withSince ? '<div class="since-wrap">' + sinceSelect(knownSince(prenom)) + '</div>' : '') +
        '<button class="btn" type="submit">' + esc(okLabel || 'Valider') + '</button>' +
        '<button class="btn line" type="button" data-x>Annuler</button></form>';
      sheetEl.hidden = false;
      var form = sheetEl.querySelector('form');
      var input = form.querySelector('input[name=p]');
      var wrap = form.querySelector('.since-wrap'), sel = form.querySelector('select[name=since]');
      // l'ancienneté n'est demandée qu'aux personnes dont on ne la connaît pas encore
      function syncSince() {
        if (!wrap) return;
        var d = knownSince(input.value);
        wrap.hidden = !!d;
        if (d) sel.value = d;
      }
      form.querySelectorAll('.who-n').forEach(function (b) {
        b.addEventListener('click', function () {
          form.querySelectorAll('.who-n').forEach(function (x) { x.classList.toggle('on', x === b); });
          input.value = b.getAttribute('data-name'); input.classList.remove('err'); syncSince();
        });
      });
      input.addEventListener('input', function () {
        form.querySelectorAll('.who-n').forEach(function (x) { x.classList.toggle('on', norm(x.getAttribute('data-name')) === norm(canon(input.value))); });
        syncSince();
      });
      syncSince();
      if (!knownPeople().length) setTimeout(function () { input.focus(); input.select(); }, 50);
      function close(v) { sheetEl.hidden = true; sheetEl.innerHTML = ''; resolve(v); }
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = canon(input.value.trim());
        if (v.length < 2) { input.classList.add('err'); return; }
        if (sel && !sel.value) {
          sel.classList.add('err'); sel.focus();
          var hint = sel.parentNode.querySelector('.small'); if (hint) { hint.textContent = 'Choisis le mois où tu es arrivé au club.'; hint.style.color = 'var(--pink)'; }
          return;
        }
        lastSince = sel ? sel.value : '';
        if (sel) { store.set('ot-depuis', sel.value); store.set('ot-depuis-nom', v); }
        prenom = v; store.set('ot-prenom', v); close(v);
      });
      form.querySelector('[data-x]').addEventListener('click', function () { close(null); });
      sheetEl.onclick = function (e) { if (e.target === sheetEl) close(null); };
    });
  }

  function run(body, okMsg) {
    if (ui.busy) return Promise.resolve(null);
    ui.busy = true;
    return apiPost(body).then(function (res) {
      ui.busy = false;
      if (okMsg) toast(okMsg);
      return loadData(true).then(function () { return res || {}; });
    }).catch(function (e) {
      ui.busy = false;
      toast(netMsg(e), true);
      return null;
    });
  }

  /* ---------- Gabarits ---------- */

  function header(title, sub, opts) {
    opts = opts || {};
    return '<header class="head">' +
      '<div class="px ' + (opts.pink ? 'pink' : 'blue') + '" style="width:260px;height:220px;right:-90px;top:-100px"></div>' +
      (opts.back ? '<a class="back" href="' + opts.back[0] + '">' + ICON.back + esc(opts.back[1]) + '</a>' : '') +
      '<h1>' + title + '</h1>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + '</header>';
  }
  function demoBanner() {
    return DEMO ? '<p class="banner-demo">Mode démo : les données sont fictives et rien n\'est enregistré.</p>' : '';
  }
  function errorBox() {
    if (!loadError) return '';
    return '<div class="section"><div class="card line"><p>' + esc(loadError) + '</p>' +
      '<button class="btn sm" data-act="reload">Réessayer</button></div></div>';
  }
  function people(list) {
    if (!list || !list.length) return '';
    return '<span class="people"><span class="avs">' + list.slice(0, 4).map(av).join('') + '</span>' +
      esc(plural(list.length, 'bénévole', 'bénévoles')) + '</span>';
  }
  function sujetTile(s, withTheme) {
    var foot;
    if (s.done) foot = '<span class="tag-done">Bouclé' + (s.doneBy && norm(s.doneBy) !== 'orga' ? ' par ' + esc(s.doneBy) : '') + '</span>';
    else if (s.benevoles.length) foot = people(s.benevoles);
    else foot = '<span class="tag-open">À prendre</span>';
    return '<a class="tile" href="#/sujet/' + encodeURIComponent(s.id) + '">' + (withTheme ? themeChip('C2C') : '') +
      '<span class="t">' + esc(s.titre) + '</span>' +
      (s.resume ? '<span class="d">' + esc(s.resume) + '</span>' : '') + foot + '</a>';
  }

  /* ---------- Pages ---------- */

  function viewHome() {
    var c = data.c2c, open = data.sujets.filter(function (s) { return !s.done && !s.benevoles.length; }).length;
    var done = data.sujets.filter(function (s) { return s.done; }).length;
    var full = c.equipes >= c.limite;
    var M = window.OTWorld ? window.OTWorld.model(data) : null;
    return '<div class="topbar"><img src="img/logo.png" alt="OFFTRACK"><span>HUB DU CLUB</span></div>' + demoBanner() +
      (M ? worldBlock(M) : '') +
      '<section class="hero">' +
      '<div class="px blue" style="width:280px;height:220px;right:-90px;top:-90px"></div>' +
      '<div class="px pink" style="width:140px;height:120px;left:-50px;bottom:-60px"></div>' +
      '<a href="#/c2c" style="text-decoration:none;color:inherit;display:block">' +
      '<span class="label pink">Coast to Coast</span>' +
      '<span class="j">' + esc(jLabel(c.date)) + '</span>' +
      '<span class="small" style="letter-spacing:1px;color:var(--soft)">' + esc(bigDate(c.date)) + ' · CHERBOURG → SAINT-MALO</span></a>' +
      '<div class="stats"><div class="stat"><b>' + c.equipes + '/' + c.limite + '</b><span>équipes inscrites</span></div>' +
      '<div class="stat"><b>' + done + '/' + data.sujets.length + '</b><span>tâches C2C bouclées</span></div></div></section>' +
      errorBox() +
      '<section class="section"><h2>TU VEUX…</h2>' +
      (full ? '' : '<a class="go main" href="#/inscription">' + ic('flag', 'w') + '<span class="tx"><b>Inscrire ton équipe au C2C</b><span>Avec le code donné par l\'orga</span></span>' + ICON.chev + '</a>') +
      '<a class="go" href="#/todo">' + ic('heart', 'p') + '<span class="tx"><b>Filer un coup de main</b><span>' +
      (open ? esc(plural(open, 'tâche cherche', 'tâches cherchent')) + ' quelqu\'un' : 'Toutes les tâches ont quelqu\'un') + '</span></span>' + ICON.chev + '</a>' +
      '<a class="go" href="#/club">' + ic('poles') + '<span class="tx"><b>Savoir qui fait quoi au club</b><span>Les pôles, les membres, les chantiers 2027</span></span>' + ICON.chev + '</a>' +
      '</section>';
  }

  /* ---------- Le quartier et l'équipe (accueil) ---------- */
  function worldBlock(M) {
    var pct = M.to ? Math.round((M.xp - M.from) / (M.to - M.from) * 100) : 100;
    var open = data.sujets.filter(function (s) { return !s.done && !s.benevoles.length; }).length;
    var openClub = ((data.todo && data.todo.taches) || []).filter(function (t) { return !t.aide.length; }).length;
    var empty = (data.poles || []).filter(function (p) { return !(p.membres || []).length; }).map(function (p) { return p.nom; });
    var h = 'OFFTRACK vit et grandit grâce à ses membres !';
    var sub = 'En nous rejoignant tu gagnes : des RP assurés à tes prochaines courses, des dossards et vêtements gratuits, ainsi qu\'une place au paradis.';
    var me = myProfile(), mine = me && M.people.filter(function (p) { return p.key === norm(me.prenom); })[0];
    var crew = M.people, faces = crew.slice(0, 5).map(function (p) { return av(p.name); }).join('');
    var names = crew.slice(0, 2).map(function (p) { return p.name; });
    var proof = crew.length ? names.join(', ') + (crew.length > 2 ? ' et ' + (crew.length - 2) + ' autres font' : crew.length > 1 ? ' font' : ' fait') + ' déjà grandir le quartier.' : 'Sois le premier à faire grandir le quartier.';
    return '<section class="world"><div class="w-head"><span class="label">Le quartier OFFTRACK</span><b>NIV. ' + M.level + '</b></div>' +
      '<div id="world" class="w-box"></div>' +
      '<div class="w-xp" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Progression du quartier"><i style="width:' + pct + '%"></i></div>' +
      '<p class="w-lvl">' + (M.to ? 'Encore ' + (M.to - M.xp) + ' XP avant le niveau ' + (M.level + 1) : 'Niveau maximum atteint') + ' · Touche un bâtiment ou un coureur</p>' +
      '<div class="w-cta"><b>' + esc(h) + '</b><p>' + esc(sub) + '</p>' +
      '<a class="w-proof" href="#/club/benevoles"><span class="avs">' + faces + '</span><span>' + esc(proof) + '</span></a>' +
      (mine ? '<div class="w-me">' + (window.OTWorld ? window.OTWorld.avatar(mine.name, mine.look) : '') + '<span>Salut <b>' + esc(mine.name) + '</b> ! Ton bonhomme est dans le quartier.</span>' +
        '<button class="link" data-act="wizard">Modifier</button></div>' : '') +
      '<button class="btn pink" data-act="wizard">Je veux aider !</button></div></section>';
  }
  var BADGES = [
    { id: 'pont', label: 'Sur le pont', icon: 'flag', col: 'pink', desc: 'Prendre une tâche du C2C', test: function (p) { return p.c2c.length > 0; } },
    { id: 'finisher', label: 'Finisher', icon: 'check', col: 'white', desc: 'Boucler une tâche', test: function (p) { return p.done.length > 0; } },
    { id: 'suisse', label: 'Couteau suisse', icon: 'star', col: 'warm', desc: 'Être sur deux tâches ou plus', test: function (p) { return p.c2c.length >= 2 || (p.poles.length > 0) + (p.c2c.length > 0) + (p.helps > 0) + (p.ideas > 0) + (p.updates > 0) >= 3; } },
    { id: 'reporter', label: 'Reporter', icon: 'pen', col: 'blue', desc: 'Poster une mise à jour', test: function (p) { return p.updates > 0; } },
    { id: 'main', label: 'Coup de main', icon: 'heart', col: 'pink', desc: 'Aider sur la to-do du club', test: function (p) { return p.helps > 0; } },
    { id: 'chef', label: 'Chef de chantier', icon: 'hammer', col: 'white', desc: 'Porter un chantier du club', test: function (p) { return p.chef > 0; } },
    { id: 'fondateur', label: 'De la première heure', icon: 'star', col: 'pink', desc: 'Au club depuis sa création, en janvier 2025', test: function (p) { return p.depuis && p.depuis <= '2025-01'; } },
    { id: 'pilier', label: 'Pilier', icon: 'home', col: 'blue', desc: 'Au club depuis plus d\'un an', test: function (p) { return p.depuis && p.depuis > '2025-01' && p.months >= 12; } },
    { id: 'nouveau', label: 'Petit nouveau', icon: 'spark', col: 'warm', desc: 'Arrivé au club il y a moins de trois mois', test: function (p) { return p.depuis && p.months < 3; } }
  ];
  var BICON = {
    flag: '<path d="M6 21V4M6 4h11l-2.5 4 2.5 4H6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
    pen: '<path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3"/>', bulb: ICON.bulb, heart: ICON.heart,
    hammer: '<path d="M14 4l6 6-2 2-6-6zM12 8l-8 8 3 3 8-8"/>', poles: ICON.poles,
    home: '<path d="M4 11l8-6 8 6v8H4z"/>', spark: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>'
  };
  function badge(b, locked) {
    return '<span class="bdg ' + (locked ? 'off' : b.col) + '" title="' + esc(b.desc) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + BICON[b.icon] + '</svg>' + esc(b.label) + '</span>';
  }
  function crewBlock(M) {
    var list = M.people;
    var shown = ui.allCrew ? list : list.slice(0, 8);
    var rows = shown.map(function (p) {
      var next = [4, 10, 18, 30, 45][p.level - 1], prev = [0, 4, 10, 18, 30, 45][p.level - 1];
      var pct = next ? Math.max(6, Math.round((p.points - prev) / (next - prev) * 100)) : 100;
      var does = [];
      if (p.depuis) does.push('Au club depuis ' + monthLabel(p.depuis));
      if (p.poles.length) does.push('Pôle ' + p.poles.join(', '));
      if (p.c2c.length) does.push('C2C : ' + p.c2c.join(', '));
      if (p.chef) does.push(plural(p.chef, 'tâche de la to-do', 'tâches de la to-do'));
      if (p.helps) does.push(plural(p.helps, 'coup de main', 'coups de main'));
      var bs = p.poles.map(function (n) { return badge({ label: n, icon: 'poles', col: 'blue', desc: 'Membre du pôle ' + n }); }).join('') +
        BADGES.filter(function (b) { return b.test(p); }).map(function (b) { return badge(b); }).join('');
      var isMe = myProfile() && norm(myProfile().prenom) === p.key;
      return '<div class="crew' + (isMe ? ' me' : '') + '"><span class="mini">' + (window.OTWorld ? window.OTWorld.avatar(p.name, p.look) : '') + '</span><div class="crew-tx"><div class="crew-top"><b>' + esc(p.name) + '</b><span class="lvl">NIV. ' + p.level + '</span></div>' +
        '<div class="crew-xp"><i style="width:' + pct + '%"></i></div>' +
        '<p>' + esc(does.join(' · ')) + '</p><div class="bdgs">' + bs + '</div>' +
        (memberOf(p.name) ? '<button class="link edit-m" data-act="editmember" data-v="' + esc(p.name) + '">' + (isMe ? 'Modifier mon bonhomme' : 'C\'est toi ? Modifier') + '</button>' : '') + '</div></div>';
    }).join('');
    var more = list.length > 8 ? '<button class="btn ghost sm" data-act="allcrew">' + (ui.allCrew ? 'Voir moins' : 'Voir les ' + (list.length - 8) + ' autres') + '</button>' : '';
    return '<section class="section" id="benevoles"><h2>LES MEMBRES</h2>' +
      '<p class="small muted">Ceux qui font tourner OFFTRACK. Chaque coup de main fait grandir le quartier et rapporte des badges.</p>' +
      (rows || '<p class="empty">Personne pour l\'instant.</p>') + more +
      '<div class="crew ghost"><span class="av">?</span><div class="crew-tx"><div class="crew-top"><b>TA PLACE EST ICI</b></div>' +
      '<p>Crée ton bonhomme, rejoins un pôle ou prends une tâche : tu apparais ici et dans le quartier.</p>' +
      '<div class="bdgs">' + BADGES.filter(function (b) { return b.id !== 'fondateur' && b.id !== 'nouveau'; }).map(function (b) { return badge(b, true); }).join('') + '</div>' +
      '<button class="btn sm pink" data-act="wizard">Je veux aider !</button></div></div></section>';
  }

  function viewClub(sub) {
    var poles = data.poles || [];
    if (!ui.pole || !poles.some(function (p) { return p.nom === ui.pole; })) ui.pole = poles.length ? poles[Math.min(3, poles.length - 1)].nom : null;
    var W = window.OTWorld;
    var bubbles = '<div class="pgrid">' + poles.map(function (p) {
      var n = (p.membres || []).length, st = W ? W.poleStage(p) : 0;
      return '<button class="pt' + (p.nom === ui.pole ? ' on' : '') + '" data-act="pole" data-v="' + esc(p.nom) + '" aria-pressed="' + (p.nom === ui.pole) + '">' +
        '<span class="pt-art">' + (W ? W.poleSVG(p) : '') + '</span>' +
        '<span class="pt-name">' + esc(p.nom) + '</span>' +
        '<span class="pt-meta">' + (n ? plural(n, 'membre', 'membres') + ' · niv. ' + st : 'En chantier') + '</span></button>';
    }).join('') + '</div>';
    var sel = poles.filter(function (p) { return p.nom === ui.pole; })[0];
    var panel = sel ? '<div class="card" id="pole-card"><h3 style="font-size:22px">' + esc(sel.nom) + '</h3>' +
      '<p style="color:var(--soft)">' + esc(sel.objectif) + '</p><span class="label">Dans le pôle</span>' +
      (sel.membres.length ? '<div class="chips">' + sel.membres.map(function (m) { return '<span class="chip">' + esc(m) + '</span>'; }).join('') + '</div>'
        : '<p class="muted small">Personne pour l\'instant. Ça te tente ?</p>') +
      '<button class="btn sm pink" data-act="joinpole" data-v="' + esc(sel.nom) + '" style="align-self:flex-start">Je rejoins ce pôle</button></div>' : '';

    var ch = (data.chantiers || []).map(function (c) {
      var pct = c.avancement == null ? null : Math.round(c.avancement * 100);
      var inner = '<span class="row-title small muted"><span>' + esc(c.periode.toUpperCase()) + '</span><span>' + (pct == null ? '' : pct + ' %') + '</span></span>' +
        '<span class="t" style="font-family:AB;font-size:16px">' + esc(c.titre) + '</span>' +
        '<span class="bar"><span style="width:' + (pct || 0) + '%"></span></span>' +
        (c.detail ? '<span class="small muted">' + esc(c.detail) + '</span>' : '');
      return c.c2c ? '<a class="tile" href="#/c2c">' + inner + '</a>' : '<div class="tile">' + inner + '</div>';
    }).join('');

    var M = window.OTWorld ? window.OTWorld.model(data) : null;
    if (sub === 'benevoles') setTimeout(function () { var k = document.getElementById('benevoles'); if (k) k.scrollIntoView(); }, 30);
    return header('LE CLUB', 'Les pôles, les membres et les chantiers 2027.') + demoBanner() + errorBox() +
      '<section class="section"><div class="row-title"><h2 class="sec-title">LES PÔLES</h2><small>Touche un bâtiment</small></div>' + bubbles + panel + '</section>' +
      (M ? crewBlock(M) : '') +
      '<section class="section"><h2>CHANTIERS 2027</h2>' + ch + '</section>';
  }

  /* ---------- « Je veux aider ! » : créer (ou modifier) son bonhomme ---------- */
  function myProfile() { var m = store.get('ot-moi', null); return m && m.prenom ? m : null; }
  function memberOf(name) {
    var k = norm(canon(name));
    return (data.membres || []).filter(function (m) { return norm(m.prenom) === k; })[0] || null;
  }
  function openWizard(opts) {
    opts = opts || {};
    var W = window.OTWorld; if (!W) return;
    var me = myProfile();
    var editName = opts.editName || (me ? me.prenom : '');
    var mem = editName ? memberOf(editName) : null;
    if (editName && !mem) editName = '';                       // profil plus dans le Sheet : on repart de zéro
    var st = {
      step: 0, prenom: editName || '', look: (mem && W.parseLook(mem.avatar)) || W.lookFromHash(String(Date.now())),
      pole: mem ? (mem.pole || '') : '', depuis: mem ? (mem.depuis || '') : '',
      c2c: {}, club: {}, code: opts.code || '', err: ''
    };
    if (editName) {
      data.sujets.forEach(function (s) { if (!s.done && hasName(s.benevoles, editName)) st.c2c[s.id] = true; });
      ((data.todo && data.todo.taches) || []).forEach(function (t) { if (hasName(t.aide, editName)) st.club[t.tache] = true; });
    }
    if (opts.pole) st.pole = opts.pole;
    if (opts.c2c) st.c2c[opts.c2c] = true;
    if (opts.club) st.club[opts.club] = true;
    var L = W.LOOK, STEPS = ['Ton bonhomme', 'Ton pôle', 'Tes tâches', 'Au club depuis'];

    function swatches(key, colors) {
      return '<div class="sw-row">' + colors.map(function (c, i) {
        return '<button type="button" class="sw' + (st.look[key] === i ? ' on' : '') + '" data-k="' + key + '" data-v="' + i + '" style="background:' + c + '" aria-label="Choix ' + (i + 1) + '"></button>';
      }).join('') + '</div>';
    }
    function choices(key, labels) {
      return '<div class="ch-row">' + labels.map(function (l, i) {
        return '<button type="button" class="ch' + (st.look[key] === i ? ' on' : '') + '" data-k="' + key + '" data-v="' + i + '">' + esc(l) + '</button>';
      }).join('') + '</div>';
    }
    function stepHTML() {
      if (st.step === 0) {
        return '<div class="wz-hero">' + W.avatar(st.prenom || 'x', st.look) + '</div>' +
          '<label class="f">Ton prénom ou ton surnom<input class="in" name="prenom" maxlength="30" autocomplete="nickname" value="' + esc(st.prenom) + '" placeholder="ex. Camille, Speedy, Nico B"></label>' +
          '<span class="label">Peau</span>' + swatches('s', L.skins) +
          '<span class="label">Cheveux</span>' + swatches('h', L.hair) + choices('l', ['Courts', 'Longs']) +
          '<span class="label">Maillot</span>' + swatches('t', L.shirts) +
          '<span class="label">Accessoire</span>' + choices('a', ['Aucun', 'Casquette', 'Bandeau']);
      }
      if (st.step === 1) {
        return '<p class="small muted">Les pôles font tourner le club. Rejoins-en un si tu veux, ton bonhomme se baladera devant son bâtiment.</p>' +
          '<div class="wz-poles">' + (data.poles || []).map(function (p) {
            return '<button type="button" class="wz-pole' + (norm(st.pole) === norm(p.nom) ? ' on' : '') + '" data-pole="' + esc(p.nom) + '"><span class="wz-art">' + W.poleSVG(p) + '</span>' +
              '<b>' + esc(p.nom) + '</b><span>' + esc(p.objectif || '') + '</span></button>';
          }).join('') + '</div>' +
          '<button type="button" class="ch wide' + (!st.pole ? ' on' : '') + '" data-pole="">Pas de pôle pour l\'instant</button>';
      }
      if (st.step === 2) {
        var items = todoItems().filter(function (it) { return !it.done; });
        return '<p class="small muted">Choisis une ou plusieurs tâches, ou passe cette étape. Tu pourras en prendre d\'autres plus tard.</p>' +
          PRIOS.map(function (g) {
            var list = items.filter(function (it) { return it.prio === g[0]; });
            if (!list.length) return '';
            return '<span class="label" style="margin-top:6px">' + g[1] + '</span>' + list.map(function (it) {
              var key = it.kind === 'c2c' ? it.s.id : it.t.tache, on = it.kind === 'c2c' ? st.c2c[key] : st.club[key];
              var who = it.kind === 'c2c' ? it.s.benevoles : it.t.aide;
              return '<button type="button" class="wz-task' + (on ? ' on' : '') + '" data-kind="' + it.kind + '" data-key="' + esc(key) + '">' +
                '<span class="box-ck" aria-hidden="true"></span><span class="wz-tx">' + themeChip(it.theme) +
                '<b>' + esc(it.kind === 'c2c' ? it.s.titre : it.t.tache) + '</b>' +
                '<span>' + (who.length ? esc(plural(who.length, 'personne dessus', 'personnes dessus')) : 'Personne dessus pour l\'instant') + '</span></span></button>';
            }).join('');
          }).join('');
      }
      return '<p class="small muted">Ton ancienneté rapporte de l\'XP et des badges.</p>' +
        sinceSelect(st.depuis).replace('<span class="small muted">Ton ancienneté rapporte de l\'XP et des badges.</span>', '') +
        '<div class="wz-recap">' + W.avatar(st.prenom, st.look) + '<span><b>' + esc(st.prenom) + '</b>' +
        esc([st.pole ? 'Pôle ' + st.pole : 'Sans pôle', plural(Object.keys(st.c2c).length + Object.keys(st.club).length, 'tâche', 'tâches')].join(' · ')) + '</span></div>';
    }
    var lastStep = -1;
    function draw() {
      var prevBody = sheetEl.querySelector('.wiz .wz-body'), keep = prevBody && lastStep === st.step ? prevBody.scrollTop : 0, still = !!prevBody;
      lastStep = st.step;
      sheetEl.innerHTML = '<div class="box wiz' + (still ? ' still' : '') + '" role="dialog" aria-modal="true" aria-labelledby="wz-t">' +
        '<div class="wz-top"><span class="dots">' + STEPS.map(function (x, i) { return '<i class="' + (i <= st.step ? 'on' : '') + '"></i>'; }).join('') + '</span>' +
        '<button type="button" class="link" data-wz="close">Fermer</button></div>' +
        '<h3 id="wz-t">' + (st.step === 0 ? (editName ? 'MODIFIE TON BONHOMME' : 'CRÉE TON BONHOMME') : STEPS[st.step].toUpperCase()) + '</h3>' +
        '<div class="wz-body">' + stepHTML() + '</div>' +
        (st.err ? '<p class="err-msg">' + esc(st.err) + '</p>' : '') +
        '<div class="wz-nav">' + (st.step ? '<button type="button" class="btn ghost" data-wz="back">Retour</button>' : '') +
        '<button type="button" class="btn pink" data-wz="next">' + (st.step === 3 ? (editName ? 'Enregistrer' : 'C\'est parti !') : st.step === 2 && !Object.keys(st.c2c).length && !Object.keys(st.club).length ? 'Passer' : 'Suivant') + '</button></div></div>';
      sheetEl.hidden = false;
      sheetEl.querySelector('.wz-body').scrollTop = keep;
      var inp = sheetEl.querySelector('input[name=prenom]');
      if (inp) inp.addEventListener('input', function () { st.prenom = inp.value; });
      var sel = sheetEl.querySelector('select[name=since]');
      if (sel) sel.addEventListener('change', function () { st.depuis = sel.value; st.err = ''; var em = sheetEl.querySelector('.err-msg'); if (em) em.remove(); });
      if (inp) inp.addEventListener('input', function () { if (st.err) { st.err = ''; var em = sheetEl.querySelector('.err-msg'); if (em) em.remove(); } });
    }
    function close() { sheetEl.hidden = true; sheetEl.innerHTML = ''; sheetEl.onclick = null; }
    sheetEl.onclick = function (e) {
      var t = e.target.closest('button'); if (!t || !sheetEl.contains(t)) return;
      if (t.dataset.k) { st.look[t.dataset.k] = Number(t.dataset.v); draw(); return; }
      if (t.hasAttribute('data-pole')) { st.pole = t.getAttribute('data-pole'); draw(); return; }
      if (t.dataset.kind) { var bag = t.dataset.kind === 'c2c' ? st.c2c : st.club, k = t.getAttribute('data-key'); if (bag[k]) delete bag[k]; else bag[k] = true; draw(); return; }
      var a = t.dataset.wz;
      if (a === 'close') close();
      else if (a === 'back') { st.err = ''; st.step--; draw(); }
      else if (a === 'next') {
        st.err = '';
        if (st.step === 0) {
          st.prenom = (sheetEl.querySelector('input[name=prenom]').value || '').trim();
          var taken = !editName || norm(st.prenom) !== norm(editName) ? memberOf(st.prenom) : null;
          if (st.prenom.length < 2) { st.err = 'Indique ton prénom ou ton surnom.'; draw(); return; }
          if (taken) { st.err = 'Ce prénom est déjà pris. Ajoute une initiale ou choisis un surnom.'; draw(); return; }
        }
        if (st.step < 3) { st.step++; draw(); return; }
        if (!st.depuis) { st.err = 'Choisis le mois où tu es arrivé au club.'; draw(); return; }
        submit();
      }
    };
    function submit() {
      var body = { action: 'profile', prenom: st.prenom, avatar: W.lookCode(st.look), pole: st.pole, depuis: st.depuis,
        c2c: Object.keys(st.c2c).join('\n'), club: Object.keys(st.club).join('\n') };
      if (editName) { body.ancien = editName; if (st.code) body.code = st.code; else if (me && norm(me.prenom) === norm(editName)) body.token = me.token; }
      var btn = sheetEl.querySelector('[data-wz=next]'); btn.disabled = true; btn.textContent = 'Envoi…';
      apiPost(body).then(function (res) {
        if (!st.code || !me || norm(me.prenom) === norm(editName)) store.set('ot-moi', { prenom: res.prenom || st.prenom, token: res.token });
        prenom = res.prenom || st.prenom; store.set('ot-prenom', prenom);
        return loadData(true).then(function () {
          sheetEl.innerHTML = '<div class="box wiz"><div class="wz-hero big">' + W.avatar(prenom, st.look) + '</div>' +
            '<h3 style="text-align:center">' + (editName ? 'C\'EST ENREGISTRÉ !' : 'BIENVENUE DANS LE QUARTIER, ' + esc(prenom.toUpperCase()) + ' !') + '</h3>' +
            '<p class="muted" style="text-align:center;margin:0">' + (editName ? 'Ton bonhomme est à jour.' : 'Ton bonhomme vient d\'arriver. Va lui faire coucou !') + '</p>' +
            '<button type="button" class="btn pink" data-wz="see">Voir mon bonhomme</button></div>';
          sheetEl.onclick = function (e) {
            if (!e.target.closest('[data-wz=see]')) return;
            close();
            if (location.hash !== '#/') location.hash = '#/'; else render(true);
            setTimeout(function () { var w = document.getElementById('world'); if (w) w.scrollIntoView({ block: 'center' }); if (window.OTWorld && window.OTWorld.greet) window.OTWorld.greet(prenom); }, 350);
          };
        });
      }).catch(function (e) {
        st.err = /Action inconnue/.test(e.message) ? 'L\'app est en pleine mise à jour. Réessaie dans quelques minutes.' : netMsg(e);
        if (/déjà pris/.test(e.message)) st.step = 0;
        draw();
      });
    }
    draw();
  }
  function askModifCode(name) {
    sheetEl.innerHTML = '<form class="box" novalidate><h3>MODIFIER ' + esc(name.toUpperCase()) + '</h3>' +
      '<p class="muted small">Ce bonhomme a été créé sur un autre téléphone. Tape le code de modification donné par l\'orga.</p>' +
      '<label class="f">Code<input class="in" name="code" autocomplete="off" autocapitalize="characters" style="font-family:AB;letter-spacing:2px"></label>' +
      '<p class="err-msg" hidden></p><button class="btn" type="submit">Continuer</button><button class="btn ghost" type="button" data-x>Annuler</button></form>';
    sheetEl.hidden = false;
    var f = sheetEl.querySelector('form'), msg = f.querySelector('.err-msg');
    f.querySelector('[data-x]').onclick = function () { sheetEl.hidden = true; sheetEl.innerHTML = ''; };
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var code = f.querySelector('input').value;
      apiPost({ action: 'checkModif', code: code }).then(function () { openWizard({ editName: name, code: code }); })
        .catch(function (err) { msg.hidden = false; msg.textContent = netMsg(err); });
    });
  }

  /* ---------- La To Do : C2C + club, par priorité et par thème ---------- */
  var PRIOS = [['P1', 'P1 · PRIORITAIRE'], ['P2', 'P2 · IMPORTANT'], ['P3', 'P3 · QUAND ON PEUT']];
  function taskTheme(t) {
    var poles = (data.poles || []).map(function (p) { return p.nom; });
    var su = norm(t.sujet), txt = norm(t.sujet + ' ' + t.tache);
    for (var i = 0; i < poles.length; i++) if (norm(poles[i]) === su) return poles[i];
    if (/c2c|coast/.test(txt)) return 'C2C';
    var rules = [[/marque|partenar|sponsor|kotcha|tiria|collab/, 'partenar'], [/t-?shirt|merch|affiche|logo|drapeau|visuel|\bda\b|crea/, 'crea'],
      [/video|reel|film/, 'video'], [/photo/, 'photo'], [/social|cafe/, 'social'], [/speed|fraction|seance/, 'speed'], [/calendrier|course/, 'calend']];
    for (var r = 0; r < rules.length; r++) {
      if (rules[r][0].test(txt)) { var hit = poles.filter(function (p) { return norm(p).indexOf(rules[r][1]) === 0; })[0]; if (hit) return hit; }
    }
    return 'CLUB';
  }
  function themeChip(th) { return '<span class="theme ' + (th === 'C2C' ? 'c2c' : th === 'CLUB' ? 'club' : 'pole') + '">' + esc(th) + '</span>'; }
  function todoItems() {
    var items = data.sujets.map(function (s) {
      return { kind: 'c2c', prio: s.prio || 'P2', theme: 'C2C', done: s.done, open: !s.done && !s.benevoles.length,
        mine: hasName(s.benevoles, prenom) || norm(s.doneBy) === norm(prenom), s: s };
    });
    ((data.todo && data.todo.taches) || []).forEach(function (t) {
      items.push({ kind: 'club', prio: t.prio || 'P3', theme: taskTheme(t), done: false, open: !t.aide.length,
        mine: hasName(t.aide, prenom) || norm(t.responsable) === norm(prenom), t: t });
    });
    return items;
  }
  function clubCard(t, th) {
    var mine = hasName(t.aide, prenom);
    return '<div class="tile todo-club">' + themeChip(th) +
      '<span class="t">' + esc(t.tache) + '</span>' +
      '<span class="d">' + [t.responsable ? 'Porté par ' + t.responsable : '', t.echeance ? 'Pour le ' + t.echeance : ''].filter(Boolean).map(esc).join(' · ') + '</span>' +
      (t.aide.length ? people(t.aide) : '<span class="tag-open">Cherche un coup de main</span>') +
      (mine ? '<span class="small" style="color:#6E95F0">Tu as proposé ton aide</span>'
        : '<button class="link" data-act="help" data-v="' + esc(t.tache) + '">Je donne un coup de main</button>') + '</div>';
  }
  function viewTodo(themeArg) {
    var all = todoItems(), theme = themeArg ? decodeURIComponent(themeArg).toUpperCase() : '';
    var themes = [];
    all.forEach(function (it) { if (themes.indexOf(it.theme) < 0) themes.push(it.theme); });
    var order = ['C2C'].concat((data.poles || []).map(function (p) { return p.nom; })).concat(['CLUB']);
    themes.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    var list = all.filter(function (it) { return !theme || it.theme === theme; });
    var st = ui.todoStatus || 'all';
    var shown = list.filter(function (it) { return st === 'open' ? it.open : st === 'mine' ? it.mine : true; });
    var html = PRIOS.map(function (g) {
      var items = shown.filter(function (it) { return !it.done && it.prio === g[0]; });
      return items.length ? '<h2 class="group-title ' + g[0].toLowerCase() + '">' + g[1] + '</h2>' +
        items.map(function (it) { return it.kind === 'c2c' ? sujetTile(it.s, true) : clubCard(it.t, it.theme); }).join('') : '';
    }).join('');
    var done = shown.filter(function (it) { return it.done; });
    if (done.length) {
      html += '<div class="card line" style="margin-top:6px"><span class="label">Déjà bouclées · ' + done.length + '</span>' +
        done.map(function (it) { return '<a href="#/sujet/' + encodeURIComponent(it.s.id) + '" class="small muted donelink">' + esc(it.s.titre) + '</a>'; }).join('') + '</div>';
    }
    if (!html) {
      html = '<p class="empty">' + (st === 'mine'
        ? (prenom ? 'Tu n\'as pas encore de tâche, ' + esc(prenom) + '. Choisis-en une dans « Tout ».' : 'Prends une tâche pour la retrouver ici.')
        : st === 'open' ? 'Tout a déjà quelqu\'un. Merci à tous !' : 'Rien dans la To Do pour l\'instant.') + '</p>';
    }
    var open = list.filter(function (it) { return it.open; }).length;
    function f(v, l) { return '<button class="' + (st === v ? 'on' : '') + '" data-act="tstatus" data-v="' + v + '">' + l + '</button>'; }
    function tc(th, l) { return '<a class="' + (theme === th ? 'on' : '') + '" href="#/todo' + (th ? '/' + encodeURIComponent(th) : '') + '">' + esc(l) + '</a>'; }
    return header('TO DO', 'Ce qu\'il y a à faire pour le C2C et pour le club, par priorité.') + demoBanner() + errorBox() +
      '<div class="themes">' + tc('', 'Tout') + themes.map(function (th) { return tc(th, th); }).join('') + '</div>' +
      '<div class="filters">' + f('all', 'Tout') + f('open', 'À prendre · ' + open) + f('mine', 'Mes tâches') + '</div>' +
      '<section class="section">' + html + '</section>';
  }

  function c2cTop(active) {
    var c = data.c2c, full = c.equipes >= c.limite, pct = Math.min(100, Math.round(c.equipes / Math.max(c.limite, 1) * 100));
    var reg = (!c.inscriptionsOuvertes || full)
      ? '<div class="reg" style="background:var(--panel)"><span class="r1"><b>' + (full ? 'C\'EST COMPLET' : 'INSCRIPTIONS FERMÉES') + '</b><b>' + c.equipes + '/' + c.limite + '</b></span>' +
        '<span class="small muted">' + (full ? 'Les ' + c.limite + ' équipes sont au départ.' : 'Elles rouvrent bientôt, reste à l\'écoute.') + '</span></div>'
      : '<a class="reg" href="#/inscription"><span class="r1"><b>INSCRIS TON ÉQUIPE</b><b>' + c.equipes + '/' + c.limite + '</b></span>' +
        '<span class="bar"><span style="width:' + pct + '%"></span></span>' +
        '<span class="r3"><span>' + c.limite + ' équipes max · code donné par l\'orga</span><b style="font-family:AB;font-weight:normal">J\'ai un code ›</b></span></a>';
    return '<header class="head"><div class="px pink" style="width:150px;height:130px;right:-50px;top:-60px"></div>' +
      '<div class="px blue" style="width:300px;height:230px;left:120px;top:-40px"></div>' +
      '<h1 style="font-size:44px">COAST<br><span class="out">TO COAST</span></h1>' +
      '<p class="sub" style="letter-spacing:1px">' + esc(jLabel(c.date) + ' · ' + bigDate(c.date)) + '</p></header>' + demoBanner() + reg +
      '<nav class="tabs" aria-label="Coast to Coast">' +
      '<a href="#/c2c" class="on">Le projet</a>' +
      '<a href="#/todo/C2C">To Do C2C</a>' +
      '<a href="#/club/benevoles">Membres</a></nav>' + errorBox();
  }

  function viewC2C() {
    var list = data.sujets.slice();
    if (ui.filter === 'open') list = list.filter(function (s) { return !s.done && !s.benevoles.length; });
    if (ui.filter === 'mine') list = list.filter(function (s) { return hasName(s.benevoles, prenom) || norm(s.doneBy) === norm(prenom); });
    var groups = [['P1', 'P1 · PRIORITAIRE'], ['P2', 'P2 · IMPORTANT'], ['P3', 'P3 · QUAND ON PEUT']];
    var html = groups.map(function (g) {
      var items = list.filter(function (s) { return !s.done && s.prio === g[0]; });
      return items.length ? '<h2 class="group-title ' + g[0].toLowerCase() + '">' + g[1] + '</h2>' + items.map(sujetTile).join('') : '';
    }).join('');
    var done = list.filter(function (s) { return s.done; });
    if (done.length) {
      html += '<div class="card line" style="margin-top:6px"><span class="label">Déjà bouclés · ' + done.length + '</span>' +
        done.map(function (s) {
          return '<a href="#/sujet/' + encodeURIComponent(s.id) + '" class="small muted donelink">' + esc(s.titre) + '</a>';
        }).join('') + '</div>';
    }
    if (!html) {
      html = '<p class="empty">' + (ui.filter === 'mine'
        ? (prenom ? 'Tu n\'as pas encore de tâche, ' + esc(prenom) + '. Choisis-en une dans « Tous ».' : 'Rejoins une tâche pour la retrouver ici.')
        : 'Toutes les tâches ont au moins un bénévole. Merci à tous !') + '</p>';
    }
    function f(v, l) { return '<button class="' + (ui.filter === v ? 'on' : '') + '" data-act="filter" data-v="' + v + '">' + l + '</button>'; }
    return c2cTop('sujets') + '<div class="filters">' + f('all', 'Tous') + f('open', 'À prendre') + f('mine', 'Mes tâches') + '</div>' +
      '<section class="section">' + html + '</section>';
  }

  function viewSujet(id) {
    var s = data.sujets.filter(function (x) { return x.id === id; })[0];
    if (!s) return header('OUPS', 'Ce sujet est introuvable. Il a peut-être été retiré.', { back: ['#/todo', 'To Do'] }) +
      '<div class="section"><a class="btn" href="#/todo">Voir la To Do</a></div>';
    var mine = hasName(s.benevoles, prenom);
    var pills = '<div class="chips" style="margin-top:8px"><span class="chip ' + s.prio.toLowerCase() + '">' + s.prio + '</span>' +
      '<span class="chip">' + (s.done ? 'Bouclé' : s.benevoles.length ? 'En cours' : 'À prendre') + '</span></div>';
    var out = '<header class="head"><div class="px blue" style="width:240px;height:200px;right:-80px;top:-80px"></div>' +
      '<a class="back" href="#/todo">' + ICON.back + 'To Do</a>' + pills +
      '<h1 style="font-size:32px;margin-top:12px">' + esc(s.titre.toUpperCase()) + '</h1>' +
      (s.resume ? '<p style="margin-top:10px;color:var(--soft)">' + esc(s.resume) + '</p>' : '') + '</header>' + demoBanner() + errorBox();
    if (s.todo.length) {
      out += '<section class="section"><div class="card"><span class="label">Ce qu\'il y a à faire</span><ul class="todo">' +
        s.todo.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div></section>';
    }
    out += '<section class="section"><div class="card"><span class="label">Bénévoles · ' + s.benevoles.length + '</span>' +
      (s.benevoles.length ? '<div class="chips">' + s.benevoles.map(function (b) {
        return '<span class="chip" style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 3px">' + av(b) + esc(b) + '</span>';
      }).join('') + '</div>' : '<p class="muted small">Personne pour l\'instant. Sois le premier !</p>');
    if (s.done) out += '<p class="small" style="color:#6E95F0">Bouclé' + (s.doneBy ? ' par ' + esc(s.doneBy) : '') + (s.doneOn ? ' le ' + esc(s.doneOn) : '') + '. Merci !</p>';
    else if (mine) out += '<p class="small" style="color:#6E95F0">Tu es sur ce sujet, ' + esc(prenom) + '. Tiens l\'équipe au jus juste en dessous.</p>';
    else out += '<button class="btn" data-act="join" data-v="' + esc(s.id) + '">Je m\'y mets</button>';
    out += '</div></section>';

    out += '<section class="section"><div class="card"><span class="label">Fil des mises à jour</span>' +
      (s.updates.length ? '<div class="feed">' + s.updates.map(function (u) {
        return '<div class="feed-item">' + av(u.prenom) + '<div><div class="meta">' + esc(u.prenom) + (u.date ? ' · ' + esc(u.date) : '') + '</div>' +
          '<div class="txt">' + esc(u.texte) + '</div></div></div>';
      }).join('') + '</div>' : '<p class="muted small">Pas encore de nouvelles.</p>');
    if (!s.done) {
      out += '<form data-form="update" data-v="' + esc(s.id) + '" style="display:flex;flex-direction:column;gap:10px;margin-top:4px">' +
        '<label class="f">Ajouter une mise à jour<textarea class="in" name="texte" maxlength="1000" required placeholder="Où tu en es, ce qui bloque, ce qu\'il te faut…"></textarea></label>' +
        '<div style="display:flex;gap:8px;align-items:flex-end"><label class="f" style="flex:1;min-width:0">Date<input class="in" type="date" name="date" value="' + todayIso() + '" max="2027-12-31"></label>' +
        '<button class="btn sm" type="submit">Publier</button></div>' +
        '<span class="small muted">La date du jour est proposée, tu peux la changer.</span></form>';
    }
    out += '</div></section>';
    if (!s.done) {
      out += '<section class="section" style="align-items:center"><button class="btn ghost" style="width:100%" data-act="done" data-v="' + esc(s.id) + '">Marquer comme terminé</button>' +
        '<span class="small muted">On te demandera ton prénom, pour savoir qui a bouclé le sujet.</span></section>';
    }
    return out;
  }

  var MAP = '<svg role="img" aria-label="Carte du parcours, de Cherbourg à Saint-Malo en longeant la côte ouest du Cotentin" width="262" height="310" viewBox="20 5 240 284">' +
    '<path d="M272 300 L272 108 L227 104 L211 92 L201 48 L202 30 L148 37 L100 18 L109 62 L122 99 L151 134 L151 173 L151 221 L184 258 L165 268 L113 258 L89 265 L60 270 L0 277 L0 300 Z" fill="#0A1A3D" stroke="#2E3F6B" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M148 37 L134 50 L127 72 L137 100 L163 134 L164 175 L165 220 L190 262 L176 276 L140 272 L115 268 L93 271" fill="none" stroke="#0056CB" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/>' +
    '<path d="M148 37 L134 50 L127 72 L137 100 L163 134 L164 175 L165 220 L190 262 L176 276 L140 272 L115 268 L93 271" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="6 5"/>' +
    '<circle cx="148" cy="37" r="6" fill="#0056CB" stroke="#FFFFFF" stroke-width="2"/><circle cx="93" cy="271" r="6" fill="#FF3C86" stroke="#FFFFFF" stroke-width="2"/>' +
    '<text x="158" y="33" fill="#FFFFFF" font-family="AR, Archivo, sans-serif" font-size="11" letter-spacing="1">CHERBOURG</text>' +
    '<text x="36" y="287" fill="#FFFFFF" font-family="AR, Archivo, sans-serif" font-size="11" letter-spacing="1">SAINT-MALO</text>' +
    '<text x="186" y="200" fill="#7F8BA8" font-family="AR, Archivo, sans-serif" font-size="9" letter-spacing="1">NORMANDIE</text>' +
    '<text x="40" y="150" fill="#3E5182" font-family="AR, Archivo, sans-serif" font-size="9" letter-spacing="1">LA MANCHE</text></svg>';

  /** Pastille d'état d'une équipe : terminée quand tous ses coureurs ont signé. */
  function statut(ok) { return '<span class="st ' + (ok ? 'ok' : 'wip') + '">' + (ok ? 'Inscription terminée' : 'Inscription en cours') + '</span>'; }
  var DATE_LIMITE = '2027-04-29';
  function limiteTxt(iso) { var p = String(iso || (data && data.c2c && data.c2c.dateLimite) || DATE_LIMITE).split('-').map(Number);
    return (p[2] === 1 ? '1er' : p[2]) + ' ' + ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][p[1] - 1]; }

  function viewProjet() {
    var c = data.c2c;
    var teams = c.equipesListe && c.equipesListe.length
      ? '<div>' + c.equipesListe.map(function (e) {
        return '<div class="team-row"><span class="tn"><b>' + esc(e.nom) + '</b><span>' + esc(plural(e.signes, 'signature', 'signatures')) + ' sur ' + e.prevus + '</span></span>' + statut(e.terminee) + '</div>';
      }).join('') + '</div>'
      : c.equipesNoms && c.equipesNoms.length
      ? '<div class="chips">' + c.equipesNoms.map(function (n) { return '<span class="chip">' + esc(n) + '</span>'; }).join('') + '</div>'
      : '<p class="muted small">Les premières équipes arrivent bientôt.</p>';
    return c2cTop('projet') +
      '<div class="section" style="padding-top:16px"><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center">' +
      '<div class="stat"><b style="font-size:15px">SAM. 29.05</b><span>2027</span></div>' +
      '<div class="stat"><b style="font-size:15px">~186 KM</b><span>en relais</span></div>' +
      '<div class="stat"><b style="font-size:15px">5 À 8</b><span>par équipe</span></div></div></div>' +
      '<figure class="map">' + MAP + '<span class="km">~186 KM PAR LA CÔTE</span></figure>' +
      '<section class="section" style="padding-left:20px;padding-right:20px;gap:12px">' +
      '<p>Le 29 mai, tu pars de Cherbourg avec un seul objectif : rejoindre Saint-Malo avant que le soleil se couche.</p>' +
      '<p>Pas de parcours imposé. Avec ton équipe, tu traces ta route, tu choisis qui court quoi et quand, et au moins un véhicule vous suit.</p>' +
      '<p>L\'équipe, c\'est 5 à 8 personnes, avec au moins 2 filles et 2 garçons, et au moins 2 conducteurs.</p>' +
      '<p>La course est gratuite, ouverte à tous, et sera là pour mettre à l\'épreuve ton sens de l\'aventure, de la gestion, et du rythme.</p></section>' +
      '<section class="section" style="padding-left:20px;padding-right:20px;gap:0"><span class="label pink" style="margin-bottom:6px">Au programme</span>' +
      '<div class="prog"><span>VENDREDI SOIR</span>Accueil des participants à Cherbourg</div>' +
      '<div class="prog"><span>SAMEDI</span>La course, de Cherbourg à Saint-Malo</div>' +
      '<div class="prog"><span>DIMANCHE</span>Temps libre à Saint-Malo</div></section>' +
      '<section class="section"><div class="card"><span class="label">Checklist par équipe</span><p class="small muted">Chaque équipe s\'en occupe pour elle-même.</p>' +
      '<ul class="todo"><li>Réserver le véhicule, et prévoir au moins 2 conducteurs</li><li>Réserver les logements : vendredi soir à Cherbourg, samedi soir à Saint-Malo</li><li>Construire l\'itinéraire</li><li>Chaque coureur remplit sa fiche et signe la décharge, au plus tard le ' + limiteTxt() + '</li></ul></div></section>' +
      '<section class="section"><div class="card"><span class="label">Équipes inscrites · ' + c.equipes + '/' + c.limite + '</span>' + teams + '</div>' +
      '<p style="padding:0 4px">Un conseil ? <span style="color:var(--pink)">Choisis bien ton équipe.</span> Une question ? On y répond en DM.</p></section>';
  }

  function viewBenevoles() {
    var list = data.benevoles || [];
    var open = data.sujets.filter(function (s) { return !s.done; });
    var covered = open.filter(function (s) { return s.benevoles.length; }).length;
    return c2cTop('benevoles') +
      '<section class="section"><div class="stats" style="margin:0"><div class="stat"><b style="font-size:30px">' + list.length + '</b><span>bénévoles engagés</span></div>' +
      '<div class="stat"><b style="font-size:30px">' + covered + '/' + open.length + '</b><span>tâches ouvertes couvertes</span></div></div>' +
      (list.length ? '<div>' + list.map(function (b) {
        return '<div class="list-row">' + av(b.prenom) + '<div style="display:flex;flex-direction:column;gap:6px"><b style="font-family:AB;font-weight:normal">' + esc(b.prenom) + '</b>' +
          '<div class="chips">' + b.sujets.map(function (s) { return '<a class="chip chiplink" href="#/sujet/' + encodeURIComponent(s.id) + '">' + esc(s.titre) + (s.done ? ' · bouclé' : '') + '</a>'; }).join('') + '</div></div></div>';
      }).join('') + '</div>' : '<p class="empty">Personne pour l\'instant. Le premier nom ici, ce sera peut-être le tien.</p>') +
      '<a class="btn" href="#/c2c">Je rejoins une tâche</a></section>';
  }

  function viewInscription() {
    var c = data.c2c, r = ui.reg;
    var full = c.equipes >= c.limite;
    var top = '<header class="head"><div class="px blue" style="width:280px;height:230px;right:-90px;top:-90px"></div>' +
      '<div class="px pink" style="width:120px;height:100px;right:40px;top:60px"></div>' +
      '<a class="back" href="#/c2c">' + ICON.back + 'Coast to Coast</a>' +
      '<h1 style="font-size:40px;margin-top:6px">INSCRIS<br><span class="out">TON ÉQUIPE</span></h1></header>' + demoBanner() +
      '<section class="section"><div class="card" style="gap:8px"><span class="row-title"><span class="small muted">Équipes inscrites</span>' +
      '<b style="font-family:AB;font-weight:normal;font-size:22px">' + c.equipes + '/' + c.limite + '</b></span>' +
      '<span class="bar"><span style="width:' + Math.min(100, Math.round(c.equipes / Math.max(1, c.limite) * 100)) + '%"></span></span></div></section>';
    if (r.step === 'done' && r.result) {
      var link = location.href.split('#')[0] + '#/equipe/' + r.result.token;
      var wa = 'https://wa.me/?text=' + encodeURIComponent('Notre équipe ' + r.result.equipe + ' est inscrite au Coast to Coast !\n\n' +
        (data.liens.briefing && data.liens.waiver ? '1. Lis le briefing : ' + data.liens.briefing + '\n2. Lis la décharge : ' + data.liens.waiver + '\n3. Remplis ta fiche et signe ici, au plus tard le ' : 'Lis le briefing et la décharge, remplis ta fiche et signe ici, au plus tard le ') + limiteTxt() + ' : ' + link);
      return top + '<section class="section"><div class="success pop"><h2>C\'EST PARTI !</h2>' +
        '<p>' + esc(r.result.equipe) + ' est inscrite. Vous êtes la ' + r.result.rang + (r.result.rang === 1 ? 're' : 'e') + ' équipe sur ' + r.result.limite + '.</p>' +
        '<p class="small">Pour l\'instant, ton inscription est <b>en cours</b>. Envoie ce lien à tes coureurs : chacun lit le briefing et la décharge, remplit sa fiche et signe, toi compris. Quand tout le monde a signé, elle passe en <b>terminée</b>. Date limite : le ' + limiteTxt() + '.</p>' +
        '<p class="small">Garde ce lien : c\'est aussi là que tu suis qui a signé.</p>' +
        '<span class="codebox">' + esc(link) + '</span>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn white sm" data-act="copy" data-v="' + esc(link) + '">Copier le lien</button>' +
        '<a class="btn white sm" href="' + esc(wa) + '" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>' +
        '<a class="btn white sm" href="#/equipe/' + esc(r.result.token) + '">Remplir ma fiche</a></div>' +
        (r.result.whatsappCapitaines ? '<a class="btn white sm" href="' + esc(r.result.whatsappCapitaines) + '" target="_blank" rel="noopener">Rejoindre le groupe des capitaines</a>' : '') + '</div></section>';
    }
    if (!c.inscriptionsOuvertes || full) {
      return top + '<section class="section"><div class="card"><p>' + (full ? 'Le C2C est complet : les ' + c.limite + ' places sont prises.' : 'Les inscriptions sont fermées pour le moment.') + '</p>' +
        '<a class="btn sm" href="#/c2c">Retour au C2C</a></div></section>';
    }
    if (r.step === 'code') {
      return top + '<section class="section"><form class="card" data-form="code" style="gap:12px" novalidate>' +
        '<p>Le nombre d\'équipes est limité. Quand l\'orga a validé ton équipe, elle te donne un code pour l\'inscrire ici.</p>' +
        '<label class="f" style="font-family:AB;font-size:15px;color:var(--white)">Ton code<input class="in' + (r.error ? ' err' : '') + '" name="code" autocapitalize="characters" autocomplete="off" spellcheck="false" style="font-family:AB;font-size:18px;letter-spacing:2px" value="' + esc(r.code) + '" placeholder="Code de l\'orga"></label>' +
        (r.error ? '<span class="err-msg">' + esc(r.error) + '</span>' : '') +
        '<button class="btn" type="submit">Valider le code</button>' +
        '<span class="small muted">Pas encore de code ? Écris à l\'orga en DM pour présenter ton équipe.</span></form></section>';
    }
    var seg = [5, 6, 7, 8].map(function (n) { return '<button type="button" class="' + (r.nb === n ? 'on' : '') + '" data-act="nb" data-v="' + n + '">' + n + '</button>'; }).join('');
    return top + '<section class="section"><form class="card" data-form="team" style="gap:10px" novalidate>' +
      '<span class="small" style="color:#6E95F0">Code validé. Tout ce que tu remplis va directement dans le fichier de suivi de l\'orga.</span>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<label class="f">Nom de l\'équipe<input class="in" name="equipe" maxlength="60" required placeholder="ex. Les Mouettes Rapides"></label>' +
      '<span class="label" style="margin-top:6px">Nombre de coureurs, toi compris</span><div class="seg">' + seg + '</div>' +
      '<span class="small muted">Au moins 2 filles et 2 garçons, et au moins 2 conducteurs.</span>' +
      '<span class="label" style="margin-top:6px">Capitaine</span>' +
      '<div class="grid2"><input class="in" name="capPrenom" aria-label="Prénom du capitaine" placeholder="Prénom" autocomplete="given-name" maxlength="40" value="' + esc(prenom) + '">' +
      '<input class="in" name="capNom" aria-label="Nom du capitaine" placeholder="Nom" autocomplete="family-name" maxlength="60"></div>' +
      '<input class="in" name="capTel" type="tel" inputmode="tel" aria-label="Téléphone du capitaine" placeholder="Téléphone" autocomplete="tel" maxlength="25">' +
      (c.equipesListe ? '' : // ancien script Google : il demande encore le proche du capitaine
      '<span class="label" style="margin-top:6px">Sécurité · proche à prévenir</span>' +
      '<div class="grid2"><input class="in" name="procheNom" aria-label="Nom du proche" placeholder="Nom du proche" maxlength="80">' +
      '<input class="in" name="procheTel" type="tel" inputmode="tel" aria-label="Téléphone du proche" placeholder="Son téléphone" maxlength="25"></div>') +
      '<label class="check"><input type="checkbox" name="consent"> Mes coordonnées servent uniquement à l\'organisation et à la sécurité. Elles ne sont jamais affichées sur le site.</label>' +
      (r.error ? '<span class="err-msg">' + esc(r.error) + '</span>' : '') +
      '<button class="btn" type="submit">Inscrire l\'équipe</button></form></section>';
  }

  function viewEquipe(token) {
    var t = ui.team;
    var top = '<header class="head"><div class="px blue" style="width:260px;height:220px;right:-90px;top:-100px"></div>' +
      '<a class="back" href="#/c2c">' + ICON.back + 'Coast to Coast</a>' +
      '<h1 style="font-size:40px;margin-top:6px">TA FICHE<br><span class="out">COUREUR</span></h1></header>' + demoBanner();
    if (t.token !== token) {
      t.token = token; t.info = null; t.error = ''; t.done = null;
      apiGet({ action: 'team', token: token }).then(function (info) { t.info = info; render(true); })
        .catch(function (e) { t.error = netMsg(e); render(true); });
    }
    if (t.error && !t.info) return top + '<section class="section"><div class="card"><p>' + esc(t.error) + '</p></div></section>';
    if (!t.info) return top + '<div class="loading"><div class="spinner"></div>Chargement de ton équipe…</div>';
    var i = t.info;
    var signed = i.signataires || [], reste = Math.max(0, i.coureursPrevus - i.coureursInscrits);
    var head = '<section class="section"><div class="card" style="gap:10px"><span class="label">Équipe</span><b style="font-family:AB;font-weight:normal;font-size:22px">' + esc(i.nom) + '</b>' +
      statut(i.terminee) +
      '<span class="bar"><span style="width:' + Math.min(100, Math.round(i.coureursInscrits / Math.max(1, i.coureursPrevus) * 100)) + '%"></span></span>' +
      '<span class="small muted">' + esc(plural(i.coureursInscrits, 'signature', 'signatures')) + ' sur ' + i.coureursPrevus + ' coureurs' + (reste ? ' · date limite : le ' + limiteTxt(i.dateLimite) : '') + '</span>' +
      (signed.length ? '<span class="label" style="margin-top:4px">Ont signé</span><div class="chips">' + signed.map(function (n) { return '<span class="chip">' + esc(n) + '</span>'; }).join('') + '</div>' : '') +
      (reste ? '<span class="small muted">Il manque encore ' + plural(reste, 'coureur', 'coureurs') + '.</span>' : '') + '</div></section>';
    if (t.done) {
      return top + '<section class="section"><div class="success pop"><h2>C\'EST SIGNÉ !</h2><p>Ta fiche est enregistrée dans l\'équipe ' + esc(i.nom) + '. ' + (i.terminee ? 'Vous êtes au complet : inscription terminée.' : 'À toi de jouer le 29 mai.') + '</p>' +
        '<a class="btn white sm" href="#/c2c">Voir le projet</a></div></section>' + head;
    }
    if (i.terminee || i.coureursInscrits >= i.max) {
      return top + head + '<section class="section"><div class="card"><p>Tout le monde a signé, rendez-vous à Cherbourg.</p><p class="small muted">Un changement de coureur ? Ton capitaine écrit à l\'orga.</p></div></section>';
    }
    if (!i.waiverUrl || !i.briefingUrl) {
      return top + head + '<section class="section"><div class="card"><p>Le briefing et la décharge ne sont pas encore en ligne. Les fiches coureurs ouvrent dès qu\'ils sont publiés : garde ce lien.</p></div></section>';
    }
    return top + head + '<section class="section"><form class="card" data-form="runner" style="gap:10px" novalidate>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="grid2"><input class="in" name="prenom" aria-label="Ton prénom" placeholder="Prénom" autocomplete="given-name" maxlength="40" value="' + esc(prenom) + '">' +
      '<input class="in" name="nom" aria-label="Ton nom" placeholder="Nom" autocomplete="family-name" maxlength="60"></div>' +
      '<input class="in" name="tel" type="tel" inputmode="tel" aria-label="Ton téléphone" placeholder="Ton téléphone" autocomplete="tel" maxlength="25">' +
      '<span class="label" style="margin-top:6px">Sécurité · proche à prévenir</span>' +
      '<div class="grid2"><input class="in" name="procheNom" aria-label="Nom du proche" placeholder="Nom du proche" maxlength="80">' +
      '<input class="in" name="procheTel" type="tel" inputmode="tel" aria-label="Téléphone du proche" placeholder="Son téléphone" maxlength="25"></div>' +
      '<span class="label" style="margin-top:6px">À lire avant de signer</span>' +
      '<a class="dl" href="' + esc(i.briefingUrl) + '" target="_blank" rel="noopener">Lire le briefing<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg></a>' +
      '<a class="dl" href="' + esc(i.waiverUrl) + '" target="_blank" rel="noopener">Lire la décharge (' + esc(i.waiverVersion) + ')<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg></a>' +
      '<label class="check"><input type="checkbox" name="waiver"> J\'ai lu le briefing et la décharge du Coast to Coast, et je les accepte.</label>' +
      '<label class="f">Signature : tape ton prénom et ton nom<input class="in" name="signature" maxlength="120" placeholder="ex. Camille Durand"></label>' +
      '<p class="small muted">Tes infos servent uniquement à l\'organisation et à la sécurité le jour J. Ton équipe voit seulement ton prénom, le reste n\'est jamais affiché sur le site.</p>' +
      (t.error ? '<span class="err-msg">' + esc(t.error) + '</span>' : '') +
      '<button class="btn" type="submit">Envoyer ma fiche</button></form></section>';
  }

  function ideasSection() {
    var list = data.idees || [];
    return '<section class="section" id="idees"><h2>BOÎTE À IDÉES</h2><p class="small muted">Propose ton idée, vote pour celles des autres. Chaque idée plante un arbre dans le quartier.</p>' +
      '<form class="card" data-form="idea" novalidate>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<label class="f" style="font-family:AB;font-size:18px;color:var(--white)">Une idée pour le club ?<textarea class="in" name="texte" maxlength="500" placeholder="Un event, un lieu de Social, une collab, un format…"></textarea></label>' +
      '<div style="display:flex;gap:8px"><input class="in" name="prenom" aria-label="Ton prénom (facultatif)" placeholder="Prénom" maxlength="40" value="' + esc(prenom) + '" style="flex:1;min-width:0">' +
      '<button class="btn sm" type="submit" style="border-radius:12px;min-height:48px">Envoyer</button></div></form>' +
      '<span class="label" style="margin-top:6px">Les idées proposées</span>' +
      (list.length ? list.map(function (i) {
        var on = voted.indexOf(i.id) >= 0;
        return '<div style="display:flex;gap:12px;align-items:center;padding:12px;border-radius:14px;border:1px solid var(--line)">' +
          '<button class="vote' + (on ? ' on' : '') + '" data-act="vote" data-v="' + esc(i.id) + '" aria-label="Voter pour cette idée"' + (on ? ' disabled' : '') + '>' + ICON.up + i.votes + '</button>' +
          '<span style="display:flex;flex-direction:column;gap:3px;min-width:0"><span style="font-size:14px;word-break:break-word">' + esc(i.texte) + '</span>' +
          '<span class="small muted">' + esc(i.prenom || 'Anonyme') + (i.date ? ' · ' + esc(i.date) : '') + '</span></span></div>';
      }).join('') : '<p class="empty">Aucune idée pour l\'instant. Lance-toi !</p>') + '</section>';
  }

  function viewInfos(sub) {
    var ag = data.agenda || { events: [], courses: [], rdv: '' };
    var L = data.liens || {};
    function ev(e, isCourse) {
      var d = dayLabel(e.date);
      return '<div class="ev"><span class="dt">' + d.top + '<small>' + d.wd + '</small></span><span style="display:flex;flex-direction:column;gap:2px;min-width:0">' +
        '<b style="font-family:AB;font-weight:normal;font-size:15px">' + esc(isCourse ? e.nom : e.titre) + '</b>' +
        '<span class="small muted">' + esc(isCourse ? (e.distance ? e.distance : '') : [e.lieu, e.statut && e.statut !== 'Confirmé' ? e.statut : ''].filter(Boolean).join(' · ')) + '</span></span></div>';
    }
    var strava = L.strava ? '<a href="' + esc(L.strava) + '" target="_blank" rel="noopener">Rejoins le club sur Strava</a>' : 'Rejoins le club sur Strava';
    var wa = L.whatsapp ? '<a href="' + esc(L.whatsapp) + '" target="_blank" rel="noopener">Rejoins le groupe WhatsApp d\'annonces</a>' : 'Rejoins le groupe WhatsApp d\'annonces';
    var html = header('INFOS', 'Tout ce qu\'il faut savoir sur le club.', { pink: true }) + demoBanner() + errorBox() +
      '<section class="section"><div class="card" style="gap:12px"><span class="label pink">Bienvenue au club</span>' +
      '<p>Club de course du nord de Paris, né en janvier 2025. Des entraînements sérieux, des events originaux, et de l\'ambiance sur chaque course.</p>' +
      '<div class="prog" style="border-bottom:0"><b style="font-family:AB;font-weight:normal">SPEED</b><span style="letter-spacing:0;font-size:14px;color:var(--soft)">Le fractionné, tous les lundis</span></div>' +
      '<div class="prog" style="border-bottom:0"><b style="font-family:AB;font-weight:normal">SOCIAL</b><span style="letter-spacing:0;font-size:14px;color:var(--soft)">Le samedi matin, dans nos lieux partenaires : Gamine, Olysse, Station Service, Octave</span></div>' +
      (ag.rdv ? '<p class="small muted">' + esc(ag.rdv) + '</p>' : '') +
      '<div class="prog" style="gap:10px;border-bottom:0"><b style="font-family:AB;font-weight:normal">POUR BIEN DÉMARRER</b>' +
      '<span class="step"><span class="num">1</span><span>' + strava + ', obligatoire pour les events</span></span>' +
      '<span class="step"><span class="num">2</span><span>' + wa + '</span></span></div></div></section>' +
      '<section class="section"><div class="socials">' +
      '<a class="soc" href="' + esc(L.strava || 'https://www.strava.com/') + '" target="_blank" rel="noopener">' + ICON.strava + '<span><b>Strava</b><span>Le club, ses events, ses runs</span></span></a>' +
      '<a class="soc" href="' + INSTA + '" target="_blank" rel="noopener">' + ICON.insta + '<span><b>Instagram</b><span>@offtrack.club</span></span></a></div></section>' +
      '<section class="section"><div class="card line" style="border:1px dashed var(--blue);gap:12px"><h2 style="font-size:18px">L\'APP SUR TON IPHONE</h2>' +
      '<span class="step"><span class="num">1</span>Ouvre ce site dans Safari</span>' +
      '<span class="step"><span class="num">2</span>Touche Partager, en bas de l\'écran</span>' +
      '<span class="step"><span class="num">3</span>Choisis « Sur l\'écran d\'accueil »</span></div></section>';
    return html;
  }

  /* ---------- Routeur ---------- */

  function parseRoute() {
    var parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    return parts;
  }
  var lastRoute = null;

  function render(keepScroll) {
    var p = parseRoute(), key = p.join('/');
    var tab = { '': 'home', club: 'club', c2c: p[1] === 'benevoles' ? 'club' : 'c2c', sujet: 'todo', todo: 'todo', inscription: 'c2c', equipe: 'c2c', idees: 'infos', infos: 'infos' }[p[0] || ''] || 'home';
    document.querySelectorAll('.tabbar a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-tab') === tab); });
    if (!data) {
      app.innerHTML = loadError
        ? '<div class="section" style="padding-top:60px"><div class="card"><p>' + esc(loadError) + '</p><button class="btn sm" data-act="reload">Réessayer</button></div></div>'
        : '<div class="loading"><div class="spinner"></div>Chargement…</div>';
      return;
    }
    var html;
    switch (p[0] || '') {
      case 'club': html = viewClub(p[1]); break;
      case 'c2c': html = p[1] === 'benevoles' ? viewClub('benevoles') : viewProjet(); break;
      case 'todo': html = viewTodo(p[1] || ''); break;
      case 'sujet': html = viewSujet(p[1]); break;
      case 'inscription': html = viewInscription(); break;
      case 'equipe': html = viewEquipe(p[1] || ''); break;
      case 'idees': html = viewInfos('idees'); break;
      case 'infos': html = viewInfos(p[1]); break;
      default: html = viewHome();
    }
    var y = window.scrollY;
    app.innerHTML = html;
    var wEl = document.getElementById('world');
    if (wEl && window.OTWorld) { try { window.OTWorld.mount(wEl, data); } catch (e) { wEl.style.display = 'none'; } }
    if (keepScroll && lastRoute === key) window.scrollTo(0, y);
    else if (lastRoute !== key) { window.scrollTo(0, 0); if (lastRoute !== null) app.focus({ preventScroll: true }); }
    lastRoute = key;
  }

  /* ---------- Interactions ---------- */

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if (act === 'reload') { loadError = ''; render(true); loadData(false); }
    else if (act === 'pole') {
      ui.pole = v; render(true);
      var pc = document.getElementById('pole-card');
      if (pc) {
        pc.classList.add('pop');
        var r = pc.getBoundingClientRect();
        if (r.top > window.innerHeight - 140) pc.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      }
    }
    else if (act === 'todoAll') { ui.todoAll = !ui.todoAll; render(true); }
    else if (act === 'filter') { ui.filter = v; render(true); }
    else if (act === 'tstatus') { ui.todoStatus = v; render(true); }
    else if (act === 'nb') { ui.reg.nb = Number(v); el.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === el); }); }
    else if (act === 'copy') {
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Lien copié.'); })
        .catch(function () { toast('Copie impossible : appuie longuement sur le lien pour le copier.', true); });
    }
    else if (act === 'join') {
      var me1 = myProfile();
      if (me1 && memberOf(me1.prenom)) run({ action: 'join', sujet: v, prenom: memberOf(me1.prenom).prenom }, 'C\'est noté, ' + me1.prenom + ' !');
      else openWizard({ c2c: v });
    }
    else if (act === 'wizard') { openWizard(); }
    else if (act === 'joinpole') { openWizard({ pole: v }); }
    else if (act === 'editmember') {
      var me2 = myProfile();
      if (me2 && norm(me2.prenom) === norm(v)) openWizard({ editName: v }); else askModifCode(v);
    }
    else if (act === 'done') {
      askName('Sujet bouclé ?', 'Ton prénom sera noté comme celui qui a bouclé le sujet.', 'Marquer comme terminé').then(function (n) {
        if (n) run({ action: 'done', sujet: v, prenom: n }, 'Bravo, sujet bouclé !');
      });
    }
    else if (act === 'help') {
      var me3 = myProfile();
      if (me3 && memberOf(me3.prenom)) run({ action: 'help', tache: v, prenom: memberOf(me3.prenom).prenom }, 'Merci ' + me3.prenom + ', l\'orga revient vers toi.');
      else openWizard({ club: v });
    }
    else if (act === 'allcrew') { ui.allCrew = !ui.allCrew; render(true); }
    else if (act === 'vote') {
      if (voted.indexOf(v) >= 0) return;
      voted.push(v); store.set('ot-votes', voted);
      // Affichage immédiat (+1, bouton grisé) sans attendre la réponse du Sheet.
      var idee = (data.idees || []).filter(function (x) { return x.id === v; })[0];
      if (idee) { idee.votes = (Number(idee.votes) || 0) + 1; render(true); }
      run({ action: 'vote', id: v }, 'Vote enregistré.').then(function (res) {
        if (!res) {
          voted = voted.filter(function (x) { return x !== v; }); store.set('ot-votes', voted);
          if (idee) idee.votes = Math.max(0, idee.votes - 1);
          render(true);
        }
      });
    }
  });

  function field(form, name) { var el = form.elements[name]; return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; }

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    var kind = form.getAttribute('data-form');
    var btn = form.querySelector('button[type="submit"]');
    function busy(on) { if (btn) { btn.disabled = on; btn.dataset.l = btn.dataset.l || btn.textContent; btn.textContent = on ? 'Envoi…' : btn.dataset.l; } }

    if (kind === 'update') {
      var texte = field(form, 'texte');
      if (texte.length < 3) { form.elements.texte.classList.add('err'); form.elements.texte.focus(); return; }
      askName('Ta mise à jour', null, 'Publier').then(function (n) {
        if (!n) return;
        busy(true);
        run({ action: 'update', sujet: form.getAttribute('data-v'), prenom: n, date: field(form, 'date'), texte: texte }, 'Mise à jour publiée.')
          .then(function (res) { if (!res) busy(false); });
      });
    }
    else if (kind === 'idea') {
      if (field(form, 'website')) return;
      var idee = field(form, 'texte');
      if (idee.length < 5) { form.elements.texte.classList.add('err'); form.elements.texte.focus(); toast('Ton idée est un peu courte : ajoute quelques mots.', true); return; }
      var p = field(form, 'prenom');
      if (p) { prenom = p; store.set('ot-prenom', p); }
      busy(true);
      run({ action: 'idea', texte: idee, prenom: p }, 'Merci, ton idée est en ligne !').then(function (res) { if (!res) busy(false); });
    }
    else if (kind === 'code') {
      var code = field(form, 'code');
      ui.reg.code = code;
      if (!code) { ui.reg.error = 'Tape le code reçu de l\'orga.'; render(true); return; }
      busy(true);
      apiPost({ action: 'checkCode', code: code }).then(function () {
        ui.reg.step = 'form'; ui.reg.error = ''; render(true);
      }).catch(function (err) { ui.reg.error = netMsg(err); render(true); });
    }
    else if (kind === 'team') {
      if (field(form, 'website')) return;
      var body = {
        action: 'registerTeam', code: ui.reg.code, equipe: field(form, 'equipe'), nb: ui.reg.nb,
        capPrenom: field(form, 'capPrenom'), capNom: field(form, 'capNom'), capTel: field(form, 'capTel'),
        procheNom: field(form, 'procheNom'), procheTel: field(form, 'procheTel'), consent: field(form, 'consent')
      };
      var miss = !body.equipe ? 'Donne un nom à ton équipe.' : !body.capPrenom || !body.capNom ? 'Indique le prénom et le nom du capitaine.'
        : !body.capTel ? 'Indique le téléphone du capitaine.' : !data.c2c.equipesListe && (!body.procheNom || !body.procheTel) ? 'Indique un proche à prévenir et son téléphone.'
        : !body.consent ? 'Coche la case sur l\'usage de tes coordonnées.' : '';
      if (miss) { ui.reg.error = miss; render(true); return; }
      busy(true);
      apiPost(body).then(function (res) {
        ui.reg.step = 'done'; ui.reg.result = res; ui.reg.error = '';
        prenom = body.capPrenom; store.set('ot-prenom', prenom);
        loadData(true);
        render(true);
      }).catch(function (err) { ui.reg.error = netMsg(err); render(true); });
    }
    else if (kind === 'runner') {
      if (field(form, 'website')) return;
      var rb = {
        action: 'registerRunner', token: ui.team.token, prenom: field(form, 'prenom'), nom: field(form, 'nom'), tel: field(form, 'tel'),
        procheNom: field(form, 'procheNom'), procheTel: field(form, 'procheTel'), waiver: field(form, 'waiver'), signature: field(form, 'signature')
      };
      var m = !rb.prenom || !rb.nom ? 'Indique ton prénom et ton nom.' : !rb.tel ? 'Indique ton téléphone.'
        : !rb.procheNom || !rb.procheTel ? 'Indique un proche à prévenir et son téléphone.'
        : !rb.waiver ? 'Lis le briefing et la décharge, puis coche la case pour pouvoir courir.' : rb.signature.length < 3 ? 'Tape ton prénom et ton nom pour signer.' : '';
      if (m) { ui.team.error = m; render(true); return; }
      busy(true);
      apiPost(rb).then(function () {
        var ti = ui.team.info; // la page se met à jour sans attendre le serveur
        ti.signataires = (ti.signataires || []).concat(rb.prenom); ti.coureursInscrits++;
        ti.terminee = ti.coureursInscrits >= ti.coureursPrevus;
        delete drafts.runner; loadData(true);
        ui.team.done = true; ui.team.error = '';
        prenom = rb.prenom; store.set('ot-prenom', prenom);
        render(true);
      }).catch(function (err) { ui.team.error = netMsg(err); render(true); });
    }
  });

  // Garde les champs déjà tapés quand la page se redessine (erreur de formulaire).
  var drafts = {};
  document.addEventListener('input', function (e) {
    var f = e.target.closest('form[data-form]');
    if (!f || !e.target.name) return;
    var k = f.getAttribute('data-form');
    drafts[k] = drafts[k] || {};
    drafts[k][e.target.name] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    e.target.classList.remove('err');
    f.querySelectorAll('.err-msg').forEach(function (m) { m.remove(); });
    if (k === 'team' || k === 'code') ui.reg.error = '';
    if (k === 'runner') ui.team.error = '';
  });
  document.addEventListener('change', function (e) {
    if (e.target.type === 'checkbox') {
      var f = e.target.closest('form[data-form]');
      if (f) { var k = f.getAttribute('data-form'); drafts[k] = drafts[k] || {}; drafts[k][e.target.name] = e.target.checked; }
    }
  });
  var baseRender = render;
  render = function (keep) {
    baseRender(keep);
    Object.keys(drafts).forEach(function (k) {
      var f = app.querySelector('form[data-form="' + k + '"]');
      if (!f) return;
      Object.keys(drafts[k]).forEach(function (n) {
        var el = f.elements[n];
        if (!el) return;
        if (el.type === 'checkbox') el.checked = !!drafts[k][n]; else el.value = drafts[k][n];
      });
    });
  };
  // Après un envoi réussi, on oublie le brouillon du formulaire concerné.
  var baseRun = run;
  run = function (body, msg) {
    return baseRun(body, msg).then(function (res) {
      if (res) { if (body.action === 'update') delete drafts.update; if (body.action === 'idea') delete drafts.idea; render(true); }
      return res;
    });
  };

  window.addEventListener('hashchange', function () {
    var p = parseRoute();
    toastEl.hidden = true;
    if (p[0] === 'equipe') ui.team = { token: null, info: null, error: '', done: null };
    if (p[0] !== 'inscription' && ui.reg.step === 'done') { ui.reg = { step: 'code', code: '', nb: 6, result: null, error: '' }; delete drafts.team; delete drafts.code; }
    render(false);
  });

  render(false);
  loadData(!!data);
  if (!DEMO) setInterval(function () { if (!document.hidden && !ui.busy) loadData(true); }, 120000);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
