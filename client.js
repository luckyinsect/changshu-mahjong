window.__ModuleLoader__.load({
  id: 'dsh-changshu-mahjong',
  factory(require) {
    'use strict';
    const React = require('react');
    const h = React.createElement;
    const NS = 'csmj';
    const ITEM_ID = 'changshu-mahjong';
    const AI_TURN_DELAY_MS = 2000;
    const POINTS_PER_FLOWER = 1;
    const BASE_POINTS = 1;
    function winPoints(totalFlowers) { return BASE_POINTS + totalFlowers * POINTS_PER_FLOWER; }
    // 引擎按「万、条、筒」排列；素材包中 wan*.png 实际画的是筒子，
    // tong*.png 实际画的是万子，因此这里按图片实际内容映射。
    const TILE_FILES = [
      'tong1', 'tong2', 'tong3', 'tong4', 'tong5', 'tong6', 'tong7', 'tong8', 'tong9',
      'tiao1', 'tiao2', 'tiao3', 'tiao4', 'tiao5', 'tiao6', 'tiao7', 'tiao8', 'tiao9',
      'wan1', 'wan2', 'wan3', 'wan4', 'wan5', 'wan6', 'wan7', 'wan8', 'wan9',
      'east', 'south', 'west', 'north', 'zhong', 'fa', 'bai',
      'chun', 'xia', 'qiu', 'dong', 'mei', 'lan', 'zhu', 'ju',
    ];
    const TILE_BASE = '/plugins/dsh-changshu-mahjong/assets/tiles/';
    function tileImageUrl(kind) {
      return TILE_BASE + (TILE_FILES[kind] || 'tong1') + '.png';
    }

    /* ===== ENGINE START ===== */
    const BONUS_START = 33;
    const TILE_KINDS = 42;
    const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const HONOR_NAMES = ['东', '南', '西', '北', '中', '发', '白', '春', '夏', '秋', '冬', '梅', '兰', '竹', '菊'];
    const HONOR_SPEECH_NAMES = ['东风', '南风', '西风', '北风', '红中', '发财', '白板'];
    const THRESHOLD_EXEMPT_PATTERNS = ['pengpenghu', 'qingyise', 'hunyise', 'dadiaoche'];

    function isBonus(kind) { return kind >= BONUS_START; }
    function isHonorTile(kind) { return kind >= 27 && kind <= 33; }
    function tileName(kind) {
      if (kind < 9) return CN_NUM[kind] + '万';
      if (kind < 18) return CN_NUM[kind - 9] + '条';
      if (kind < 27) return CN_NUM[kind - 18] + '筒';
      return HONOR_NAMES[kind - 27] || '';
    }
    function tileSpeechName(kind) {
      if (kind >= 27 && kind <= 33) return HONOR_SPEECH_NAMES[kind - 27];
      return tileName(kind) || '这张牌';
    }
    // 只有已经副露的字牌才计花：碰 1 花，明杠（含补杠）3 花，暗杠 4 花。
    function honorMeldFlowers(player) {
      let flowers = 0;
      for (const meld of (player && player.melds) || []) {
        if (!meld || !meld.tiles || meld.tiles.length === 0 || !isHonorTile(meld.tiles[0])) continue;
        if (meld.type === 'pong') flowers += 1;
        else if (meld.type === 'kong') flowers += meld.concealed ? 4 : 3;
      }
      return flowers;
    }
    // 普通数牌（万、条、筒）的杠：明杠、补杠、暗杠均计 1 花。
    function suitKongFlowers(player) {
      let flowers = 0;
      for (const meld of (player && player.melds) || []) {
        if (!meld || !meld.tiles || meld.tiles.length === 0 || meld.type !== 'kong') continue;
        const tile = meld.tiles[0];
        if (tile >= 0 && tile < 27) flowers += 1;
      }
      return flowers;
    }
    function meldFlowerCount(player) {
      return honorMeldFlowers(player) + suitKongFlowers(player);
    }
    function isThresholdExempt(patterns) {
      return (patterns || []).some(pat => THRESHOLD_EXEMPT_PATTERNS.includes(pat.key));
    }

    // 每位玩家固定一套音色风格；若系统提供至少四种中文语音，则四人各用不同 voice。
    // 系统语音较少时仍用不同音高/语速区分四个人。
    const SPEECH_ACTION_WORDS = {
      chi: '吃', pong: '碰', kong: '杠', kongAdded: '杠', kongConcealed: '杠',
    };
    const SPEECH_STYLES = [
      { pitch: 1.28, rate: 1.02 },
      { pitch: 0.72, rate: 0.95 },
      { pitch: 1.06, rate: 1.12 },
      { pitch: 0.86, rate: 0.9 },
    ];
    let cachedSpeechVoices = [];
    function refreshSpeechVoices() {
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.speechSynthesis.getVoices !== 'function') return [];
      try {
        const voices = window.speechSynthesis.getVoices();
        if (voices && voices.length) cachedSpeechVoices = Array.from(voices);
      } catch (err) { /* Speech is optional; never let it interrupt the game. */ }
      return cachedSpeechVoices;
    }
    function speechVoiceForSeat(seat) {
      const voices = refreshSpeechVoices();
      if (voices.length === 0) return null;
      const chineseVoices = voices.filter(voice => /^zh(?:-|_|$)/i.test(String((voice && voice.lang) || '')));
      const pool = chineseVoices.length > 0 ? chineseVoices : voices;
      return pool[seat % pool.length] || null;
    }
    function speakGameEvent(action, seat, tile) {
      const text = action === 'discard' ? tileSpeechName(tile) : SPEECH_ACTION_WORDS[action];
      if (!text || seat < 0 || seat > 3) return;
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.speechSynthesis.speak !== 'function'
          || typeof window.SpeechSynthesisUtterance !== 'function') return;
      try {
        const utterance = new window.SpeechSynthesisUtterance(text);
        const style = SPEECH_STYLES[seat % SPEECH_STYLES.length];
        utterance.lang = 'zh-CN';
        utterance.pitch = style.pitch;
        utterance.rate = style.rate;
        utterance.volume = 1;
        const voice = speechVoiceForSeat(seat);
        if (voice) {
          utterance.voice = voice;
          if (voice.lang) utterance.lang = voice.lang;
        }
        window.speechSynthesis.speak(utterance);
      } catch (err) { /* Speech is optional; keep the game playable if TTS is unavailable. */ }
    }
    function stopGameSpeech() {
      try {
        if (typeof window !== 'undefined' && window.speechSynthesis && typeof window.speechSynthesis.cancel === 'function') {
          window.speechSynthesis.cancel();
        }
      } catch (err) { /* No speech to stop. */ }
    }
    function makeDeck() {
      const deck = [];
      for (let k = 0; k < 34; k++) for (let i = 0; i < 4; i++) deck.push(k);
      for (let k = 34; k < TILE_KINDS; k++) deck.push(k);
      return deck;
    }
    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    }
    function sortHand(p) { p.hand.sort((a, b) => a - b); }
    function countTile(hand, tile) { let n = 0; for (const tk of hand) if (tk === tile) n++; return n; }
    function removeOne(hand, tile) {
      const i = hand.indexOf(tile);
      if (i >= 0) { hand.splice(i, 1); return true; }
      return false;
    }
    function removeMany(hand, tile, n) { for (let i = 0; i < n; i++) removeOne(hand, tile); }

    // 吃牌后的同巡食替限制：用于吃牌的两张手牌还能与哪些牌组成顺子，
    // 这些牌（包含被吃的那张）在本手都不能打出。
    function chiForbiddenTiles(pair) {
      if (!pair || pair.length !== 2) return [];
      const a = pair[0], b = pair[1];
      if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || a < 0 || b < 0 || a >= 27 || b >= 27) return [];
      if (Math.floor(a / 9) !== Math.floor(b / 9)) return [];
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (hi - lo > 2) return [];
      const suitStart = Math.floor(lo / 9) * 9;
      const forbidden = [];
      for (let t = suitStart; t < suitStart + 9; t++) {
        const three = [lo, hi, t].sort((x, y) => x - y);
        if (three[0] + 1 === three[1] && three[1] + 1 === three[2]) forbidden.push(t);
      }
      return forbidden;
    }
    function isDiscardForbidden(s, pid, tile) {
      return !!(s && s.chiBan && s.chiBan.seat === pid && s.chiBan.tiles.includes(tile));
    }

    function canSets(counts, setsNeeded) {
      if (setsNeeded === 0) {
        for (let i = 0; i < 34; i++) if (counts[i] !== 0) return false;
        return true;
      }
      let i = 0;
      while (i < 34 && counts[i] === 0) i++;
      if (i === 34) return false;
      if (counts[i] >= 3) {
        counts[i] -= 3;
        if (canSets(counts, setsNeeded - 1)) { counts[i] += 3; return true; }
        counts[i] += 3;
      }
      if (i < 27 && (i % 9) <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) {
        counts[i]--; counts[i + 1]--; counts[i + 2]--;
        if (canSets(counts, setsNeeded - 1)) { counts[i]++; counts[i + 1]++; counts[i + 2]++; return true; }
        counts[i]++; counts[i + 1]++; counts[i + 2]++;
      }
      return false;
    }
    function canPairSets(counts, setsNeeded) {
      for (let i = 0; i < 34; i++) {
        if (counts[i] >= 2) {
          counts[i] -= 2;
          if (canSets(counts, setsNeeded)) { counts[i] += 2; return true; }
          counts[i] += 2;
        }
      }
      return false;
    }
    function canAllTriplets(counts, setsNeeded) {
      for (let i = 0; i < 34; i++) {
        if (counts[i] >= 2) {
          let sets = 0;
          let ok = true;
          for (let j = 0; j < 34; j++) {
            const c = j === i ? counts[j] - 2 : counts[j];
            if (c < 0 || c % 3 !== 0) { ok = false; break; }
            sets += c / 3;
          }
          if (ok && sets === setsNeeded) return true;
        }
      }
      return false;
    }
    function isWinningShape(handTiles, melds, extraTile) {
      const counts = new Array(34).fill(0);
      for (const tk of handTiles) if (tk < 34) counts[tk]++;
      if (extraTile !== null && extraTile !== undefined) {
        if (extraTile < 0 || extraTile >= 34) return false;
        counts[extraTile]++;
      }
      const setsNeeded = 4 - melds.length;
      if (setsNeeded < 0) return false;
      let total = 0;
      for (let i = 0; i < 34; i++) total += counts[i];
      if (total !== setsNeeded * 3 + 2) return false;
      return canPairSets(counts, setsNeeded);
    }
    function evaluateWin(s, pid, extraTile, mode) {
      const p = s.players[pid];
      if (!isWinningShape(p.hand, p.melds, extraTile)) return null;
      const isSelf = mode === 'self';
      const handTiles = p.hand.slice();
      if (extraTile !== null && extraTile !== undefined) handTiles.push(extraTile);
      const counts = new Array(34).fill(0);
      for (const tk of handTiles) if (tk < 34) counts[tk]++;
      const patterns = [];
      // 门清：没有吃、碰、明杠（含补杠）；暗杠不会破门清。
      if (p.melds.every(m => m.type === 'kong' && m.concealed === true)) {
        patterns.push({ key: 'menqing', bonus: 5 });
      }
      const suitCounts = [0, 0, 0];
      let honorCount = 0;
      for (const tk of handTiles) {
        if (tk >= 34) continue;
        if (tk < 27) suitCounts[Math.floor(tk / 9)]++;
        else honorCount++;
      }
      for (const m of p.melds) {
        for (const tk of m.tiles) {
          if (tk < 27) suitCounts[Math.floor(tk / 9)]++;
          else honorCount++;
        }
      }
      const suitsUsed = suitCounts.filter(n => n > 0).length;
      if (suitsUsed === 1 && honorCount === 0) patterns.push({ key: 'qingyise', bonus: 10 });
      else if (suitsUsed === 1 && honorCount > 0) patterns.push({ key: 'hunyise', bonus: 5 });
      const setsNeeded = 4 - p.melds.length;
      const allPongMelds = p.melds.every(m => m.type === 'pong' || m.type === 'kong');
      if (allPongMelds && canAllTriplets(counts, setsNeeded)) patterns.push({ key: 'pengpenghu', bonus: 5 });
      if (p.melds.length === 4) patterns.push({ key: 'dadiaoche', bonus: 5 });
      if (isSelf && s.wall.length === 0) patterns.push({ key: 'haidi', bonus: 5 });
      if (isSelf && s.drewFromKong) patterns.push({ key: 'gangkai', bonus: 5 });
      const honorFlowers = honorMeldFlowers(p);
      const suitKongFlowerCount = suitKongFlowers(p);
      const meldFlowers = honorFlowers + suitKongFlowerCount;
      const base = p.flowers.length + meldFlowers;
      let bonusSum = 0;
      for (const pat of patterns) bonusSum += pat.bonus;
      const total = base + bonusSum;
      const threshold = isSelf ? 2 : 3;
      const thresholdExempt = isThresholdExempt(patterns);
      return {
        allowed: thresholdExempt || total >= threshold,
        total,
        base,
        flowerTiles: p.flowers.length,
        honorFlowers,
        suitKongFlowers: suitKongFlowerCount,
        meldFlowers,
        thresholdExempt,
        threshold,
        patterns,
        winTile: (extraTile !== null && extraTile !== undefined) ? extraTile : s.drawn,
      };
    }

    function initRoundState() {
      const wall = shuffle(makeDeck());
      const players = [0, 1, 2, 3].map(() => ({ hand: [], melds: [], flowers: [], discards: [] }));
      const s = {
        phase: 'playing',
        wall,
        players,
        turn: 0,
        drawn: null,
        drewFromKong: false,
        lastDiscard: null,
        pending: null,
        message: null,
        result: null,
        chiBan: null,
      };
      for (let p = 0; p < 4; p++) {
        while (players[p].hand.length < 13 && wall.length > 0) {
          const tk = wall.pop();
          if (isBonus(tk)) players[p].flowers.push(tk);
          else players[p].hand.push(tk);
        }
        sortHand(players[p]);
      }
      return s;
    }

    const sessions = new Map();
    const allTimers = new Set();

    function setMsg(s, key, params) { s.message = { key, params: params || null }; }
    function emit(entry) {
      entry.version++;
      const listeners = Array.from(entry.listeners);
      for (const fn of listeners) {
        try { fn(); } catch (err) { if (typeof console !== 'undefined') console.error('[csmj]', err); }
      }
    }
    function later(entry, fn, ms) {
      const id = setTimeout(() => {
        allTimers.delete(id);
        entry.timers.delete(id);
        if (sessions.get(entry.id) !== entry) return;
        try { fn(); } catch (err) { if (typeof console !== 'undefined') console.error('[csmj]', err); }
      }, ms);
      entry.timers.add(id);
      allTimers.add(id);
      return id;
    }
    function clearTimers(entry) {
      for (const id of entry.timers) { clearTimeout(id); allTimers.delete(id); }
      entry.timers.clear();
    }

    function drawWithBonus(s, pid) {
      while (s.wall.length > 0) {
        const tk = s.wall.pop();
        if (isBonus(tk)) { s.players[pid].flowers.push(tk); continue; }
        return tk;
      }
      return null;
    }
    function createMatchState() {
      return { dealer: 0, round: 1, dealerStints: 0, handNo: 0, scores: [0, 0, 0, 0] };
    }
    function advanceDealer(match) {
      match.dealer = (match.dealer + 1) % 4;
      match.dealerStints += 1;
      if (match.dealerStints >= 4) {
        match.dealerStints = 0;
        match.round += 1;
      }
    }
    function settleScores(entry, winners) {
      const s = entry.state;
      const match = entry.match;
      const deltas = [0, 0, 0, 0];
      for (const w of winners) {
        const points = winPoints(w.total);
        if (w.winType === 'self') {
          for (let seat = 0; seat < 4; seat++) {
            if (seat === w.seat) continue;
            deltas[seat] -= points;
            deltas[w.seat] += points;
          }
        } else if (Number.isInteger(w.from) && w.from >= 0 && w.from < 4 && w.from !== w.seat) {
          deltas[w.from] -= points;
          deltas[w.seat] += points;
        }
      }
      for (const w of winners) w.scoreChange = deltas[w.seat];
      match.scores = match.scores.map((value, seat) => value + deltas[seat]);
      const dealerWon = winners.some(w => w.seat === match.dealer);
      if (!dealerWon) advanceDealer(match);
      s.result.deltas = deltas;
      s.result.scores = match.scores.slice();
      s.result.dealer = s.dealer;
      s.result.dealerWon = dealerWon;
      s.result.nextDealer = match.dealer;
      s.result.nextRound = match.round;
      s.result.roundEnded = match.round !== s.round;
    }
    function endDraw(entry, s) {
      s.phase = 'draw';
      s.turn = null;
      s.pending = null;
      s.chiBan = null;
      s.result = { type: 'draw', winners: [], meta: {} };
      settleScores(entry, []);
      setMsg(s, 'msg.drawRound');
    }
    function winRound(entry, winners, meta) {
      const s = entry.state;
      s.phase = 'won';
      s.turn = null;
      s.pending = null;
      s.chiBan = null;
      s.result = { type: 'win', winners, meta: meta || {} };
      settleScores(entry, winners);
      setMsg(s, 'msg.roundWon');
      emit(entry);
    }

    function aiWantsPong(s, pid, tile) {
      const p = s.players[pid];
      if (tile >= 27) return true;
      if (p.melds.length >= 2) return true;
      return Math.random() < 0.45;
    }
    function aiWantsChi(s, pid) {
      const p = s.players[pid];
      if (p.melds.length >= 3) return false;
      return Math.random() < 0.6;
    }
    function chooseAIChi(s, pid, options) { return options[0]; }
    // 碰/杠优先于吃：在吃牌之前先确定是否有其他电脑要碰或杠。
    // 意向在这里只决定一次，避免界面隐藏了吃的选项后 AI 又随机放弃碰牌。
    function chooseAIPriorityClaim(s, infos, tile) {
      for (const info of infos) {
        if (info.seat === 0) continue;
        if (info.canKong) return { seat: info.seat, kind: 'kong' };
        if (info.canPong && aiWantsPong(s, info.seat, tile)) return { seat: info.seat, kind: 'pong' };
      }
      return null;
    }

    function chooseAIDiscard(s, pid) {
      const p = s.players[pid];
      const counts = new Array(34).fill(0);
      for (const tk of p.hand) if (tk < 34) counts[tk]++;
      let best = null;
      let bestScore = Infinity;
      for (let tk = 0; tk < 34; tk++) {
        if (counts[tk] === 0) continue;
        if (isDiscardForbidden(s, pid, tk)) continue;
        let score = 0;
        if (counts[tk] >= 2) score += 8;
        if (counts[tk] >= 3) score += 12;
        if (tk < 27) {
          const r = tk % 9;
          const suitStart = Math.floor(tk / 9) * 9;
          for (const d of [-2, -1, 1, 2]) {
            const j = tk + d;
            if (j < suitStart || j > suitStart + 8) continue;
            if (counts[j] > 0) score += (Math.abs(d) === 1 ? 3 : 1) * counts[j];
          }
          if (r === 0 || r === 8) score -= 0.6;
          if (r >= 3 && r <= 5) score += 0.4;
        } else {
          if (counts[tk] > 1) score += 6;
          else score -= 1.2;
        }
        score += Math.random() * 0.05;
        if (score < bestScore) { bestScore = score; best = tk; }
      }
      return best;
    }

    function selfKongOptions(s, pid) {
      const p = s.players[pid];
      const opts = [];
      const counts = new Array(34).fill(0);
      for (const tk of p.hand) if (tk < 34) counts[tk]++;
      for (let tk = 0; tk < 33; tk++) {
        if (counts[tk] >= 4) opts.push({ type: 'concealed', tile: tk });
      }
      p.melds.forEach((m, i) => {
        if (m.type === 'pong' && p.hand.includes(m.tiles[0])) {
          opts.push({ type: 'added', tile: m.tiles[0], meldIndex: i });
        }
      });
      return opts;
    }

    function chiOptions(hand, tile) {
      if (tile >= 27) return [];
      const suit = Math.floor(tile / 9);
      const opts = [];
      for (let start = tile - 2; start <= tile; start++) {
        if (start < suit * 9 || start + 2 > suit * 9 + 8) continue;
        const seq = [start, start + 1, start + 2];
        const need = seq.filter(x => x !== tile);
        if (need.length !== 2 || !need.every(n => hand.includes(n))) continue;
        const remaining = hand.slice();
        removeOne(remaining, need[0]);
        removeOne(remaining, need[1]);
        const forbidden = chiForbiddenTiles(need);
        if (remaining.length === 2 || remaining.some(tk => !forbidden.includes(tk))) opts.push(need);
      }
      return opts;
    }

    function takeDiscard(s, discarder, tile) {
      const arr = s.players[discarder].discards;
      for (let i = arr.length - 1; i >= 0; i--) {
        if (arr[i] === tile) { arr.splice(i, 1); break; }
      }
      s.lastDiscard = null;
    }

    function beginTurn(entry, s, pid, mode) {
      if (s.phase !== 'playing') return;
      s.chiBan = null;
      s.turn = pid;
      s.pending = null;
      s.drawn = null;
      s.drewFromKong = false;
      if (mode === 'draw' || mode === 'kongDraw') {
        const tk = drawWithBonus(s, pid);
        if (tk === null) { endDraw(entry, s); emit(entry); return; }
        s.players[pid].hand.push(tk);
        s.drawn = tk;
        s.drewFromKong = mode === 'kongDraw';
      }
      setMsg(s, pid === 0 ? 'msg.youTurn' : 'msg.aiTurn', pid === 0 ? null : { seat: pid });
      if (pid !== 0) scheduleAI(entry);
      emit(entry);
    }
    function scheduleAI(entry) { later(entry, () => runAITurn(entry), AI_TURN_DELAY_MS); }
    function runAITurn(entry) {
      const s = entry.state;
      if (!s || s.phase !== 'playing' || s.pending) return;
      const pid = s.turn;
      if (pid === null || pid === undefined || pid === 0) return;
      if (s.drawn !== null) {
        const w = evaluateWin(s, pid, null, 'self');
        if (w && w.allowed) {
          winRound(entry, [{ seat: pid, winType: 'self', winTile: s.drawn, total: w.total, base: w.base, threshold: w.threshold, patterns: w.patterns }], { self: true });
          return;
        }
      }
      const kongs = selfKongOptions(s, pid);
      if (kongs.length > 0) { declareSelfKong(entry, pid, kongs[0]); return; }
      const tk = chooseAIDiscard(s, pid);
      if (tk === null) { endDraw(entry, s); emit(entry); return; }
      discardTile(entry, pid, tk);
    }

    function executeAddedKong(entry, pid, option) {
      const s = entry.state;
      const p = s.players[pid];
      const meld = p.melds[option.meldIndex];
      if (!meld || meld.type !== 'pong' || !removeOne(p.hand, option.tile)) return;
      sortHand(p);
      meld.type = 'kong';
      meld.tiles.push(option.tile);
      meld.added = true;
      speakGameEvent('kongAdded', pid, option.tile);
      setMsg(s, 'msg.kong', { seat: pid, tile: option.tile });
      beginTurn(entry, s, pid, 'kongDraw');
    }
    function executeConcealedKong(entry, pid, option) {
      const s = entry.state;
      const p = s.players[pid];
      if (countTile(p.hand, option.tile) < 4) return;
      removeMany(p.hand, option.tile, 4);
      sortHand(p);
      p.melds.push({ type: 'kong', tiles: [option.tile, option.tile, option.tile, option.tile], concealed: true, from: pid });
      speakGameEvent('kongConcealed', pid, option.tile);
      setMsg(s, 'msg.kong', { seat: pid, tile: option.tile });
      beginTurn(entry, s, pid, 'kongDraw');
    }
    function executeRobWin(entry, kongPlayer, tile, robberSeats) {
      const s = entry.state;
      const kp = s.players[kongPlayer];
      removeOne(kp.hand, tile);
      sortHand(kp);
      const winners = [];
      for (const seat of robberSeats) {
        const w = evaluateWin(s, seat, tile, 'discard');
        if (w && w.allowed) {
          winners.push({ seat, winType: 'rob', winTile: tile, from: kongPlayer, total: w.total, base: w.base, threshold: w.threshold, patterns: w.patterns });
        }
      }
      if (winners.length === 0) { endDraw(entry, s); emit(entry); return; }
      winRound(entry, winners, { rob: true, from: kongPlayer, multi: winners.length > 1 });
    }
    function declareSelfKong(entry, pid, option) {
      const s = entry.state;
      const p = s.players[pid];
      if (option.type === 'added') {
        const meld = p.melds[option.meldIndex];
        if (!meld || meld.type !== 'pong' || !p.hand.includes(option.tile)) return;
        const robbers = [];
        for (let k = 1; k < 4; k++) {
          const q = (pid + k) % 4;
          const w = evaluateWin(s, q, option.tile, 'discard');
          if (w && w.allowed) robbers.push(q);
        }
        if (robbers.length > 0) {
          if (pid !== 0 && robbers.includes(0)) {
            s.pending = {
              kind: 'rob',
              kongPlayer: pid,
              tile: option.tile,
              option,
              aiRobbers: robbers.filter(q => q !== 0),
            };
            setMsg(s, 'msg.robPrompt', { tile: option.tile });
            emit(entry);
            return;
          }
          executeRobWin(entry, pid, option.tile, robbers);
          return;
        }
        executeAddedKong(entry, pid, option);
      } else if (option.type === 'concealed') {
        executeConcealedKong(entry, pid, option);
      }
    }

    function claimPong(entry, pid, discarder, tile) {
      const s = entry.state;
      const p = s.players[pid];
      if (countTile(p.hand, tile) < 2) return;
      takeDiscard(s, discarder, tile);
      removeMany(p.hand, tile, 2);
      sortHand(p);
      p.melds.push({ type: 'pong', tiles: [tile, tile, tile], from: discarder });
      speakGameEvent('pong', pid, tile);
      setMsg(s, 'msg.pong', { seat: pid, tile });
      beginTurn(entry, s, pid, 'claim');
    }
    function claimKongFromDiscard(entry, pid, discarder, tile) {
      const s = entry.state;
      const p = s.players[pid];
      if (countTile(p.hand, tile) < 3) return;
      takeDiscard(s, discarder, tile);
      removeMany(p.hand, tile, 3);
      sortHand(p);
      p.melds.push({ type: 'kong', tiles: [tile, tile, tile, tile], from: discarder, concealed: false });
      speakGameEvent('kong', pid, tile);
      setMsg(s, 'msg.kong', { seat: pid, tile });
      beginTurn(entry, s, pid, 'kongDraw');
    }
    function claimChi(entry, pid, discarder, tile, pair) {
      const s = entry.state;
      const p = s.players[pid];
      if (!pair || pair.length !== 2) return;
      if (!p.hand.includes(pair[0]) || !p.hand.includes(pair[1])) return;
      if (pair[0] === pair[1]) return;
      takeDiscard(s, discarder, tile);
      removeOne(p.hand, pair[0]);
      removeOne(p.hand, pair[1]);
      sortHand(p);
      const tiles = [pair[0], pair[1], tile].sort((a, b) => a - b);
      p.melds.push({ type: 'chi', tiles, from: discarder });
      speakGameEvent('chi', pid, tile);
      setMsg(s, 'msg.chi', { seat: pid, tile });
      beginTurn(entry, s, pid, 'claim');
      const forbidden = chiForbiddenTiles(pair);
      if (p.hand.length !== 2 && forbidden.length > 0) {
        s.chiBan = { seat: pid, tiles: forbidden };
        emit(entry);
      }
    }

    function discardClaimInfo(s, discarder, tile) {
      const next = (discarder + 1) % 4;
      const infos = [];
      for (let k = 1; k < 4; k++) {
        const q = (discarder + k) % 4;
        const p = s.players[q];
        infos.push({
          seat: q,
          win: evaluateWin(s, q, tile, 'discard'),
          canKong: countTile(p.hand, tile) >= 3,
          canPong: countTile(p.hand, tile) >= 2,
          chi: q === next ? chiOptions(p.hand, tile) : [],
        });
      }
      return { next, infos };
    }

    function afterDiscard(entry, discarder, tile) {
      const s = entry.state;
      if (s.phase !== 'playing') return;
      const { next, infos } = discardClaimInfo(s, discarder, tile);
      const aiPriority = chooseAIPriorityClaim(s, infos, tile);
      if (discarder !== 0) {
        const human = infos.find(i => i.seat === 0);
        const aiWinners = infos.filter(i => i.seat !== 0 && i.win && i.win.allowed).map(i => i.seat);
        if (human) {
          const humanWin = human.win && human.win.allowed ? human.win : null;
          const opts = { win: null, kongs: [], pong: false, chis: [] };
          if (aiWinners.length > 0) {
            if (humanWin) opts.win = humanWin;
          } else {
            opts.win = humanWin;
            if (human.canKong) opts.kongs.push({ tile, type: 'exposed' });
            if (human.canPong) opts.pong = true;
            if (!aiPriority && next === 0 && human.chi.length > 0) opts.chis = human.chi;
          }
          const hasOptions = opts.win || opts.kongs.length > 0 || opts.pong || opts.chis.length > 0;
          if (hasOptions) {
            s.pending = { kind: 'claim', discarder, tile, options: opts, aiWinners, aiPriority };
            setMsg(s, 'msg.claimPrompt', { tile });
            emit(entry);
            return;
          }
        }
      }
      emit(entry);
      later(entry, () => {
        if (entry.state !== s || s.phase !== 'playing' || s.pending) return;
        resolveAIClaims(entry, discarder, tile, aiPriority);
      }, 380);
    }

    function resolveAIClaims(entry, discarder, tile, plannedPriority) {
      const s = entry.state;
      if (s.phase !== 'playing') return;
      s.pending = null;
      const { next, infos } = discardClaimInfo(s, discarder, tile);
      const winners = [];
      for (const info of infos) {
        if (info.seat === 0) continue;
        if (info.win && info.win.allowed) {
          winners.push({ seat: info.seat, winType: 'discard', winTile: tile, from: discarder, total: info.win.total, base: info.win.base, threshold: info.win.threshold, patterns: info.win.patterns });
        }
      }
      if (winners.length > 0) {
        winRound(entry, winners, { from: discarder, multi: winners.length > 1 });
        return;
      }
      const priority = plannedPriority === undefined ? chooseAIPriorityClaim(s, infos, tile) : plannedPriority;
      if (priority && priority.seat !== 0) {
        const pongInfo = infos.find(info => info.seat === priority.seat);
        if (priority.kind === 'kong' && pongInfo && pongInfo.canKong) {
          claimKongFromDiscard(entry, priority.seat, discarder, tile);
          return;
        }
        if (priority.kind === 'pong' && pongInfo && pongInfo.canPong) {
          claimPong(entry, priority.seat, discarder, tile);
          return;
        }
      }
      if (next !== 0) {
        const info = infos.find(i => i.seat === next);
        if (info && info.chi.length > 0 && aiWantsChi(s, next)) {
          claimChi(entry, next, discarder, tile, chooseAIChi(s, next, info.chi));
          return;
        }
      }
      beginTurn(entry, s, next, 'draw');
    }

    function discardTile(entry, pid, tile) {
      const s = entry.state;
      if (s.phase !== 'playing') return;
      if (isDiscardForbidden(s, pid, tile)) return;
      const p = s.players[pid];
      if (!removeOne(p.hand, tile)) return;
      sortHand(p);
      p.discards.push(tile);
      s.lastDiscard = { player: pid, tile };
      s.drawn = null;
      s.drewFromKong = false;
      s.turn = null;
      s.pending = null;
      s.chiBan = null;
      setMsg(s, pid === 0 ? 'msg.youDiscard' : 'msg.aiDiscard', pid === 0 ? { tile } : { seat: pid, tile });
      speakGameEvent('discard', pid, tile);
      afterDiscard(entry, pid, tile);
      emit(entry);
    }

    function humanDiscard(entry, tile) {
      const s = entry.state;
      if (!s || s.phase !== 'playing' || s.turn !== 0 || s.pending) return;
      if (!s.players[0].hand.includes(tile)) return;
      discardTile(entry, 0, tile);
    }
    function humanClaim(entry, choice) {
      const s = entry.state;
      if (!s || s.phase !== 'playing') return;
      const pending = s.pending;
      if (!pending) return;
      if (pending.kind === 'claim') {
        if (choice === 'pass') {
          s.pending = null;
          setMsg(s, 'msg.pass');
          resolveAIClaims(entry, pending.discarder, pending.tile, pending.aiPriority);
          emit(entry);
          return;
        }
        if (choice === 'win') {
          const hw = evaluateWin(s, 0, pending.tile, 'discard');
          if (hw && hw.allowed) {
            const winners = [{ seat: 0, winType: 'discard', winTile: pending.tile, from: pending.discarder, total: hw.total, base: hw.base, threshold: hw.threshold, patterns: hw.patterns }];
            for (const seat of pending.aiWinners || []) {
              const w = evaluateWin(s, seat, pending.tile, 'discard');
              if (w && w.allowed) winners.push({ seat, winType: 'discard', winTile: pending.tile, from: pending.discarder, total: w.total, base: w.base, threshold: w.threshold, patterns: w.patterns });
            }
            s.pending = null;
            winRound(entry, winners, { from: pending.discarder, multi: winners.length > 1 });
            return;
          }
          s.pending = null;
          resolveAIClaims(entry, pending.discarder, pending.tile, pending.aiPriority);
          emit(entry);
          return;
        }
        s.pending = null;
        const me = s.players[0];
        if (choice && choice.kind === 'kong' && countTile(me.hand, pending.tile) >= 3) { claimKongFromDiscard(entry, 0, pending.discarder, pending.tile); return; }
        if (choice && choice.kind === 'pong' && countTile(me.hand, pending.tile) >= 2) { claimPong(entry, 0, pending.discarder, pending.tile); return; }
        if (choice && choice.kind === 'chi' && !pending.aiPriority && choice.pair && choice.pair.length === 2 && choice.pair[0] !== choice.pair[1]
            && me.hand.includes(choice.pair[0]) && me.hand.includes(choice.pair[1])) { claimChi(entry, 0, pending.discarder, pending.tile, choice.pair); return; }
        resolveAIClaims(entry, pending.discarder, pending.tile, pending.aiPriority);
        emit(entry);
        return;
      }
      if (pending.kind === 'rob') {
        if (choice !== 'win') {
          s.pending = null;
          if (pending.aiRobbers && pending.aiRobbers.length > 0) {
            executeRobWin(entry, pending.kongPlayer, pending.tile, pending.aiRobbers);
          } else {
            executeAddedKong(entry, pending.kongPlayer, pending.option);
          }
          return;
        }
        s.pending = null;
        executeRobWin(entry, pending.kongPlayer, pending.tile, [0].concat(pending.aiRobbers || []));
      }
    }
    function humanSelfAction(entry, action) {
      const s = entry.state;
      if (!s || s.phase !== 'playing' || s.turn !== 0 || s.pending) return;
      if (action === 'win') {
        if (s.drawn === null) return;
        const w = evaluateWin(s, 0, null, 'self');
        if (w && w.allowed) winRound(entry, [{ seat: 0, winType: 'self', winTile: s.drawn, total: w.total, base: w.base, threshold: w.threshold, patterns: w.patterns }], { self: true });
        return;
      }
      if (action && action.kind === 'kong') {
        declareSelfKong(entry, 0, action.option);
      }
    }

    function startRound(entry) {
      clearTimers(entry);
      stopGameSpeech();
      entry.match.handNo += 1;
      entry.state = initRoundState();
      entry.state.dealer = entry.match.dealer;
      entry.state.round = entry.match.round;
      entry.state.handNo = entry.match.handNo;
      emit(entry);
      beginTurn(entry, entry.state, entry.state.dealer, 'draw');
    }
    function restartRound(entry) { startRound(entry); }
    function resetMatch(entry) {
      entry.match = createMatchState();
      startRound(entry);
    }
    function ensureSession(id) {
      let entry = sessions.get(id);
      if (!entry) {
        entry = {
          id, state: null, match: createMatchState(), listeners: new Set(), timers: new Set(), version: 0,
          subscribe(fn) { entry.listeners.add(fn); return () => { entry.listeners.delete(fn); }; },
        };
        sessions.set(id, entry);
        startRound(entry);
      }
      return entry;
    }
    /* ===== ENGINE END ===== */

    /* ---------- Locale dictionaries ---------- */
    const zh = {
      'title': '常熟麻将',
      'subtitle': '四人单机 · 常熟花麻将',
      'remaining': '剩余牌数',
      'rulesBtn': '规则',
      'restart': '重新开局',
      'restartHint': '清空累计比分，由你坐庄重新开始',
      'close': '关闭',
      'lastDiscard': '最近弃牌',
      'turnOf': '轮到 {who}',
      'flowers': '花',
      'handCount': '手牌 {n} 张',
      'melds': '副露',
      'discards': '弃牌',
      'discardsEmpty': '暂无',
      'drawn': '刚摸',
      'badge.turn': '出牌中',
      'dealerBadge': '庄',
      'scoreboardLabel': '累计比分',
      'roundInfo': '第 {round} 轮 · 第 {hand} 局',
      'dealerInfo': '本局庄家：{who}',
      'chiBanShort': '本手禁打：{tiles}',
      'chiBanHint': '吃牌后本手不能打出与所吃牌相关的牌；吃完后只剩最后两张牌时不受限制。',
      'discardBlocked': '吃牌后本手不能打出这张牌',
      'seat.you': '你',
      'seat.ai1': '电脑A（下家）',
      'seat.ai2': '电脑B（对家）',
      'seat.ai3': '电脑C（上家）',
      'action.selfWin': '自摸（{total} 花）',
      'action.win': '胡（{total} 花）',
      'action.robWin': '抢杠胡（{total} 花）',
      'action.gang': '杠 {tile}',
      'action.kongConcealed': '暗杠 {tile}',
      'action.kongAdded': '补杠 {tile}',
      'action.peng': '碰 {tile}',
      'action.chi': '吃 {tiles}',
      'action.pass': '过',
      'actionsLabel': '可选操作',
      'msg.youTurn': '轮到你出牌',
      'msg.aiTurn': '轮到 {who} 出牌',
      'msg.youDiscard': '你打出 {tile}',
      'msg.aiDiscard': '{who} 打出 {tile}',
      'msg.claimPrompt': '别家打出 {tile}，你可以吃、碰、杠或胡',
      'msg.pong': '{who} 碰了 {tile}',
      'msg.kong': '{who} 杠了 {tile}',
      'msg.chi': '{who} 吃了 {tile}',
      'msg.robPrompt': '有人补杠 {tile}，可以抢杠胡',
      'msg.pass': '已过',
      'msg.roundWon': '本局有人胡牌',
      'msg.drawRound': '牌墙摸完，流局',
      'result.winYou': '你胡牌了！',
      'result.winAi': '电脑胡牌',
      'result.multi': '一炮多响',
      'result.drawTitle': '流局',
      'result.drawBody': '牌墙已摸完，本局无人胡牌。',
      'result.winTile': '胡牌',
      'result.totalFlowers': '共 {total} 花',
      'result.threshold': '门槛 {n} 花',
      'result.thresholdExempt': '不受两花自摸三花冲限制',
      'result.flowerBreakdown': '花数 {n}（花牌 {tiles} 张 + 字牌副露 {honors} 花 + 普通牌杠 {kongs} 花）',
      'result.bySelf': '自摸',
      'result.byDiscard': '点炮',
      'result.byRob': '抢杠',
      'result.again': '再来一局',
      'result.scoreSelf': '本局 +{delta} 分（底分 {base} 分 + {total} 花；三家各付 {each} 分）',
      'result.scoreOne': '本局 +{delta} 分（底分 {base} 分 + {total} 花；{who} 支付 {each} 分）',
      'result.dealerStay': '庄家 {who} 胡牌，继续坐庄',
      'result.nextDealer': '下一局庄家：{who}',
      'result.roundEnded': '四人都已坐庄，第 {round} 轮结束；下一局进入第 {nextRound} 轮',
      'pattern.menqing': '门清',
      'pattern.qingyise': '清一色',
      'pattern.hunyise': '混一色',
      'pattern.pengpenghu': '碰碰胡',
      'pattern.dadiaoche': '大吊车',
      'pattern.haidi': '海底捞月',
      'pattern.gangkai': '杠上开花',
      'meld.chi': '吃',
      'meld.pong': '碰',
      'meld.kong': '明杠',
      'meld.kongConcealed': '暗杠',
      'rules.title': '常熟麻将规则',
      'rules.deck': '144 张牌：万、条、筒各 1–9 各 4 张；东、南、西、北、中、发各 4 张；白板 4 张；春、夏、秋、冬、梅、兰、竹、菊各 1 张。',
      'rules.bonus': '摸到花牌或白板会自动补花：收入花牌区并计 1 花，然后从牌墙补摸，直到摸到非花牌。白板按花牌处理。',
      'rules.threshold': '两花自摸三花冲：自摸至少需要 2 花，点炮或抢杠至少需要 3 花。花数 = 已收花牌/白板张数 + 字牌副露花 + 普通牌杠花 + 牌型加花。',
      'rules.honorMelds': '字牌副露计花：风牌、红中、发财等字牌碰出计 1 花，明杠（含补杠）计 3 花，暗杠计 4 花；这些花计入两花自摸三花冲的门槛。未碰出的字牌不计花。',
      'rules.suitKongs': '普通牌杠花：一筒、二万、三条等万、条、筒牌的明杠、补杠和暗杠均计 1 花，并计入两花自摸三花冲的门槛。',
      'rules.thresholdExempt': '豁免：碰碰胡、清一色、混一色、大吊车不受两花自摸三花冲的门槛限制。',
      'rules.patternsTitle': '牌型加花（可累加）',
      'rules.pat.menqing': '门清（未吃、碰、明杠；暗杠仍算门清）',
      'rules.pat.qingyise': '清一色（全部为同一门数牌）',
      'rules.pat.hunyise': '混一色（一门数牌加字牌）',
      'rules.pat.pengpenghu': '碰碰胡（四副刻子/杠加将牌）',
      'rules.pat.dadiaoche': '大吊车（吃碰杠满 4 副后单吊将牌）',
      'rules.pat.haidi': '海底捞月（摸到牌墙最后一张自摸）',
      'rules.pat.gangkai': '杠上开花（杠后补牌自摸）',
      'rules.claims': '吃：只能吃上家打出的牌；碰、明杠：可对任意家打出的牌；暗杠：手中四张；补杠：碰后再摸到第四张。补杠时其他家可以抢杠胡。',
      'rules.priority': '优先级：胡 > 碰/杠 > 吃。如果同时有人可以碰、有人可以吃，由碰的一方先操作，吃牌不生效。',
      'rules.multi': '一炮多响：同一张弃牌或抢杠牌可同时被多家胡牌。',
      'rules.scoring': '计分：每花 1 分，另加底分 1 分。本局得分 = 底分 1 分 + 总花数 × 每花分数。自摸时其余三家各付本局得分；点炮只扣放炮者、只加赢家，另外两家分数不变；抢杠由补杠者支付。流局不计分。',
      'rules.dealer': '坐庄：第一局你坐庄，庄家先摸先打。庄家胡牌则连庄；庄家未胡（含流局）则由下家坐庄。四人依次都坐过庄后为一轮，下一轮再从你坐庄开始。',
      'rules.chiBan': '吃牌后本手不能打出用吃牌的两张手牌还能组成的牌，也不能打出所吃牌；只剩最后两张手牌时例外。例如二、三万吃一万后不能打一万、四万；八、九筒吃七筒后不能打七筒。',
      'rules.play': '点击自己的手牌出牌，吃牌后本手禁打的牌会变暗且不能点击。出现可吃、碰、杠、胡时点击对应按钮，或点击“过”放弃。牌墙摸完则流局。',
      'rules.drawnOrder': '摸牌后，刚摸进的牌显示在手牌最右边；出牌后其余手牌重新排序。',
      'rules.speech': '语音：四家各有不同的语音风格。出牌只报牌名（如“北风”）；吃、碰、杠只报动作“吃”“碰”“杠”，不报玩家和牌名。',
      'rules.footer': '本页仅在本机浏览器页面中运行，不联网，不读写会话内容；对局只保存在当前页面内存中。',
    };
    const en = {
      'title': 'Changshu Mahjong',
      'subtitle': '4-player solo · Changshu flower mahjong',
      'remaining': 'Tiles left',
      'rulesBtn': 'Rules',
      'restart': 'New game',
      'restartHint': 'Clear the scores and restart with you as dealer',
      'close': 'Close',
      'lastDiscard': 'Last discard',
      'turnOf': '{who} to play',
      'flowers': 'Flowers',
      'handCount': 'Hand: {n}',
      'melds': 'Melds',
      'discards': 'Discards',
      'discardsEmpty': 'None',
      'drawn': 'Drawn',
      'badge.turn': 'Playing',
      'dealerBadge': 'D',
      'scoreboardLabel': 'Scores',
      'roundInfo': 'Round {round} · Hand {hand}',
      'dealerInfo': 'Dealer: {who}',
      'chiBanShort': 'Locked this turn: {tiles}',
      'chiBanHint': 'After a chow, tiles related to the chow cannot be discarded this turn; the restriction is waived when only two tiles remain in hand.',
      'discardBlocked': 'This tile cannot be discarded this turn after a chow',
      'seat.you': 'You',
      'seat.ai1': 'Computer A (right)',
      'seat.ai2': 'Computer B (across)',
      'seat.ai3': 'Computer C (left)',
      'action.selfWin': 'Self-draw win ({total} flowers)',
      'action.win': 'Win ({total} flowers)',
      'action.robWin': 'Rob the kong ({total} flowers)',
      'action.gang': 'Kong {tile}',
      'action.kongConcealed': 'Concealed kong {tile}',
      'action.kongAdded': 'Added kong {tile}',
      'action.peng': 'Pong {tile}',
      'action.chi': 'Chow {tiles}',
      'action.pass': 'Pass',
      'actionsLabel': 'Available actions',
      'msg.youTurn': 'Your turn — discard a tile',
      'msg.aiTurn': '{who} is playing',
      'msg.youDiscard': 'You discarded {tile}',
      'msg.aiDiscard': '{who} discarded {tile}',
      'msg.claimPrompt': '{tile} was discarded — you may chow, pong, kong, or win',
      'msg.pong': '{who} ponged {tile}',
      'msg.kong': '{who} konged {tile}',
      'msg.chi': '{who} chowed {tile}',
      'msg.robPrompt': '{tile} is being added to a kong — you may rob it to win',
      'msg.pass': 'Passed',
      'msg.roundWon': 'Round won',
      'msg.drawRound': 'The wall is empty — draw',
      'result.winYou': 'You win!',
      'result.winAi': 'Computer wins',
      'result.multi': 'Multiple winners',
      'result.drawTitle': 'Draw',
      'result.drawBody': 'The wall is empty and nobody won this round.',
      'result.winTile': 'Winning tile',
      'result.totalFlowers': '{total} flowers total',
      'result.threshold': 'threshold {n}',
      'result.thresholdExempt': 'exempt from the 2-flower self-draw / 3-flower discard threshold',
      'result.flowerBreakdown': 'Flowers {n} (flower tiles {tiles} + honor melds {honors} + suited kongs {kongs})',
      'result.bySelf': 'Self-draw',
      'result.byDiscard': 'Winning on a discard',
      'result.byRob': 'Robbing the kong',
      'result.again': 'Play again',
      'result.scoreSelf': 'This hand: +{delta} points (base {base} + {total} flowers; each of the other three pays {each})',
      'result.scoreOne': 'This hand: +{delta} points (base {base} + {total} flowers; {who} pays {each})',
      'result.dealerStay': 'Dealer {who} won and stays on',
      'result.nextDealer': 'Next dealer: {who}',
      'result.roundEnded': 'All four players have completed a dealer stint; round {round} ends. The next hand starts round {nextRound}.',
      'pattern.menqing': 'Fully concealed',
      'pattern.qingyise': 'One suit',
      'pattern.hunyise': 'One suit + honors',
      'pattern.pengpenghu': 'All triplets',
      'pattern.dadiaoche': 'Single wait',
      'pattern.haidi': 'Last-tile draw',
      'pattern.gangkai': 'Kong replacement win',
      'meld.chi': 'Chow',
      'meld.pong': 'Pong',
      'meld.kong': 'Exposed kong',
      'meld.kongConcealed': 'Concealed kong',
      'rules.title': 'Changshu Mahjong rules',
      'rules.deck': '144 tiles: 1–9 of characters, bamboo, and dots (four each); four each of east, south, west, north, red dragon, and green dragon; four white dragons; and one each of the eight season and flower tiles.',
      'rules.bonus': 'Drawing a flower tile or a white dragon automatically collects it as one flower and draws a replacement from the wall until a non-flower tile is drawn. White dragons count as flower tiles.',
      'rules.threshold': 'Two flowers to self-draw, three to win on a discard: at least 2 flowers for a self-draw, and at least 3 flowers when winning on a discard or by robbing the kong. Flowers = collected flower/white dragon tiles + honor meld flowers + suited kong flowers + pattern bonuses.',
      'rules.honorMelds': 'Honor melds: a pong of winds, red dragon, green dragon, and other honor tiles counts 1 flower; an exposed kong (including an added kong) counts 3; a concealed kong counts 4. These flowers count toward the 2-flower self-draw / 3-flower discard threshold. Honor tiles not melded as a pong or kong do not count as flowers.',
      'rules.suitKongs': 'Suited kongs: an exposed, added, or concealed kong of characters, bamboo, or dots (for example 1 dot, 2 characters, or 3 bamboo) counts 1 flower and counts toward the 2-flower self-draw / 3-flower discard threshold.',
      'rules.thresholdExempt': 'Exemption: all triplets, one suit only, one suit plus honors, and single wait after four melds are not subject to the 2-flower self-draw / 3-flower discard threshold.',
      'rules.patternsTitle': 'Pattern bonuses (stackable)',
      'rules.pat.menqing': 'Fully concealed (no chow, pong, or exposed/added kong; concealed kongs still count)',
      'rules.pat.qingyise': 'One suit only',
      'rules.pat.hunyise': 'One suit plus honors',
      'rules.pat.pengpenghu': 'All triplets/kongs plus a pair',
      'rules.pat.dadiaoche': 'Single wait after four melds',
      'rules.pat.haidi': 'Self-draw on the last wall tile',
      'rules.pat.gangkai': 'Self-draw on a kong replacement tile',
      'rules.claims': 'Chow: only from the previous player. Pong and exposed kong: from any discard. Concealed kong: four tiles in hand. Added kong: the fourth tile drawn after a pong. Other players may rob an added kong to win.',
      'rules.priority': 'Priority: win > pong/kong > chow. If one player can pong and another can chow the same discard, pong takes precedence and the chow does not proceed.',
      'rules.multi': 'Multiple winners: several players may win on the same discard or robbed kong tile.',
      'rules.scoring': 'Scoring: one point per flower plus a base point of 1. Hand points = 1 base point + total flowers × points per flower. On a self-draw, each of the other three players pays the hand points. On a win by discard, only the discarder loses points and only the winner gains them; the other two players are unaffected. On robbing a kong, only the kong player pays. A drawn hand scores nothing.',
      'rules.dealer': 'Dealer: you are the dealer for the first hand and play first. If the dealer wins, the dealer stays on; otherwise (including a drawn hand) the next player becomes dealer. A round ends after all four players have completed a dealer stint, and the next round starts with you as dealer.',
      'rules.chiBan': 'After a chow, this turn you may not discard the called tile or the other tile that would complete a sequence with the two hand tiles used. Example: after chowing 1 of characters with 2 and 3 in hand, 1 and 4 of characters are locked; after chowing 7 of dots with 8 and 9 in hand, 7 of dots is locked. The restriction is waived when only two tiles remain in hand after the chow.',
      'rules.play': 'Click a tile in your hand to discard; tiles locked by the chow restriction this turn are dimmed and cannot be clicked. When chow, pong, kong, or win is available, click its button or Pass. The round is a draw when the wall is empty.',
      'rules.drawnOrder': 'A tile drawn this turn is placed at the far right of your hand; after a discard the remaining hand is sorted again.',
      'rules.speech': 'Voice: each of the four players has a distinct voice style. A discard speaks only the tile name (for example “North wind”); chow, pong, and kong speak only “chow”, “pong”, or “kong”, without player or tile names.',
      'rules.footer': 'Runs only in this browser page, with no network access and no reading or writing of conversation content; the round lives only in page memory.',
    };
    const PATTERN_RULES = [
      ['menqing', 5], ['qingyise', 10], ['hunyise', 5], ['pengpenghu', 5],
      ['dadiaoche', 5], ['haidi', 5], ['gangkai', 5],
    ];

    /* ---------- Shared UI state / locale hooks ---------- */
    let localeFace = null;
    let translate = function (key) { return key; };

    function useLocaleRevision() {
      const [, force] = React.useState(0);
      React.useEffect(() => {
        if (!localeFace || typeof localeFace.subscribe !== 'function') return undefined;
        const unsub = localeFace.subscribe(() => force(v => v + 1));
        return typeof unsub === 'function' ? unsub : undefined;
      }, []);
    }
    function seatLabel(seat, t) {
      if (seat === 0) return t('seat.you');
      if (seat === 1) return t('seat.ai1');
      if (seat === 2) return t('seat.ai2');
      if (seat === 3) return t('seat.ai3');
      return '';
    }
    function messageText(s, t) {
      const m = s.message;
      if (!m) return '';
      const p = m.params ? Object.assign({}, m.params) : {};
      if (p.seat !== undefined) { p.who = seatLabel(p.seat, t); delete p.seat; }
      if (p.tile !== undefined) p.tile = tileName(p.tile);
      return t(m.key, p);
    }
    function meldTitle(meld, t) {
      if (meld.type === 'chi') return t('meld.chi');
      if (meld.type === 'pong') return t('meld.pong');
      if (meld.type === 'kong') return meld.concealed ? t('meld.kongConcealed') : t('meld.kong');
      return '';
    }

    function button(label, onClick, extra) {
      const ex = extra || {};
      return h('button', {
        type: 'button',
        key: ex.key,
        className: 'csmj-btn' + (ex.primary ? ' csmj-btn-primary' : ''),
        onClick,
        autoFocus: ex.autoFocus ? true : undefined,
        title: ex.title || undefined,
      }, label);
    }

    function TileView(props) {
      const kind = props.kind;
      const size = props.size || 'md';
      const faceDown = !!props.faceDown;
      const onClick = props.onClick;
      const blocked = !!props.blocked;
      const justDrawn = !!props.justDrawn;
      let cls = 'csmj-tile csmj-size-' + size;
      if (faceDown) cls += ' csmj-back';
      if (onClick) cls += ' csmj-clickable';
      if (blocked) cls += ' csmj-blocked';
      if (justDrawn) cls += ' csmj-just-drawn';
      const title = props.title || tileName(kind);
      const interactive = onClick ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': title,
        onClick,
        onKeyDown: (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick(ev); }
        },
      } : {};
      if (faceDown) {
        return h('div', { className: cls, 'aria-hidden': 'true' }, h('span', { className: 'csmj-backmark' }));
      }
      return h('div', Object.assign({
        className: cls,
        title,
        'aria-disabled': blocked ? 'true' : undefined,
      }, interactive),
        h('img', { className: 'csmj-tile-img', src: tileImageUrl(kind), alt: '', draggable: false })
      );
    }

    function TileRow(props) {
      if (!props.tiles || props.tiles.length === 0) {
        return h('div', { className: 'csmj-empty' }, props.emptyText || '');
      }
      return h('div', { className: 'csmj-tiles' }, props.tiles.map((tk, i) =>
        h(TileView, { key: i, kind: tk, size: props.size || 'xs', faceDown: !!props.faceDown })
      ));
    }

    function MeldView(props) {
      const meld = props.meld;
      const seat = props.seat;
      const t = props.t;
      const hidden = meld.type === 'kong' && meld.concealed && seat !== 0;
      return h('div', { className: 'csmj-meld', title: meldTitle(meld, t) },
        meld.tiles.map((tk, i) => h(TileView, { key: i, kind: tk, size: 'xs', faceDown: hidden }))
      );
    }

    function SeatView(props) {
      const s = props.s;
      const seat = props.seat;
      const t = props.t;
      const p = s.players[seat];
      const isTurn = s.turn === seat && s.phase === 'playing';
      const isDealer = s.dealer === seat;
      const flowerCount = p.flowers.length + meldFlowerCount(p);
      const backs = [];
      for (let i = 0; i < p.hand.length; i++) backs.push(i);
      return h('div', { className: 'csmj-seat' + (isTurn ? ' is-turn' : '') },
        h('div', { className: 'csmj-seat-head' },
          h('span', { className: 'csmj-seat-name' }, seatLabel(seat, t)),
          isDealer ? h('span', { className: 'csmj-badge csmj-badge-dealer' }, t('dealerBadge')) : null,
          isTurn ? h('span', { className: 'csmj-badge csmj-badge-turn' }, t('badge.turn')) : null,
          h('span', { className: 'csmj-badge' }, t('flowers') + ' ' + flowerCount),
          h('span', { className: 'csmj-label' }, t('handCount', { n: p.hand.length }))
        ),
        h('div', { className: 'csmj-tiles csmj-opp-hand' },
          backs.map(i => h(TileView, { key: i, kind: 0, size: 'xs', faceDown: true }))
        ),
        p.melds.length > 0 ? h('div', { className: 'csmj-melds' },
          p.melds.map((m, i) => h(MeldView, { key: i, meld: m, seat, t }))
        ) : null,
        p.flowers.length > 0 ? h('div', { className: 'csmj-flowers csmj-opp-flowers' },
          h('span', { className: 'csmj-label' }, t('flowers')),
          p.flowers.map((fk, i) => h(TileView, { key: 'flower-' + i, kind: fk, size: 'xs' }))
        ) : null,
        h('div', null,
          h('div', { className: 'csmj-label' }, t('discards')),
          h(TileRow, { tiles: p.discards, emptyText: t('discardsEmpty') })
        )
      );
    }

    function formatScore(score) {
      return score > 0 ? '+' + score : String(score);
    }

    function Scoreboard(props) {
      const t = props.t;
      const dealer = props.dealer;
      return h('section', { className: 'csmj-scoreboard', 'aria-label': t('scoreboardLabel') },
        h('div', { className: 'csmj-score-head' },
          h('span', { className: 'csmj-score-title' }, t('scoreboardLabel')),
          h('span', { className: 'csmj-badge' }, t('roundInfo', { round: props.round, hand: props.hand })),
          h('span', { className: 'csmj-badge csmj-badge-dealer' }, t('dealerInfo', { who: seatLabel(dealer, t) }))
        ),
        h('div', { className: 'csmj-score-list' },
          [0, 1, 2, 3].map(seat => h('div', {
            key: seat,
            className: 'csmj-score-item' + (seat === dealer ? ' is-dealer' : '') + (seat === 0 ? ' is-you' : ''),
            title: seat === dealer ? t('dealerInfo', { who: seatLabel(seat, t) }) : seatLabel(seat, t),
          },
            h('span', { className: 'csmj-score-name' }, seatLabel(seat, t)),
            seat === dealer ? h('span', { className: 'csmj-badge csmj-badge-dealer' }, t('dealerBadge')) : null,
            h('strong', { className: 'csmj-score-value' }, formatScore(props.scores[seat]))
          ))
        )
      );
    }

    function ActionBar(props) {
      const s = props.s;
      const t = props.t;
      const entry = props.entry;
      const items = [];
      if (s.pending && s.pending.kind === 'claim') {
        const opts = s.pending.options;
        if (opts.win) {
          items.push(button(t('action.win', { total: opts.win.total }), () => humanClaim(entry, 'win'), { primary: true, autoFocus: true, key: 'win' }));
        }
        for (const kong of opts.kongs) {
          items.push(button(t('action.gang', { tile: tileName(kong.tile) }), () => humanClaim(entry, { kind: 'kong' }), { key: 'kong-' + kong.tile }));
        }
        if (opts.pong) {
          items.push(button(t('action.peng', { tile: tileName(s.pending.tile) }), () => humanClaim(entry, { kind: 'pong' }), { key: 'pong' }));
        }
        for (const pair of opts.chis) {
          const full = [pair[0], pair[1], s.pending.tile].sort((a, b) => a - b);
          items.push(button(t('action.chi', { tiles: full.map(tileName).join(' ') }), () => humanClaim(entry, { kind: 'chi', pair }), { key: 'chi-' + pair[0] + '-' + pair[1] }));
        }
        items.push(button(t('action.pass'), () => humanClaim(entry, 'pass'), { key: 'pass' }));
      } else if (s.pending && s.pending.kind === 'rob') {
        const w = evaluateWin(s, 0, s.pending.tile, 'discard');
        if (w && w.allowed) {
          items.push(button(t('action.robWin', { total: w.total }), () => humanClaim(entry, 'win'), { primary: true, autoFocus: true, key: 'win' }));
        }
        items.push(button(t('action.pass'), () => humanClaim(entry, 'pass'), { key: 'pass' }));
      } else if (s.phase === 'playing' && s.turn === 0) {
        if (s.drawn !== null) {
          const w = evaluateWin(s, 0, null, 'self');
          if (w && w.allowed) {
            items.push(button(t('action.selfWin', { total: w.total }), () => humanSelfAction(entry, 'win'), { primary: true, autoFocus: true, key: 'win' }));
          }
        }
        for (const opt of selfKongOptions(s, 0)) {
          const label = opt.type === 'concealed'
            ? t('action.kongConcealed', { tile: tileName(opt.tile) })
            : t('action.kongAdded', { tile: tileName(opt.tile) });
          items.push(button(label, () => humanSelfAction(entry, { kind: 'kong', option: opt }), { key: 'self-kong-' + opt.type + '-' + opt.tile }));
        }
      }
      if (items.length === 0) return null;
      const prompt = s.pending ? messageText(s, t) : '';
      return h('div', { className: 'csmj-action-layer' },
        h('div', { className: 'csmj-action-pop', role: 'group', 'aria-label': t('actionsLabel') },
          prompt ? h('div', { className: 'csmj-action-title', role: 'status' }, prompt) : null,
          h('div', { className: 'csmj-action-buttons' }, items)
        )
      );
    }

    function CenterView(props) {
      const s = props.s;
      const t = props.t;
      return h('div', { className: 'csmj-center' },
        h('div', { className: 'csmj-wall' },
          h('span', { className: 'csmj-wall-label' }, t('remaining')),
          h('strong', { className: 'csmj-wall-count' }, String(s.wall.length))
        ),
        s.lastDiscard ? h('div', { className: 'csmj-last' },
          h('span', { className: 'csmj-label' }, t('lastDiscard')),
          h(TileView, { kind: s.lastDiscard.tile, size: 'md' })
        ) : null,
        s.phase === 'playing' && s.turn !== null && s.turn !== undefined
          ? h('div', { className: 'csmj-turn' }, t('turnOf', { who: seatLabel(s.turn, t) }))
          : null,
        h('div', { className: 'csmj-msg', role: 'status', 'aria-live': 'polite' }, messageText(s, t))
      );
    }

    function RulesModal(props) {
      const t = props.t;
      const onClose = props.onClose;
      return h('div', { className: 'csmj-overlay' },
        h('div', { className: 'csmj-modal csmj-rules', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'csmj-rules-title' },
          h('div', { className: 'csmj-modal-head' },
            h('h2', { id: 'csmj-rules-title' }, t('rules.title')),
            button(t('close'), onClose, { autoFocus: true })
          ),
          h('div', { className: 'csmj-rules-body' },
            h('p', null, t('rules.deck')),
            h('p', null, t('rules.bonus')),
            h('p', null, t('rules.threshold')),
            h('p', null, t('rules.honorMelds')),
            h('p', null, t('rules.suitKongs')),
            h('p', null, t('rules.thresholdExempt')),
            h('h3', null, t('rules.patternsTitle')),
            h('ul', { className: 'csmj-rules-list' },
              PATTERN_RULES.map(([key, bonus]) => h('li', { key }, h('span', null, t('rules.pat.' + key)), h('strong', null, ' +' + bonus)))
            ),
            h('p', null, t('rules.claims')),
            h('p', null, t('rules.priority')),
            h('p', null, t('rules.multi')),
            h('p', null, t('rules.scoring')),
            h('p', null, t('rules.dealer')),
            h('p', null, t('rules.chiBan')),
            h('p', null, t('rules.play')),
            h('p', null, t('rules.drawnOrder')),
            h('p', null, t('rules.speech')),
            h('p', { className: 'csmj-result-note' }, t('rules.footer'))
          )
        )
      );
    }

    function ResultModal(props) {
      const s = props.s;
      const t = props.t;
      const entry = props.entry;
      const res = s.result;
      if (!res) return null;
      const isDraw = res.type === 'draw';
      const youWin = !isDraw && res.winners.some(w => w.seat === 0);
      const multi = !isDraw && res.winners.length > 1;
      const title = isDraw ? t('result.drawTitle') : multi ? t('result.multi') : youWin ? t('result.winYou') : t('result.winAi');
      const typeLabel = (winType) => {
        if (winType === 'self') return t('result.bySelf');
        if (winType === 'rob') return t('result.byRob');
        return t('result.byDiscard');
      };
      return h('div', { className: 'csmj-overlay' },
        h('div', { className: 'csmj-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('h2', null, title),
          isDraw
            ? h('p', null, t('result.drawBody'))
            : h('div', { className: 'csmj-winners' },
                res.winners.map((w, i) => {
                  const thresholdText = isThresholdExempt(w.patterns)
                    ? t('result.thresholdExempt')
                    : t('result.threshold', { n: w.threshold });
                  const seatPlayer = s.players[w.seat];
                  return h('div', { className: 'csmj-winner', key: i },
                    h('div', { className: 'csmj-winner-head' },
                      h('strong', null, seatLabel(w.seat, t)),
                      h('span', { className: 'csmj-win-type' }, typeLabel(w.winType))
                    ),
                    w.winTile !== undefined && w.winTile !== null
                      ? h('div', { className: 'csmj-last' },
                          h('span', { className: 'csmj-label' }, t('result.winTile')),
                          h(TileView, { kind: w.winTile, size: 'sm' })
                        )
                      : null,
                    h('div', { className: 'csmj-winner-total' },
                      t('result.totalFlowers', { total: w.total }) + ' · ' + thresholdText
                    ),
                    h('div', { className: 'csmj-winner-score' },
                      w.winType === 'self'
                        ? t('result.scoreSelf', { delta: w.scoreChange, each: winPoints(w.total), total: w.total, base: BASE_POINTS })
                        : t('result.scoreOne', { delta: w.scoreChange, who: seatLabel(w.from, t), each: winPoints(w.total), total: w.total, base: BASE_POINTS })
                    ),
                    h('div', { className: 'csmj-label' }, t('result.flowerBreakdown', {
                      n: w.base, tiles: seatPlayer.flowers.length, honors: honorMeldFlowers(seatPlayer), kongs: suitKongFlowers(seatPlayer),
                    })),
                    h('div', { className: 'csmj-patterns' },
                      w.patterns.map((pat, j) => h('span', { className: 'csmj-pattern', key: j }, t('pattern.' + pat.key) + ' +' + pat.bonus))
                    )
                  );
                })
              ),
          h('div', { className: 'csmj-result-board' },
            h(Scoreboard, { t, scores: res.scores, dealer: res.dealer, round: s.round, hand: s.handNo })
          ),
          res.dealerWon
            ? h('p', { className: 'csmj-result-note' }, t('result.dealerStay', { who: seatLabel(res.dealer, t) }))
            : null,
          h('p', { className: 'csmj-result-note' }, t('result.nextDealer', { who: seatLabel(res.nextDealer, t) })),
          res.roundEnded
            ? h('p', { className: 'csmj-round-end' }, t('result.roundEnded', { round: s.round, nextRound: res.nextRound }))
            : null,
          h('div', { className: 'csmj-modal-actions' },
            button(t('result.again'), () => restartRound(entry), { primary: true, autoFocus: true })
          )
        )
      );
    }

    const CSS = `
.csmj-root { position: relative; display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; overflow-y: auto; box-sizing: border-box; padding: 14px 16px; isolation: isolate; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; font-size: 13px; line-height: 1.45; }
.csmj-root * { box-sizing: border-box; }
.csmj-header { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.csmj-brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.csmj-logo { width: 30px; height: 30px; border-radius: 7px; background: #fbf7ea; border: 1px solid #c9b98f; color: #b5352f; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex: none; font-family: "KaiTi", "STKaiti", "SimSun", serif; }
.csmj-title { font-size: 15px; font-weight: 600; line-height: 1.2; }
.csmj-subtitle { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.csmj-header-spacer { flex: 1 1 auto; }
.csmj-wall-chip { padding: 3px 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.csmj-btn { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); border-radius: 7px; padding: 5px 11px; font: inherit; cursor: pointer; line-height: 1.3; }
.csmj-btn:hover { border-color: var(--dsw-alias-brand-primary); }
.csmj-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.csmj-btn-primary { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); font-weight: 600; }
.csmj-table { flex: 1 1 auto; display: grid; grid-template-rows: auto 1fr auto; gap: 14px; min-height: 0; }
.csmj-top { display: flex; justify-content: center; }
.csmj-top .csmj-seat { flex: 0 1 520px; width: min(520px, 100%); max-width: 520px; }
.csmj-middle { display: grid; grid-template-columns: minmax(130px, 1fr) minmax(200px, 1.5fr) minmax(130px, 1fr); gap: 14px; align-items: center; }
.csmj-side { display: flex; align-items: center; justify-content: center; min-width: 0; }
.csmj-side .csmj-seat { width: 100%; max-width: 230px; }
.csmj-center { width: min(440px, 100%); max-width: 100%; margin: 0 auto; }
.csmj-opp-hand { justify-content: center; }
.csmj-seat { flex: 1 1 auto; display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.csmj-seat.is-turn { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.csmj-seat-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.csmj-seat-name { font-weight: 600; }
.csmj-badge { font-size: 11px; padding: 1px 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.csmj-badge-turn { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.csmj-badge-dealer { background: #b5352f; color: #fff; }
.csmj-scoreboard { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.csmj-score-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.csmj-score-title { font-weight: 600; }
.csmj-score-list { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.csmj-score-item { display: flex; align-items: center; gap: 5px; min-width: 0; padding: 4px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.csmj-score-item.is-dealer { border-color: #b5352f; }
.csmj-score-item.is-you { box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary); }
.csmj-score-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.csmj-score-value { flex: none; font-variant-numeric: tabular-nums; }
.csmj-ban-hint { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-weight: 600; }
.csmj-label { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.csmj-tiles { display: flex; flex-wrap: wrap; gap: 3px; align-items: center; }
.csmj-tile { flex: none; display: inline-flex; align-items: center; justify-content: center; padding: 1px; background: linear-gradient(160deg, #fffdf4 0%, #f8efd8 100%); border: 1px solid #c3ad78; color: #2c2a26; box-shadow: 0 2px 0 #d8c79d, 0 3px 5px rgba(0, 0, 0, 0.22); user-select: none; line-height: 1; box-sizing: border-box; }
.csmj-tile-img { display: block; width: 100%; height: 100%; object-fit: contain; pointer-events: none; user-select: none; -webkit-user-drag: none; }
.csmj-size-lg { width: 48px; height: 64px; border-radius: 6px; }
.csmj-size-md { width: 34px; height: 46px; border-radius: 5px; }
.csmj-size-sm { width: 26px; height: 35px; border-radius: 4px; }
.csmj-size-xs { width: 20px; height: 27px; border-radius: 3px; }
.csmj-clickable { cursor: pointer; transition: transform 0.1s ease, box-shadow 0.1s ease; }
.csmj-clickable:hover { transform: translateY(-4px); box-shadow: 0 4px 8px rgba(0, 0, 0, 0.25); }
.csmj-clickable:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.csmj-blocked { opacity: 0.38; filter: grayscale(0.65); cursor: not-allowed; }
.csmj-tile.csmj-just-drawn { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent), 0 3px 5px rgba(0, 0, 0, 0.22); transform: translateY(-5px); }
.csmj-back { background: linear-gradient(145deg, #2f6f8f, #1f4c66); border-color: #173a4f; }
.csmj-backmark { width: 8px; height: 8px; border: 1.5px solid rgba(255, 255, 255, 0.65); transform: rotate(45deg); border-radius: 1px; }
.csmj-size-md .csmj-backmark, .csmj-size-sm .csmj-backmark { width: 5px; height: 5px; }
.csmj-size-xs .csmj-backmark { width: 4px; height: 4px; }
.csmj-melds { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
.csmj-meld { display: inline-flex; gap: 1px; padding: 2px; border-radius: 4px; background: rgba(0, 0, 0, 0.06); }
.csmj-center { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); box-shadow: inset 0 0 40px rgba(47, 122, 77, 0.12); text-align: center; min-height: 150px; }
.csmj-wall { display: flex; align-items: baseline; gap: 6px; }
.csmj-wall-label { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.csmj-wall-count { font-size: 26px; font-variant-numeric: tabular-nums; line-height: 1.1; }
.csmj-last { display: flex; align-items: center; gap: 6px; }
.csmj-turn { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.csmj-msg { min-height: 20px; font-weight: 500; }
.csmj-self { display: flex; flex-direction: column; gap: 8px; align-self: center; width: 100%; max-width: 860px; padding: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.csmj-self-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.csmj-self-body { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; }
.csmj-self-left { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1 1 260px; }
.csmj-self-right { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1 1 220px; }
.csmj-hand { display: flex; flex-wrap: wrap; gap: 5px; align-items: flex-end; padding-top: 2px; }
.csmj-action-layer { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; padding: 20px; pointer-events: none; }
.csmj-action-pop { pointer-events: auto; display: flex; flex-direction: column; align-items: center; gap: 14px; max-width: min(760px, calc(100vw - 32px)); padding: 18px 22px 20px; border-radius: 20px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2)); box-shadow: 0 16px 50px rgba(0, 0, 0, 0.4); animation: csmj-pop-in 160ms ease-out; }
.csmj-action-title { font-size: 15px; font-weight: 500; color: var(--dsw-alias-label-secondary); text-align: center; }
.csmj-action-buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; }
.csmj-action-pop .csmj-btn { min-width: 92px; padding: 14px 28px; font-size: 21px; font-weight: 600; line-height: 1.2; border-radius: 14px; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.12); }
.csmj-action-pop .csmj-btn-primary { background: #8a1c1a; border-color: #4f0f0d; color: #ffffff; font-weight: 700; text-shadow: 0 1px 1px rgba(0, 0, 0, 0.45); box-shadow: 0 3px 0 #4f0f0d, 0 5px 14px rgba(0, 0, 0, 0.35); }
.csmj-action-pop .csmj-btn-primary:hover { background: #a52824; border-color: #7a1714; }
.csmj-action-pop .csmj-btn-primary:focus-visible { outline: 2px solid #fff7e6; outline-offset: 2px; }
@keyframes csmj-pop-in { from { opacity: 0; transform: scale(0.9) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
@media (prefers-reduced-motion: reduce) { .csmj-action-pop { animation: none; } }
.csmj-empty { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.csmj-flowers { display: flex; flex-wrap: wrap; gap: 3px; align-items: center; }
.csmj-overlay { position: fixed; inset: 0; z-index: 80; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0, 0, 0, 0.45); }
.csmj-modal { width: min(560px, 100%); max-height: 86%; overflow: auto; padding: 16px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35); }
.csmj-modal h2 { margin: 0 0 10px; font-size: 17px; }
.csmj-modal h3 { margin: 12px 0 6px; font-size: 14px; }
.csmj-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
.csmj-modal-head h2 { margin: 0; }
.csmj-rules-body p { margin: 6px 0; }
.csmj-rules-list { list-style: none; padding: 0; margin: 6px 0; display: flex; flex-direction: column; gap: 3px; }
.csmj-rules-list li { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border-bottom: 1px dashed var(--dsw-alias-border-l1); }
.csmj-winners { display: flex; flex-direction: column; gap: 10px; }
.csmj-winner { padding: 8px 10px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.csmj-winner-head { display: flex; align-items: center; gap: 8px; }
.csmj-win-type { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.csmj-winner-total { margin-top: 4px; font-weight: 600; }
.csmj-winner-score { margin-top: 3px; font-weight: 600; }
.csmj-result-board { margin-top: 12px; }
.csmj-round-end { margin: 6px 0; font-weight: 600; }
.csmj-patterns { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
.csmj-pattern { font-size: 11px; padding: 1px 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); }
.csmj-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
.csmj-result-note { color: var(--dsw-alias-label-secondary); font-size: 12px; }
@media (max-width: 760px) {
  .csmj-root { padding: 8px; }
  .csmj-middle { grid-template-columns: minmax(86px, 1fr) minmax(140px, 1.2fr) minmax(86px, 1fr); gap: 6px; }
  .csmj-seat { padding: 6px; }
  .csmj-tile-img { padding: 0; }
  .csmj-center { min-height: 120px; }
  .csmj-size-lg { width: 36px; height: 48px; }
  .csmj-size-md { width: 28px; height: 37px; }
  .csmj-size-sm { width: 22px; height: 30px; }
  .csmj-size-xs { width: 17px; height: 23px; }
  .csmj-score-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .csmj-action-pop .csmj-btn { min-width: 76px; padding: 12px 20px; font-size: 18px; }
}
`;

    function MahjongRoot(props) {
      useLocaleRevision();
      const t = translate;
      const sessionId = (props && props.sessionId !== undefined && props.sessionId !== null) ? String(props.sessionId) : 'default';
      const entryRef = React.useRef(null);
      if (!entryRef.current || entryRef.current.id !== sessionId) {
        entryRef.current = ensureSession(sessionId);
      }
      const entry = entryRef.current;
      const [, setTick] = React.useState(0);
      const [rulesOpen, setRulesOpen] = React.useState(false);
      React.useEffect(() => {
        const en = ensureSession(sessionId);
        entryRef.current = en;
        const unsub = en.subscribe(() => setTick(v => v + 1));
        setTick(v => v + 1);
        return () => { if (typeof unsub === 'function') unsub(); };
      }, [sessionId]);
      React.useEffect(() => {
        if (!rulesOpen) return undefined;
        const onKey = (ev) => { if (ev.key === 'Escape') setRulesOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [rulesOpen]);
      const s = entry.state;
      const self = s.players[0];
      const selfFlowerCount = self.flowers.length + meldFlowerCount(self);
      const canDiscard = s.phase === 'playing' && s.turn === 0 && !s.pending;
      const holdsDrawnTile = s.phase === 'playing' && s.turn === 0 && s.drawn !== null;

      return h('div', { className: 'csmj-root' },
        h('style', null, CSS),
        h('header', { className: 'csmj-header' },
          h('div', { className: 'csmj-brand' },
            h('span', { className: 'csmj-logo', 'aria-hidden': 'true' }, '中'),
            h('div', null,
              h('div', { className: 'csmj-title' }, t('title')),
              h('div', { className: 'csmj-subtitle' }, t('subtitle'))
            )
          ),
          h('div', { className: 'csmj-header-spacer' }),
          h('span', { className: 'csmj-wall-chip' }, t('remaining') + ' ' + s.wall.length),
          button(t('rulesBtn'), () => setRulesOpen(true)),
          button(t('restart'), () => resetMatch(entry), { title: t('restartHint') })
        ),
        h(Scoreboard, { t, scores: entry.match.scores, dealer: s.dealer, round: s.round, hand: s.handNo }),
        h('div', { className: 'csmj-table' },
          h('div', { className: 'csmj-top' }, h(SeatView, { s, seat: 2, t })),
          h('div', { className: 'csmj-middle' },
            h('div', { className: 'csmj-side' }, h(SeatView, { s, seat: 3, t })),
            h(CenterView, { s, t }),
            h('div', { className: 'csmj-side' }, h(SeatView, { s, seat: 1, t }))
          ),
          h('section', { className: 'csmj-self' },
            h('div', { className: 'csmj-self-head' },
              h('span', { className: 'csmj-seat-name' }, seatLabel(0, t)),
              s.dealer === 0 ? h('span', { className: 'csmj-badge csmj-badge-dealer' }, t('dealerBadge')) : null,
              s.phase === 'playing' && s.turn === 0 ? h('span', { className: 'csmj-badge csmj-badge-turn' }, t('badge.turn')) : null,
              h('span', { className: 'csmj-badge' }, t('flowers') + ' ' + selfFlowerCount),
              h('span', { className: 'csmj-label' }, t('handCount', { n: self.hand.length })),
              s.chiBan && s.chiBan.seat === 0
                ? h('span', { className: 'csmj-badge csmj-ban-hint', title: t('chiBanHint') }, t('chiBanShort', { tiles: s.chiBan.tiles.map(tileName).join('、') }))
                : null
            ),
            h('div', { className: 'csmj-self-body' },
              h('div', { className: 'csmj-self-left' },
                self.melds.length > 0 ? h('div', { className: 'csmj-melds' },
                  self.melds.map((m, i) => h(MeldView, { key: i, meld: m, seat: 0, t }))
                ) : null,
                self.flowers.length > 0 ? h('div', { className: 'csmj-flowers' },
                  h('span', { className: 'csmj-label' }, t('flowers')),
                  self.flowers.map((fk, i) => h(TileView, { key: i, kind: fk, size: 'xs' }))
                ) : null
              ),
              h('div', { className: 'csmj-self-right' },
                h('div', { className: 'csmj-label' }, t('discards')),
                h(TileRow, { tiles: self.discards, emptyText: t('discardsEmpty') })
              )
            ),
            h('div', { className: 'csmj-hand' },
              self.hand.map((tk, i) => {
                const blocked = canDiscard && isDiscardForbidden(s, 0, tk);
                const justDrawn = holdsDrawnTile && i === self.hand.length - 1;
                return h(TileView, {
                  key: i,
                  kind: tk,
                  size: 'lg',
                  blocked,
                  justDrawn,
                  title: blocked ? tileName(tk) + ' · ' + t('discardBlocked') : justDrawn ? tileName(tk) + ' · ' + t('drawn') : undefined,
                  onClick: canDiscard && !blocked ? () => humanDiscard(entry, tk) : undefined,
                });
              })
            )
          )
        ),
        h(ActionBar, { s, t, entry }),
        rulesOpen ? h(RulesModal, { t, onClose: () => setRulesOpen(false) }) : null,
        s.result ? h(ResultModal, { s, t, entry }) : null
      );
    }

    function MahjongPanel() {
      return h(MahjongRoot, { sessionId: ITEM_ID });
    }

    function MahjongIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 18;
      const active = Boolean(props && props.active);
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
        style: { display: 'block', flex: 'none' },
      },
        h('rect', {
          x: 4, y: 2.5, width: 16, height: 19, rx: 3,
          stroke: 'currentColor', strokeWidth: 1.6,
          fill: active ? 'currentColor' : 'none', fillOpacity: active ? 0.14 : 1,
        }),
        h('rect', {
          x: 8.25, y: 9, width: 7.5, height: 6.25, rx: 1.2,
          stroke: 'currentColor', strokeWidth: 1.5,
        }),
        h('path', {
          d: 'M12 5.2V18.8',
          stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
        })
      );
    }

    function apply(ctx) {
      localeFace = ctx.locale;
      translate = ctx.locale.bind(NS);

      ctx.effect(() => {
        const disposers = [];
        for (const loc of ['zh', 'zh-CN', 'zh-TW', 'en', 'en-US']) {
          try {
            const dispose = ctx.locale.register(NS, loc, loc === 'en' || loc === 'en-US' ? en : zh);
            if (typeof dispose === 'function') disposers.push(dispose);
          } catch (err) {
            if (typeof console !== 'undefined') console.error('[csmj] locale register failed:', loc, err);
          }
        }
        return () => {
          for (const dispose of disposers) {
            try { dispose(); } catch (err) { /* already disposed */ }
          }
        };
      }, 'csmj: locale');

      ctx.effect(() => {
        return () => {
          for (const entry of sessions.values()) {
            clearTimers(entry);
            entry.listeners.clear();
          }
          sessions.clear();
          for (const id of allTimers) clearTimeout(id);
          allTimers.clear();
          stopGameSpeech();
        };
      }, 'csmj: game state');

      refreshSpeechVoices();

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: ITEM_ID,
      }, MahjongPanel));

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: ITEM_ID,
        order: 70,
        label: () => translate('title'),
      }, MahjongIcon));
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
