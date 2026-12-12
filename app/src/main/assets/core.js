/* Logika game murni (tanpa DOM) supaya bisa dites dengan Node. */
(function (root) {
  'use strict';

  var DEFAULTS = {
    cooldownMs: 5000,
    activeWindowMs: 180000, // "pemain aktif" = menebak dalam 3 menit terakhir
    winBonus: 15,
    winMs: 5000,
    revealMs: 4000,
    maxRows: 30,
    recentLimit: 150
  };

  function parseGuess(text, len) {
    var t = String(text || '').trim();
    if (t.length !== len || !/^[A-Za-z]+$/.test(t)) return null;
    return t.toUpperCase();
  }

  /* g = hijau, y = kuning, x = abu-abu */
  function evaluate(guess, secret) {
    var len = secret.length;
    var res = new Array(len);
    var left = Object.create(null);
    var i;

    for (i = 0; i < len; i++) {
      if (guess[i] === secret[i]) {
        res[i] = 'g';
      } else {
        left[secret[i]] = (left[secret[i]] || 0) + 1;
      }
    }

    for (i = 0; i < len; i++) {
      if (res[i]) continue;
      if (left[guess[i]] > 0) {
        res[i] = 'y';
        left[guess[i]]--;
      } else {
        res[i] = 'x';
      }
    }
    return res;
  }

  /* +1 untuk tiap huruf (termasuk huruf ganda) yang baru terungkap di babak ini. */
  function newFinds(known, guess, res) {
    var now = Object.create(null);
    var points = 0;
    var i, c;

    for (i = 0; i < guess.length; i++) {
      if (res[i] !== 'x') now[guess[i]] = (now[guess[i]] || 0) + 1;
    }

    for (c in now) {
      var before = known[c] || 0;
      if (now[c] > before) {
        points += now[c] - before;
        known[c] = now[c];
      }
    }
    return points;
  }

  function durationFor(players) {
    if (players > 15) return 60;
    if (players > 5) return 120;
    return 180;
  }

  function Leaderboard(data, onSave) {
    this.data = data || {};
    this.onSave = onSave || function () {};
  }

  Leaderboard.prototype.add = function (p, points, now) {
    if (points <= 0 || !p || !p.id) return;
    var ts = now || Date.now();
    var e = Object.prototype.hasOwnProperty.call(this.data, p.id)
      ? this.data[p.id]
      : { score: 0 };
    e.id = p.id;
    e.name = p.name;
    e.avatar = p.avatar;
    e.score += points;
    e.at = ts;
    this.data[p.id] = e;
    this.onSave(this.data);
  };

  Leaderboard.prototype.top = function (n) {
    var data = this.data;
    return Object.keys(data)
      .map(function (k) { return data[k]; })
      .sort(function (a, b) { return b.score - a.score || a.at - b.at; })
      .slice(0, n);
  };

  Leaderboard.prototype.reset = function () {
    this.data = {};
    this.onSave(this.data);
  };

  function Game(words, board, opts) {
    opts = opts || {};
    this.words = Array.isArray(words) && words.length ? words : ['KATA'];
    this.board = board;
    this.random = opts.random || Math.random;
    this.recent = opts.recent || [];
    this.onSecret = opts.onSecret || function () {};
    this.cfg = Object.assign({}, DEFAULTS, opts.config);

    this.active = new Map();
    this.cooldown = new Map();
    this.round = 0;
  }

  Game.prototype.activeCount = function (now) {
    var limit = this.cfg.activeWindowMs;
    this.active.forEach(function (at, id) {
      if (now - at > limit) this.active.delete(id);
    }, this);
    return this.active.size;
  };

  Game.prototype.pickSecret = function () {
    var recentSet = new Set(this.recent);
    var pool = this.words.filter(function (w) { return !recentSet.has(w); });
    if (!pool.length) pool = this.words;

    var w = pool[Math.floor(this.random() * pool.length)];
    this.recent.push(w);

    var maxRecent = Math.max(0, Math.min(this.cfg.recentLimit, this.words.length - 1));
    while (this.recent.length > maxRecent) this.recent.shift();

    this.onSecret(this.recent);
    return w;
  };

  Game.prototype.startRound = function (now, secret) {
    this.secret = (secret || this.pickSecret()).toUpperCase();
    this.len = this.secret.length;
    this.rows = [];
    this.guessed = new Set();
    this.dead = new Set();
    this.known = Object.create(null);
    this.green = new Array(this.len).fill('');
    this.phase = 'playing';
    this.winner = null;
    this.round++;
    this.duration = durationFor(this.activeCount(now));
    this.deadline = now + this.duration * 1000;

    // Bersihkan cooldown yang sudah kedaluwarsa agar memori tidak menumpuk
    var cdLimit = this.cfg.cooldownMs;
    this.cooldown.forEach(function (at, id) {
      if (now - at >= cdLimit) this.cooldown.delete(id);
    }, this);
  };

  Game.prototype.submit = function (player, text, now) {
    if (this.phase !== 'playing' || now >= this.deadline) {
      return { ok: false, reason: 'closed' };
    }

    var guess = parseGuess(text, this.len);
    if (!guess) return { ok: false, reason: 'format' };
    if (this.guessed.has(guess)) return { ok: false, reason: 'duplicate' };

    for (var k = 0; k < guess.length; k++) {
      if (this.dead.has(guess[k])) return { ok: false, reason: 'dead' };
    }

    if (!player.isHost) {
      var last = this.cooldown.get(player.id);
      if (last !== undefined && now - last < this.cfg.cooldownMs) {
        return { ok: false, reason: 'cooldown' };
      }
      this.cooldown.set(player.id, now);
      this.active.set(player.id, now);
    }

    this.guessed.add(guess);
    var res = evaluate(guess, this.secret);
    var points = newFinds(this.known, guess, res);
    var won = guess === this.secret;

    for (var i = 0; i < this.len; i++) {
      if (res[i] === 'g') this.green[i] = guess[i];
      if (this.secret.indexOf(guess[i]) < 0) this.dead.add(guess[i]);
    }

    if (won) points += this.cfg.winBonus;
    if (player.isHost) points = 0;
    else this.board.add(player, points, now);

    var row = { player: player, guess: guess, res: res, points: points };
    this.rows.push(row);
    if (this.rows.length > this.cfg.maxRows) this.rows.shift();

    if (won) {
      this.phase = 'won';
      this.winner = player;
      this.until = now + this.cfg.winMs;
    } else {
      var d = durationFor(this.activeCount(now));
      if (d < this.duration) {
        this.duration = d;
        this.deadline = Math.min(this.deadline, now + d * 1000);
      }
    }

    return { ok: true, row: row, won: won };
  };

  /* Kembalikan 'timeout', 'newround', atau null. */
  Game.prototype.tick = function (now) {
    if (this.phase === 'playing') {
      if (now >= this.deadline) {
        this.phase = 'timeout';
        this.until = now + this.cfg.revealMs;
        return 'timeout';
      }
    } else if (now >= this.until) {
      this.startRound(now);
      return 'newround';
    }
    return null;
  };

  var api = {
    DEFAULTS: DEFAULTS,
    parseGuess: parseGuess,
    evaluate: evaluate,
    newFinds: newFinds,
    durationFor: durationFor,
    Leaderboard: Leaderboard,
    Game: Game
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(this);
