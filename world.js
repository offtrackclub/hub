/* OFFTRACK Hub — le quartier isométrique animé de l'accueil.
   Tout est calculé à partir des données publiques du site : rien n'est écrit nulle part. */
(function () {
  'use strict';

  var C = {
    navy: '#000D28', panel: '#0A1A3D', panel2: '#13244D', line2: '#2E3F6B', blue: '#0056CB', blued: '#0B3E8F', bluel: '#4D8DEB',
    pink: '#FF3C86', pinkd: '#C2235F', white: '#FFFFFF', soft: '#D5DBE8', muted: '#A9B4CC', warm: '#FFD27A'
  };
  // Les choix du bonhomme : peau, cheveux, coupe (courte/longue), maillot, accessoire (aucun/casquette/bandeau)
  var SKINS = ['#F2C6A0', '#D89C6E', '#A96B43', '#7A4B2E'];
  var HAIR = ['#2B1B12', '#6B3E1E', '#E8C170', '#111111', '#C0442B'];
  var SHIRTS = [C.pink, C.bluel, C.white, C.warm, '#7FD1FF', '#B58CFF'];
  function lookFromHash(k) { return { s: k % 4, h: (k >> 2) % 5, l: (k >> 4) % 2, t: (k >> 5) % 6, a: 0 }; }
  function parseLook(code) {
    var m = /^s([0-3])h([0-4])l([01])t([0-5])a([0-2])$/.exec(code || '');
    return m ? { s: +m[1], h: +m[2], l: +m[3], t: +m[4], a: +m[5] } : null;
  }
  function lookCode(o) { return 's' + o.s + 'h' + o.h + 'l' + o.l + 't' + o.t + 'a' + o.a; }

  /* ---------- Géométrie isométrique ---------- */
  var K = 0.62, OX = 400, OY = 84, N = 620;
  var TX = 330, TY = 400, TL = 120;            // la piste : centre et demi-longueur des lignes droites
  function P(gx, gy, z) { return [OX + (gx - gy) * 0.866 * K, OY + (gx + gy) * 0.5 * K - (z || 0) * K]; }
  function pts(list) { return list.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
  function poly(list, fill, extra) { return '<polygon points="' + pts(list) + '" fill="' + fill + '"' + (extra || '') + '/>'; }
  function shade(hex, f) {
    var h = hex.replace('#', ''), r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    function c(v) { return ('0' + Math.max(0, Math.min(255, Math.round(v * f))).toString(16)).slice(-2); }
    return '#' + c(r) + c(g) + c(b);
  }
  function trackPoint(r, t) {
    var per = 4 * TL + 2 * Math.PI * r, s = ((t % 1) + 1) % 1 * per, a;
    if (s < 2 * TL) return [TX - TL + s, TY - r];
    s -= 2 * TL;
    if (s < Math.PI * r) { a = -Math.PI / 2 + s / r; return [TX + TL + r * Math.cos(a), TY + r * Math.sin(a)]; }
    s -= Math.PI * r;
    if (s < 2 * TL) return [TX + TL - s, TY + r];
    s -= 2 * TL; a = Math.PI / 2 + s / r; return [TX - TL + r * Math.cos(a), TY + r * Math.sin(a)];
  }
  function ring(r, fill, steps) {
    var l = []; steps = steps || 96;
    for (var i = 0; i < steps; i++) { var g = trackPoint(r, i / steps); l.push(P(g[0], g[1])); }
    return poly(l, fill);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function hash(s) { var h = 7; s = norm(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003; return h; }

  /* ---------- Les pôles : quel bâtiment, où ---------- */
  function poleKind(nom) {
    var n = norm(nom);
    if (/speed|fraction/.test(n)) return 'speed';
    if (/social/.test(n)) return 'social';
    if (/crea/.test(n)) return 'crea';
    if (/partenar|marque/.test(n)) return 'marques';
    if (/photo/.test(n)) return 'photo';
    if (/video/.test(n)) return 'video';
    if (/calend|course/.test(n)) return 'calendrier';
    return null;
  }
  // zone où se baladent les membres de chaque pôle (coordonnées du sol)
  var ZONES = {
    social: [40, 168, 150, 200], crea: [195, 150, 310, 190], marques: [385, 140, 500, 190], photo: [545, 338, 612, 392],
    video: [24, 508, 110, 570], calendrier: [60, 560, 200, 612], speed: [235, 350, 425, 450], club: [20, 196, 600, 222]
  };
  function stageOf(n) { return n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : 3; }

  /* ---------- Le modèle : qui fait quoi, points et niveau ---------- */
  /** Une personne = un seul prénom : les « autres prénoms » de l'onglet Membres renvoient vers le prénom principal. */
  function canonMap(data) {
    var c = {};
    (data.membres || []).forEach(function (m) {
      if (!m.prenom) return;
      c[norm(m.prenom)] = m.prenom;
      (m.alias || []).forEach(function (a) { if (norm(a)) c[norm(a)] = m.prenom; });
    });
    return c;
  }
  function canonical(data, name) { var c = canonMap(data), k = norm(name); return c[k] || String(name || '').trim(); }
  function model(data) {
    var people = {}, order = [], canon = canonMap(data);
    function get(name, create) {
      var k = norm(name);
      if (canon[k]) { name = canon[k]; k = norm(name); }
      if (!k || k === 'orga' || k === 'anonyme') return null;
      if (!people[k]) {
        if (create === false) return null;
        people[k] = { name: String(name).trim(), key: k, poles: [], c2c: [], club: [], done: [], updates: 0, ideas: 0, helps: 0, chef: 0 }; order.push(k);
      }
      return people[k];
    }
    (data.membres || []).forEach(function (m) { var p = get(m.prenom); if (p) p.look = parseLook(m.avatar); });
    var sujets = data.sujets || [];
    sujets.forEach(function (s) {
      (s.benevoles || []).forEach(function (b) { 
        var p = get(b), mine = p && ((s.theme || 'C2C') === 'C2C' ? p.c2c : p.club);
        if (mine && mine.indexOf(s.titre) < 0) { mine.push(s.titre); if (mine === p.club) p.helps++; }
      });
      (s.updates || []).forEach(function (u) { var p = get(u.prenom, false); if (p) p.updates++; });
      if (s.done && s.doneBy) { var p = get(s.doneBy, false); if (p) p.done.push(s.titre); }
    });
    (data.poles || []).forEach(function (pl) { (pl.membres || []).forEach(function (m) { var p = get(m); if (p) p.poles.push(pl.nom); }); });
    ((data.todo && data.todo.taches) || []).forEach(function (t) {
      var r = get(t.responsable, false); if (r) r.chef++;
      (t.aide || []).forEach(function (a) { var p = get(a); if (p) p.helps++; });
    });
    (data.idees || []).forEach(function (i) { var p = get(i.prenom, false); if (p) p.ideas++; });
    // ancienneté : +1 point par trimestre au club (8 max), à partir de l'onglet « Membres »
    var now = new Date(), nowM = now.getFullYear() * 12 + now.getMonth();
    (data.membres || []).forEach(function (m) {
      var p = get(m.prenom), d = /^(\d{4})-(\d{2})$/.exec(m.depuis || '');
      if (p && d) { p.depuis = m.depuis; p.months = Math.max(0, nowM - (Number(d[1]) * 12 + Number(d[2]) - 1)); }
    });

    var list = order.map(function (k) {
      var p = people[k];
      p.seniority = p.depuis ? Math.min(8, Math.floor(p.months / 3)) : 0;
      p.points = p.poles.length * 3 + p.c2c.length * 4 + p.done.length * 8 + p.updates * 2 + p.ideas + p.helps * 3 + Math.min(p.chef, 4) * 2 + p.seniority;
      p.level = p.points >= 45 ? 6 : p.points >= 30 ? 5 : p.points >= 18 ? 4 : p.points >= 10 ? 3 : p.points >= 4 ? 2 : 1;
      if (!p.look) p.look = lookFromHash(hash(p.name));
      return p;
    });
    list.sort(function (a, b) { return b.points - a.points || a.name.localeCompare(b.name); });

    var done = sujets.filter(function (s) { return s.done; }).length;
    var c2c = sujets.filter(function (s) { return (s.theme || 'C2C') === 'C2C'; });   // l'arche ne compte que le C2C
    var engagements = list.reduce(function (n, p) { return n + p.c2c.length; }, 0);
    var updates = list.reduce(function (n, p) { return n + p.updates; }, 0);
    var membres = (data.poles || []).reduce(function (n, p) { return n + (p.membres || []).length; }, 0);
    var helps = list.reduce(function (n, p) { return n + p.helps; }, 0);
    var equipes = (data.c2c && data.c2c.equipes) || 0;
    var ideas = (data.idees || []).length;
    var seniority = list.reduce(function (n, p) { return n + p.seniority; }, 0);
    var xp = engagements * 3 + done * 8 + updates * 2 + membres * 2 + ideas + helps * 3 + equipes * 5 + seniority;
    var STEPS = [0, 15, 35, 60, 90, 130, 180, 240, 310, 400];
    var lvl = 1; while (lvl < STEPS.length && xp >= STEPS[lvl]) lvl++;
    return {
      people: list, xp: xp, level: lvl, from: STEPS[lvl - 1], to: STEPS[lvl] || null,
      done: c2c.filter(function (s) { return s.done; }).length, total: c2c.length, equipes: equipes, ideas: ideas
    };
  }

  /* ---------- Dessin des bâtiments ---------- */
  var SOLIDS = [];       // [profondeur, svg]
  var HITS = [];         // zones touchables : {x,y,w,h,text}
  function box(gx, gy, w, d, h, col, roof, wins, z0) {
    z0 = z0 || 0;
    var s = poly([P(gx, gy + d, z0), P(gx + w, gy + d, z0), P(gx + w, gy + d, h), P(gx, gy + d, h)], col);
    s += poly([P(gx + w, gy, z0), P(gx + w, gy + d, z0), P(gx + w, gy + d, h), P(gx + w, gy, h)], shade(col, 0.72));
    s += poly([P(gx, gy, h), P(gx + w, gy, h), P(gx + w, gy + d, h), P(gx, gy + d, h)], roof || shade(col, 1.25));
    if (wins) {
      var nx = wins[1], nz = wins[2];
      for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
        var lit = (i * 3 + j) % 4 !== 1, c = lit ? wins[0] : '#1A2B5A';
        var fx = gx + (i + 0.5) * w / nx, hw = w / nx * 0.28, fz = z0 + 10 + j * (h - z0 - 14) / Math.max(nz, 1);
        s += poly([P(fx - hw, gy + d, fz), P(fx + hw, gy + d, fz), P(fx + hw, gy + d, fz + 10), P(fx - hw, gy + d, fz + 10)], c);
        var fy = gy + (i + 0.5) * d / nx, hd = d / nx * 0.28;
        s += poly([P(gx + w, fy - hd, fz), P(gx + w, fy + hd, fz), P(gx + w, fy + hd, fz + 10), P(gx + w, fy - hd, fz + 10)], shade(c, 0.8));
      }
    }
    return s;
  }
  var LABELS = [];
  function tag(gx, gy, z, text, size, col, bg) { LABELS.push(tagSVG(gx, gy, z, text, size, col, bg)); return ''; }
  function tagSVG(gx, gy, z, text, size, col, bg) {
    var p = P(gx, gy, z), w = text.length * size * 0.74 + 14;
    var s = bg ? '<rect x="' + (p[0] - w / 2).toFixed(1) + '" y="' + (p[1] - size - 1).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (size + 8) + '" rx="5" fill="' + bg + '"/>' : '';
    return s + '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 1).toFixed(1) + '" fill="' + (col || C.white) + '" font-family="AB, Archivo, sans-serif" font-size="' + size + '" text-anchor="middle">' + esc(text) + '</text>';
  }
  function chantier(gx, gy, w, d, label) {
    var s = '';
    var c = [P(gx, gy), P(gx + w, gy), P(gx + w, gy + d), P(gx, gy + d)];
    s += poly(c, '#0F2257', ' stroke="' + C.warm + '" stroke-opacity=".7" stroke-width="1.5" stroke-dasharray="6 5"');
    // échafaudage
    for (var i = 0; i <= 2; i++) {
      var a = P(gx + 10 + i * (w - 20) / 2, gy + d - 6), b = P(gx + 10 + i * (w - 20) / 2, gy + d - 6, 46);
      s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + C.warm + '" stroke-width="2"/>';
    }
    var l1 = P(gx + 10, gy + d - 6, 24), l2 = P(gx + w - 10, gy + d - 6, 24), l3 = P(gx + 10, gy + d - 6, 46), l4 = P(gx + w - 10, gy + d - 6, 46);
    s += '<line x1="' + l1[0] + '" y1="' + l1[1] + '" x2="' + l2[0] + '" y2="' + l2[1] + '" stroke="' + C.warm + '" stroke-width="2"/>';
    s += '<line x1="' + l3[0] + '" y1="' + l3[1] + '" x2="' + l4[0] + '" y2="' + l4[1] + '" stroke="' + C.warm + '" stroke-width="2"/>';
    // petite grue
    var g0 = P(gx + w - 14, gy + 14), g1 = P(gx + w - 14, gy + 14, 96), g2 = P(gx + 6, gy + 14, 96);
    s += '<line x1="' + g0[0] + '" y1="' + g0[1] + '" x2="' + g1[0] + '" y2="' + g1[1] + '" stroke="' + C.pink + '" stroke-width="3"/>';
    s += '<line x1="' + g1[0] + '" y1="' + g1[1] + '" x2="' + g2[0] + '" y2="' + g2[1] + '" stroke="' + C.pink + '" stroke-width="3"/>';
    s += '<line x1="' + g2[0] + '" y1="' + g2[1] + '" x2="' + g2[0] + '" y2="' + (g2[1] + 18) + '" stroke="' + C.muted + '" stroke-width="1"/>';
    s += '<rect x="' + (g2[0] - 4) + '" y="' + (g2[1] + 18) + '" width="8" height="6" fill="' + C.warm + '"/>';
    if (label) s += tag(gx + w / 2, gy + d / 2, 70, label, 17, C.navy, C.warm);
    return s;
  }
  function building(kind, pole, n) {
    var st = stageOf(n), s = '', depth, label = pole.nom.toUpperCase(), who = (pole.membres || []).join(', ');
    var info = n ? pole.nom + ' · ' + who : pole.nom + ' · ce pôle cherche ses premiers membres';
    var hit = function (gx, gy, z) { var p = P(gx, gy, z); HITS.push({ x: p[0] - 60, y: p[1] - 40, w: 120, h: 80, text: info }); };
    if (kind === 'speed') return; // les projecteurs, dessinés à part
    if (st === 0) {
      var spot = { social: [30, 30, 120, 110], crea: [190, 30, 120, 100], marques: [392, 34, 96, 92], photo: [520, 240, 90, 90], video: [30, 440, 60, 60], calendrier: [60, 560, 120, 40] }[kind];
      SOLIDS.push([spot[0] + spot[2] + spot[1] + spot[3], chantier(spot[0], spot[1], spot[2], spot[3], label)]);
      hit(spot[0] + spot[2] / 2, spot[1] + spot[3] / 2, 40);
      return;
    }
    if (kind === 'social') {
      var h = [0, 54, 72, 92][st];
      s += box(30, 30, 120, 110, h, '#22397A', C.pink, [C.warm, 4, st]);
      var aw = poly([P(30, 140, 46), P(150, 140, 46), P(150, 162, 36), P(30, 162, 36)], C.white);
      for (var i = 0; i < 6; i++) aw += poly([P(30 + i * 20, 140, 46), P(40 + i * 20, 140, 46), P(40 + i * 20, 162, 36), P(30 + i * 20, 162, 36)], C.pink);
      s += aw;
      for (var t = 0; t < st + 1; t++) {
        var tp = P(50 + t * 34, 178 + (t % 2) * 4);
        s += '<ellipse cx="' + tp[0] + '" cy="' + tp[1] + '" rx="9" ry="4" fill="' + C.soft + '"/><ellipse cx="' + tp[0] + '" cy="' + (tp[1] - 10) + '" rx="16" ry="6" fill="' + (t % 2 ? C.white : C.pink) + '"/><rect x="' + (tp[0] - 1) + '" y="' + (tp[1] - 10) + '" width="2" height="10" fill="' + C.muted + '"/>';
      }
      s += tag(90, 85, h + 6, label, 20);
      depth = 300; hit(90, 85, h / 2);
    } else if (kind === 'crea') {
      var hc = [0, 62, 80, 100][st];
      s += box(190, 30, 120, 100, hc, '#1E3170', '#2B4486', ['#9EC5FF', 3, st]);
      for (var k = 0; k < 4; k++) {
        var gx = 190 + k * 30;
        s += poly([P(gx, 30, hc), P(gx + 30, 30, hc), P(gx + 30, 30, hc + 24)], '#7FB0FF');
        s += poly([P(gx, 30, hc), P(gx, 130, hc), P(gx + 30, 130, hc + 24), P(gx + 30, 30, hc + 24)], '#3D6FD1');
      }
      s += tag(250, 130, hc - 10, label, 18, C.white, C.pink);
      depth = 450; hit(250, 80, hc / 2);
    } else if (kind === 'marques') {
      var r = [0, 46, 56, 66][st], cx = 440, cy = 80, top = 54 + r * 0.8;
      s += box(392, 34, 96, 92, 54, '#22397A', '#22397A', [C.white, 3, 1]);
      for (var q = 0; q < 8; q++) {
        var a1 = q / 8 * 2 * Math.PI, a2 = (q + 1) / 8 * 2 * Math.PI;
        s += poly([P(cx, cy, top), P(cx + r * Math.cos(a1), cy + r * Math.sin(a1), 54), P(cx + r * Math.cos(a2), cy + r * Math.sin(a2), 54)], q % 2 ? C.blue : C.white);
      }
      [[380, 26, C.bluel], [500, 140, C.pink]].slice(0, st >= 2 ? 2 : 1).forEach(function (f) {
        var b = P(f[0], f[1]), t2 = P(f[0], f[1], 120);
        s += '<line x1="' + b[0] + '" y1="' + b[1] + '" x2="' + t2[0] + '" y2="' + t2[1] + '" stroke="' + C.muted + '" stroke-width="2"/><path d="M' + (t2[0] + 1) + ' ' + t2[1] + 'l18 6l-18 6z" fill="' + f[2] + '"/>';
      });
      s += tag(440, 126, 34, label, 15, C.navy, C.soft);
      depth = 640; hit(440, 80, 40);
    } else if (kind === 'photo') {
      var hp = [0, 70, 92, 116][st];
      s += box(520, 240, 90, 90, hp, '#26386A', '#34498A', [C.warm, 3, st + 1]);
      var e = P(565, 330, hp - 28);
      s += '<rect x="' + (e[0] - 17) + '" y="' + (e[1] - 10) + '" width="34" height="20" rx="3" fill="' + C.soft + '"/><circle cx="' + e[0] + '" cy="' + e[1] + '" r="6.5" fill="' + C.navy + '"/><circle cx="' + e[0] + '" cy="' + e[1] + '" r="3" fill="' + C.bluel + '"/>';
      s += tag(565, 285, hp + 30, label, 18, C.white, C.line2);
      depth = 950; hit(565, 285, hp / 2);
    } else if (kind === 'video') {
      var hv = [0, 150, 190, 230][st];
      s += box(30, 440, 60, 60, hv, '#1A2E66', '#28418A', [C.bluel, 2, st + 3]);
      var a0 = P(60, 470, hv), a3 = P(60, 470, hv + 40);
      s += '<line x1="' + a0[0] + '" y1="' + a0[1] + '" x2="' + a3[0] + '" y2="' + a3[1] + '" stroke="' + C.muted + '" stroke-width="2.5"/><circle class="w-blink" cx="' + a3[0] + '" cy="' + a3[1] + '" r="4.5" fill="' + C.pink + '"/>';
      s += poly([P(34, 500, hv - 80), P(86, 500, hv - 80), P(86, 500, hv - 34), P(34, 500, hv - 34)], C.blued);
      var pl = P(56, 500, hv - 48); s += '<path d="M' + pl[0] + ' ' + (pl[1] - 4) + 'l12 5l-12 9z" fill="#fff"/>';
      s += tag(60, 500, hv - 16, label, 17, C.white, C.pinkd);
      depth = 560; hit(60, 470, hv / 2);
    } else if (kind === 'calendrier') {
      var wcal = [0, 100, 120, 140][st];
      s += poly([P(60, 600, 20), P(60 + wcal, 600, 20), P(60 + wcal, 600, 92), P(60, 600, 92)], C.white);
      s += poly([P(60, 600, 78), P(60 + wcal, 600, 78), P(60 + wcal, 600, 92), P(60, 600, 92)], C.pink);
      for (var j = 0; j < 3; j++) for (var ii = 0; ii < Math.floor(wcal / 19); ii++) {
        var cc = (ii + j) % 5 === 1 ? C.pink : (ii + j) % 3 === 0 ? C.blue : '#E3E8F2', gx2 = 66 + ii * 19, z = 66 - j * 15;
        s += poly([P(gx2, 600, z), P(gx2 + 13, 600, z), P(gx2 + 13, 600, z - 10), P(gx2, 600, z - 10)], cc);
      }
      [80, 40 + wcal].forEach(function (gx3) { var b = P(gx3, 600), t3 = P(gx3, 600, 20); s += '<line x1="' + b[0] + '" y1="' + b[1] + '" x2="' + t3[0] + '" y2="' + t3[1] + '" stroke="' + C.line2 + '" stroke-width="3"/>'; });
      s += tag(60 + wcal / 2, 600, 110, label, 15, C.white, C.pink);
      depth = 680; hit(60 + wcal / 2, 600, 50);
    }
    SOLIDS.push([depth, s]);
  }

  /* ---------- Le décor complet (statique) ---------- */
  function scene(data, M) {
    SOLIDS = []; HITS = []; LABELS = [];
    var s = '<defs>' +
      '<radialGradient id="w-halo"><stop offset="0" stop-color="#4D8DEB" stop-opacity=".35"/><stop offset="1" stop-color="#4D8DEB" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="w-lamp"><stop offset="0" stop-color="#EAF2FF" stop-opacity=".55"/><stop offset="1" stop-color="#EAF2FF" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="w-warm"><stop offset="0" stop-color="#FFD27A" stop-opacity=".5"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient>' +
      '</defs>';
    var seed = 3;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 46; i++) s += '<circle class="w-star" style="animation-delay:' + (rnd() * 4).toFixed(1) + 's" cx="' + (50 + rnd() * 700).toFixed(0) + '" cy="' + (40 + rnd() * 150).toFixed(0) + '" r="' + (rnd() < 0.3 ? 1.3 : 0.8) + '" fill="#fff" opacity="' + (0.3 + rnd() * 0.5).toFixed(2) + '"/>';
    s += '<ellipse cx="400" cy="300" rx="420" ry="210" fill="url(#w-halo)"/>';
    // le socle
    s += poly([P(0, N), P(N, N), P(N, N, -40), P(0, N, -40)], '#0B1D4A');
    s += poly([P(N, 0), P(N, N), P(N, N, -40), P(N, 0, -40)], '#071437');
    s += poly([P(0, 0), P(N, 0), P(N, N), P(0, N)], '#13285F');
    for (var g = 62; g < N; g += 62) {
      var a = P(g, 0), b = P(g, N), c2 = P(0, g), d = P(N, g);
      s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="#18306E"/><line x1="' + c2[0] + '" y1="' + c2[1] + '" x2="' + d[0] + '" y2="' + d[1] + '" stroke="#18306E"/>';
    }
    s += poly([P(0, 196), P(N, 196), P(N, 214), P(0, 214)], '#1C3473');
    // la piste
    s += ring(128, '#0A1A44') + ring(124, C.pinkd) + ring(120, C.pink);
    [108, 96, 84].forEach(function (r) {
      var l = []; for (var k = 0; k <= 120; k++) { var t = trackPoint(r, k / 120); l.push(P(t[0], t[1])); }
      s += '<polyline points="' + pts(l) + '" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.4"/>';
    });
    s += ring(74, C.white) + ring(71, '#1F8A6B');
    for (var st = -2; st <= 2; st++) s += poly([P(TX + st * 34 - 12, TY - 66), P(TX + st * 34 + 12, TY - 66), P(TX + st * 34 + 12, TY + 66), P(TX + st * 34 - 12, TY + 66)], '#23977A');
    var sl = P(TX + 60, TY - 120), sl2 = P(TX + 60, TY - 72);
    s += '<line x1="' + sl[0] + '" y1="' + sl[1] + '" x2="' + sl2[0] + '" y2="' + sl2[1] + '" stroke="#fff" stroke-width="3"/>';
    // la lueur du café
    var cg = P(90, 165); s += '<ellipse cx="' + cg[0] + '" cy="' + cg[1] + '" rx="80" ry="34" fill="url(#w-warm)"/>';

    // les pôles
    var byKind = {};
    (data.poles || []).forEach(function (pl) { var k = poleKind(pl.nom); if (k && !byKind[k]) byKind[k] = pl; });
    ['social', 'crea', 'marques', 'photo', 'video', 'calendrier'].forEach(function (k) { if (byKind[k]) building(k, byKind[k], (byKind[k].membres || []).length); });

    // les projecteurs SPEED : allumés selon le nombre de membres
    var sp = byKind.speed, lit = sp ? Math.min(4, (sp.membres || []).length * 2) : 0;
    [[TX - TL - 20, TY - 150], [TX + TL + 20, TY - 150], [TX - TL - 20, TY + 150], [TX + TL + 20, TY + 150]].forEach(function (q, i) {
      var b2 = P(q[0], q[1]), t4 = P(q[0], q[1], 150), on = i < lit, x = '';
      if (on) x += '<circle class="w-glow" cx="' + t4[0] + '" cy="' + (t4[1] + 70) + '" r="62" fill="url(#w-lamp)" opacity=".55"/>';
      x += '<line x1="' + b2[0] + '" y1="' + b2[1] + '" x2="' + t4[0] + '" y2="' + t4[1] + '" stroke="' + C.muted + '" stroke-width="3"/><rect x="' + (t4[0] - 11) + '" y="' + (t4[1] - 10) + '" width="22" height="11" rx="2" fill="' + C.line2 + '"/>';
      for (var j = 0; j < 3; j++) x += '<circle cx="' + (t4[0] - 6 + j * 6) + '" cy="' + (t4[1] - 4.5) + '" r="2.4" fill="' + (on ? '#F4F8FF' : '#3A4A78') + '"/>';
      SOLIDS.push([q[0] + q[1], x]);
      if (sp) HITS.push({ x: t4[0] - 30, y: t4[1] - 20, w: 60, h: 160, text: sp.nom + ' · ' + ((sp.membres || []).join(', ') || 'projecteurs éteints : ce pôle cherche des membres') });
    });

    // l'arche C2C : se construit avec les tâches bouclées
    var p = M.total ? M.done / M.total : 0, arch = '';
    var hpil = p >= 0.34 ? 96 : 52;
    [TY - 132, TY - 72].forEach(function (gy) {
      arch += poly([P(TX - 8, gy, 0), P(TX + 8, gy, 0), P(TX + 8, gy, hpil), P(TX - 8, gy, hpil)], C.soft);
      arch += poly([P(TX + 8, gy - 4, 0), P(TX + 8, gy + 4, 0), P(TX + 8, gy + 4, hpil), P(TX + 8, gy - 4, hpil)], C.muted);
    });
    if (p >= 0.34) arch += poly([P(TX - 8, TY - 136, 96), P(TX + 8, TY - 136, 96), P(TX + 8, TY - 64, 96), P(TX - 8, TY - 64, 96)], C.soft);
    else for (var e = 0; e < 3; e++) { var s1 = P(TX, TY - 132, 52 + e * 14), s2 = P(TX, TY - 72, 52 + e * 14); arch += '<line x1="' + s1[0] + '" y1="' + s1[1] + '" x2="' + s2[0] + '" y2="' + s2[1] + '" stroke="' + C.warm + '" stroke-width="2" stroke-dasharray="4 3"/>'; }
    arch += tag(TX, TY - 100, p >= 0.34 ? 128 : 92, p >= 0.67 ? 'C2C' : 'C2C · ' + Math.round(p * 100) + ' %', p >= 0.67 ? 22 : 16, C.white, C.blue);
    if (p >= 1) { var f0 = P(TX, TY - 100, 150); arch += '<line x1="' + f0[0] + '" y1="' + f0[1] + '" x2="' + f0[0] + '" y2="' + (f0[1] - 26) + '" stroke="' + C.muted + '" stroke-width="2"/><path class="w-flag" d="M' + (f0[0] + 1) + ' ' + (f0[1] - 26) + 'l18 6l-18 6z" fill="' + C.pink + '"/>'; }
    SOLIDS.push([TX + TY - 60, arch]);
    var ap = P(TX, TY - 100, 110);
    HITS.push({ x: ap[0] - 70, y: ap[1] - 40, w: 140, h: 90, text: 'Arche du C2C · ' + M.done + '/' + M.total + ' tâches bouclées' });

    // les idées = des arbres sur la pelouse
    var spots = [[270, 380], [310, 420], [350, 370], [390, 415], [300, 395], [370, 395], [250, 410], [410, 380], [330, 430], [280, 360]];
    for (var ti = 0; ti < Math.min(M.ideas, spots.length); ti++) {
      var tp = P(spots[ti][0], spots[ti][1]), sz = 1.3;
      SOLIDS.push([spots[ti][0] + spots[ti][1], '<g transform="translate(' + tp[0].toFixed(1) + ' ' + (tp[1] - 8).toFixed(1) + ') scale(' + sz + ')"><ellipse cx="0" cy="10" rx="9" ry="3" fill="#000" opacity=".3"/><rect x="-1.5" y="2" width="3" height="8" rx="1" fill="#6B4426"/><circle cx="0" cy="-2" r="8" fill="#1F8A6B"/><circle cx="-3" cy="-5" r="5" fill="#2BB08A"/></g>']);
    }
    if (M.ideas) { var ip = P(TX, TY); HITS.push({ x: ip[0] - 60, y: ip[1] - 30, w: 120, h: 60, text: M.ideas + (M.ideas > 1 ? ' idées plantées' : ' idée plantée') + ' dans la boîte à idées' }); }

    // les équipes inscrites = des fanions au bord du quartier
    for (var fi = 0; fi < Math.min(M.equipes, 12); fi++) {
      var gx4 = 604, gy4 = 120 + fi * 40, b4 = P(gx4, gy4), t5 = P(gx4, gy4, 40);
      SOLIDS.push([gx4 + gy4, '<line x1="' + b4[0] + '" y1="' + b4[1] + '" x2="' + t5[0] + '" y2="' + t5[1] + '" stroke="' + C.muted + '" stroke-width="1.5"/><path class="w-flag" style="animation-delay:' + (fi * 0.2) + 's" d="M' + (t5[0] + 1) + ' ' + t5[1] + 'l13 4l-13 4z" fill="' + [C.pink, C.white, C.bluel][fi % 3] + '"/>']);
    }
    if (M.equipes) { var ep = P(604, 120 + Math.min(M.equipes, 12) * 20); HITS.push({ x: ep[0] - 40, y: ep[1] - 60, w: 80, h: 120, text: M.equipes + (M.equipes > 1 ? ' équipes inscrites' : ' équipe inscrite') + ' au C2C' }); }

    SOLIDS.sort(function (a, b) { return a[0] - b[0]; });
    return s + SOLIDS.map(function (x) { return x[1]; }).join('');
  }

  /* ---------- Les personnages ---------- */
  var actors = [], seen = {}, svgNS = 'http://www.w3.org/2000/svg';
  function personSVG(look) {
    if (typeof look === 'number') look = lookFromHash(look);
    var skin = SKINS[look.s], shirt = SHIRTS[look.t], hair = HAIR[look.h];
    var back = look.l ? '<path d="M1.5 -9 q4.5 1 3.6 6.5 q-0.4 2.2 -2.4 2.6 q1.2 -3.4 -1.2 -6z" fill="' + hair + '"/>' : '';
    var acc = look.a === 1 ? '<path d="M-3.6 -8.4 a3.6 3.4 0 0 1 7.2 0z" fill="' + (look.t === 0 ? C.bluel : C.pink) + '"/><rect x="0.5" y="-8.9" width="5.2" height="1.4" rx=".7" fill="' + (look.t === 0 ? C.bluel : C.pink) + '"/>'
      : look.a === 2 ? '<rect x="-3.5" y="-9.6" width="7" height="1.5" rx=".7" fill="' + (look.t === 0 ? C.white : C.pink) + '"/>' : '';
    return '<ellipse cx="0" cy="13" rx="6" ry="2" fill="#000" opacity=".35"/>' + back +
      '<g class="w-legs"><path class="w-l1" d="M-1 5 L-3 12" stroke="' + skin + '" stroke-width="2.3" stroke-linecap="round"/><path class="w-l2" d="M1 5 L3 12" stroke="' + skin + '" stroke-width="2.3" stroke-linecap="round"/></g>' +
      '<path class="w-arms" d="M-2.6 -2 L-4.5 3 M2.6 -2 L4.5 3" stroke="' + skin + '" stroke-width="1.8" stroke-linecap="round"/>' +
      '<rect x="-3.2" y="2.5" width="6.4" height="3.5" rx="1" fill="' + C.navy + '"/>' +
      '<rect x="-3.5" y="-4" width="7" height="7.5" rx="2.2" fill="' + shirt + '"/>' +
      '<circle cx="0" cy="-7.5" r="3.3" fill="' + skin + '"/>' +
      (look.a === 1 ? '' : '<path d="M-3.3 -8 a3.3 3.3 0 0 1 6.6 0 q-3 -1.2 -6.6 0z" fill="' + hair + '"/>') + acc;
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pickIn(z) { return [rand(z[0], z[2]), rand(z[1], z[3])]; }

  function buildActors(M, layer, me) {
    var keep = {};
    // 26 bonshommes au plus, les plus actifs d'abord, et toujours le sien
    var list = M.people.slice(0, 26);
    M.people.slice(26).forEach(function (p) { if (me && p.key === norm(me)) list.push(p); });
    list.forEach(function (p, i) {
      var role = p.c2c.length ? 'run' : p.poles.length ? 'pole' : 'club';
      // plusieurs pôles : le bonhomme se balade devant l'un d'eux, tiré au sort à chaque visite
      var zoneKeys = role === 'pole' ? p.poles.map(function (n) { return poleKind(n) || 'club'; }) : ['club'];
      var prev = seen[p.key];
      var a = prev && prev.role === role && (role === 'run' || zoneKeys.indexOf(prev.zoneKey) >= 0) ? prev : null;
      if (!a) {
        var k = hash(p.name);
        a = { key: p.key, name: p.name, role: role, k: k, el: null };
        if (role === 'run') { a.t = (k % 100) / 100; a.lane = 90 + (k % 3) * 12; a.speed = rand(0.010, 0.016); }
        else { a.zoneKey = zoneKeys[Math.floor(Math.random() * zoneKeys.length)]; a.zone = ZONES[a.zoneKey] || ZONES.club; var s = pickIn(a.zone); a.x = s[0]; a.y = s[1]; a.wait = rand(0, 3); a.target = null; }
      }
      a.look = p.look;
      a.info = p.name + (p.c2c.length ? ' · C2C : ' + p.c2c[0] : p.club.length ? ' · ' + p.club[0] : p.poles.length ? (p.poles.length > 1 ? ' · pôles ' : ' · pôle ') + p.poles.join(', ') : '');
      a.phase = a.phase || Math.random() * 6;
      keep[p.key] = a;
    });
    seen = keep;
    actors = Object.keys(keep).map(function (k) { return keep[k]; });
    layer.innerHTML = '';
    actors.forEach(function (a) {
      var g = document.createElementNS(svgNS, 'g');
      g.setAttribute('class', 'w-actor');
      g.innerHTML = '<g class="w-body">' + personSVG(a.look || a.k) + '</g>';
      a.el = g; a.l1 = g.querySelector('.w-l1'); a.l2 = g.querySelector('.w-l2'); a.body = g.querySelector('.w-body');
      layer.appendChild(g);
    });
  }

  function step(a, dt) {
    var gx, gy, moving = true, dir = 1, speedAnim;
    if (a.role === 'run') {
      var before = trackPoint(a.lane, a.t);
      a.t = (a.t + a.speed * dt) % 1;
      var pos = trackPoint(a.lane, a.t); gx = pos[0]; gy = pos[1];
      dir = (P(gx, gy)[0] - P(before[0], before[1])[0]) >= 0 ? 1 : -1;
      speedAnim = 14;
    } else {
      if (a.wait > 0) { a.wait -= dt; moving = false; }
      else {
        if (!a.target) a.target = pickIn(a.zone);
        var dx = a.target[0] - a.x, dy = a.target[1] - a.y, d = Math.hypot(dx, dy), v = 22 * dt;
        if (d <= v) { a.x = a.target[0]; a.y = a.target[1]; a.target = null; a.wait = rand(1.2, 4.5); }
        else { var ox = P(a.x, a.y)[0]; a.x += dx / d * v; a.y += dy / d * v; a.dir = P(a.x, a.y)[0] - ox >= 0 ? 1 : -1; }
      }
      gx = a.x; gy = a.y; dir = a.dir || 1; speedAnim = 7;
    }
    var sp = P(gx, gy);
    a.sx = sp[0]; a.sy = sp[1]; a.depth = gx + gy;
    a.phase += dt * (moving ? speedAnim : 0);
    var sw = moving ? Math.sin(a.phase) * (a.role === 'run' ? 4.5 : 2.5) : 0;
    a.l1.setAttribute('d', 'M-1 5 L' + (-1.5 - sw).toFixed(2) + ' 12');
    a.l2.setAttribute('d', 'M1 5 L' + (1.5 + sw).toFixed(2) + ' 12');
    var bob = moving ? Math.abs(Math.cos(a.phase)) * (a.role === 'run' ? 1.4 : 0.6) : 0;
    a.el.setAttribute('transform', 'translate(' + a.sx.toFixed(1) + ' ' + (a.sy - 16 - bob).toFixed(1) + ') scale(' + (1.7 * dir) + ' 1.7)');
  }

  /* ---------- Bulle de nom ---------- */
  var bubble = null, bubbleTimer = null;
  function say(svg, x, y, text, ms) {
    if (!bubble) return;
    var t = bubble.querySelector('text'), r = bubble.querySelector('rect');
    t.textContent = text.length > 46 ? text.slice(0, 45) + '…' : text;
    var w = Math.max(60, t.getComputedTextLength ? t.getComputedTextLength() + 22 : text.length * 9);
    var bx = Math.min(Math.max(x, 60 + w / 2), 740 - w / 2);
    r.setAttribute('x', (bx - w / 2).toFixed(1)); r.setAttribute('width', w.toFixed(1));
    t.setAttribute('x', bx.toFixed(1));
    bubble.setAttribute('transform', 'translate(0 ' + (y - 44).toFixed(1) + ')');
    bubble.style.opacity = '1';
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { if (bubble) bubble.style.opacity = '0'; }, ms || 2600);
  }

  /* ---------- Montage, animation et pause ---------- */
  var raf = null, last = 0, visible = true, root = null, layer = null, chatterT = 3, lastKey = '';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loop(ts) {
    raf = null;
    if (!root || !document.body.contains(root)) return;
    var dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
    actors.forEach(function (a) { step(a, dt); });
    // ordre d'affichage : ceux de devant passent devant
    var sorted = actors.slice().sort(function (a, b) { return a.depth - b.depth; });
    for (var i = 0; i < sorted.length; i++) if (layer.childNodes[i] !== sorted[i].el) layer.appendChild(sorted[i].el);
    chatterT -= dt;
    if (chatterT <= 0 && actors.length) {
      var a = actors[Math.floor(Math.random() * actors.length)];
      say(root, a.sx, a.sy - 18, a.name, 2200); chatterT = 4.5;
    }
    if (visible && !document.hidden && !reduce) raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && root && !reduce && visible) { last = 0; raf = requestAnimationFrame(loop); } }
  var observer = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.target !== root) return;          // un ancien dessin retiré de la page ne compte plus
      visible = en.isIntersecting;
      if (visible) start();
    });
  }) : null;

  function mount(el, data, me) {
    if (!el) return;
    var M = model(data);
    var key = JSON.stringify([M.xp, M.done, M.equipes, M.ideas, (data.poles || []).map(function (p) { return p.nom + (p.membres || []).join(); }), M.people.map(function (p) { return p.key + p.c2c.length + p.club.length + p.poles.length; })]);
    el.innerHTML = '<svg class="w-svg" viewBox="40 28 720 470" role="img" aria-label="Le quartier OFFTRACK : la piste, les bâtiments des pôles et les bénévoles">' +
      '<g class="w-static">' + scene(data, M) + '</g><g class="w-people"></g><g class="w-labels">' + LABELS.join('') + '</g>' +
      '<g class="w-bubble" style="opacity:0"><rect y="-17" height="30" rx="15" fill="#fff"/><text y="4" fill="#000D28" font-family="AB, Archivo, sans-serif" font-size="17" text-anchor="middle"></text></g></svg>';
    root = el.querySelector('svg'); layer = root.querySelector('.w-people'); bubble = root.querySelector('.w-bubble');
    if (key !== lastKey) { seen = lastKey ? seen : {}; lastKey = key; }
    buildActors(M, layer, me ? canonical(data, me) : '');
    actors.forEach(function (a) { step(a, 0); });
    var sorted = actors.slice().sort(function (a, b) { return a.depth - b.depth; });
    sorted.forEach(function (a) { layer.appendChild(a.el); });
    root.addEventListener('click', function (ev) {
      var pt = root.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      var m = root.getScreenCTM(); if (!m) return;
      var p = pt.matrixTransform(m.inverse()), best = null, bd = 26;
      actors.forEach(function (a) { var d = Math.hypot(a.sx - p.x, a.sy - 18 - p.y); if (d < bd) { bd = d; best = a; } });
      if (best) { say(root, best.sx, best.sy - 18, best.info, 3200); chatterT = 5; return; }
      for (var i = HITS.length - 1; i >= 0; i--) { var h = HITS[i]; if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) { say(root, p.x, p.y, h.text, 3400); chatterT = 5; return; } }
    });
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    visible = true;
    if (observer) { observer.disconnect(); observer.observe(root); }
    start();
    return M;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });

  /* ---------- Un bâtiment seul, sur son socle (page Club) ---------- */
  var FOOT = { // emprise au sol + hauteur max (coordonnées du quartier)
    social: [30, 30, 120, 160, 104], crea: [190, 30, 120, 100, 128], marques: [380, 26, 120, 114, 132],
    photo: [520, 240, 90, 90, 150], video: [30, 440, 60, 60, 276], calendrier: [60, 590, 150, 20, 120]
  };
  function socle(gx, gy, w, d) {
    var m = 16, x0 = gx - m, y0 = gy - m, x1 = gx + w + m, y1 = gy + d + m;
    return poly([P(x0, y1), P(x1, y1), P(x1, y1, -14), P(x0, y1, -14)], '#0B1D4A') +
      poly([P(x1, y0), P(x1, y1), P(x1, y1, -14), P(x1, y0, -14)], '#071437') +
      poly([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], '#13285F');
  }
  function frame(gx, gy, w, d, z) {
    var xs = [], ys = [];
    [[gx - 16, gy - 16], [gx + w + 16, gy - 16], [gx - 16, gy + d + 16], [gx + w + 16, gy + d + 16]].forEach(function (c) {
      [-14, z].forEach(function (h) { var p = P(c[0], c[1], h); xs.push(p[0]); ys.push(p[1]); });
    });
    var x0 = Math.min.apply(null, xs) - 6, y0 = Math.min.apply(null, ys) - 6, x1 = Math.max.apply(null, xs) + 6, y1 = Math.max.apply(null, ys) + 6;
    return x0.toFixed(0) + ' ' + y0.toFixed(0) + ' ' + (x1 - x0).toFixed(0) + ' ' + (y1 - y0).toFixed(0);
  }
  function poleSVG(pole) {
    var kind = poleKind(pole.nom), n = (pole.membres || []).length, body = '', vb;
    SOLIDS = []; LABELS = []; HITS = [];
    if (kind && FOOT[kind]) {
      var f = FOOT[kind];
      building(kind, pole, n);
      body = socle(f[0], f[1], f[2], f[3]) + SOLIDS.map(function (x) { return x[1]; }).join('');
      vb = frame(f[0], f[1], f[2], f[3], n ? f[4] : 112);
    } else {
      // SPEED : un bout de piste et ses projecteurs ; autre pôle : une maison simple
      var gx = 0, gy = 0, w = 150, d = 110;
      body = socle(gx, gy, w, d);
      if (kind === 'speed') {
        body += poly([P(10, 24), P(140, 24), P(140, 86), P(10, 86)], C.pink);
        [40, 55, 70].forEach(function (y) { var a = P(10, y), b = P(140, y); body += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="#fff" stroke-opacity=".85" stroke-width="1.4"/>'; });
        var lit = Math.min(4, n * 2);
        [[6, 8], [144, 8], [6, 102], [144, 102]].forEach(function (q, i) {
          var b2 = P(q[0], q[1]), t = P(q[0], q[1], 130), on = i < lit;
          if (on) body += '<circle class="w-glow" cx="' + t[0] + '" cy="' + (t[1] + 50) + '" r="48" fill="url(#w-lamp)" opacity=".55"/>';
          body += '<line x1="' + b2[0] + '" y1="' + b2[1] + '" x2="' + t[0] + '" y2="' + t[1] + '" stroke="' + C.muted + '" stroke-width="3"/><rect x="' + (t[0] - 11) + '" y="' + (t[1] - 10) + '" width="22" height="11" rx="2" fill="' + C.line2 + '"/>';
          for (var j = 0; j < 3; j++) body += '<circle cx="' + (t[0] - 6 + j * 6) + '" cy="' + (t[1] - 4.5) + '" r="2.4" fill="' + (on ? '#F4F8FF' : '#3A4A78') + '"/>';
        });
        vb = frame(gx, gy, w, d, 140);
      } else {
        body += n ? box(30, 25, 90, 60, [0, 50, 70, 90][stageOf(n)], '#22397A', C.blue, [C.warm, 3, stageOf(n)]) : chantier(30, 25, 90, 60, '');
        vb = frame(gx, gy, w, d, 112);
      }
    }
    SOLIDS = []; LABELS = []; HITS = [];
    return '<svg viewBox="' + vb + '" aria-hidden="true" class="pt-svg"><defs><radialGradient id="w-lamp"><stop offset="0" stop-color="#EAF2FF" stop-opacity=".55"/><stop offset="1" stop-color="#EAF2FF" stop-opacity="0"/></radialGradient></defs>' + body + '</svg>';
  }
  function poleStage(pole) { return stageOf((pole.membres || []).length); }

  /** Le bonhomme d'une personne, qui court sur place (le même que dans le quartier). */
  function avatar(name, look) {
    var k = hash(name);
    return '<svg class="mini-svg" viewBox="-9 -13 18 28" aria-hidden="true" style="--d:-' + ((k % 10) / 10).toFixed(1) + 's">' + personSVG(look || lookFromHash(k)) + '</svg>';
  }

  window.OTWorld = { mount: mount, model: model, poleSVG: poleSVG, poleStage: poleStage, avatar: avatar, canonical: canonical,
    parseLook: parseLook, lookCode: lookCode, lookFromHash: function (n) { return lookFromHash(hash(n)); }, LOOK: { skins: SKINS, hair: HAIR, shirts: SHIRTS } };
})();
