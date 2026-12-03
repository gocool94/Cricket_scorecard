/* GullyPro Pro Features Module */

// 1. Voice Commentary (Text-to-Speech)
let voiceEnabled = false;
function toggleVoiceCommentary() {
  voiceEnabled = !voiceEnabled;
  const btn = document.getElementById("voice-toggle-btn");
  if (btn) {
    btn.innerText = voiceEnabled ? "🗣️" : "😶";
    btn.classList.toggle("border-cyan-400", voiceEnabled);
    btn.classList.toggle("text-cyan-300", voiceEnabled);
  }
  if (typeof showToast === "function") {
    showToast(voiceEnabled ? "🗣️ Voice Commentary ON" : "Voice Commentary OFF");
  }
}

function speakCommentary(text) {
  if (!voiceEnabled || !("speechSynthesis" in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.08;
    utter.pitch = 1.05;
    window.speechSynthesis.speak(utter);
  } catch (e) {}
}

// 2. Scorer PIN Lock
const PIN_STORAGE_KEY = "gullypro_scorer_pin_v1";
let scorerPinUnlocked = true;

function getSavedScorerPin() {
  return localStorage.getItem(PIN_STORAGE_KEY) || "";
}

function updatePinButtonUi() {
  const btn = document.getElementById("pin-toggle-btn");
  if (!btn) return;
  const pin = getSavedScorerPin();
  if (!pin) {
    btn.innerText = "🔓 PIN";
    btn.title = "Set Scorer PIN Lock";
  } else if (scorerPinUnlocked) {
    btn.innerText = "🔓 LOCK";
    btn.title = "Lock Scoring Keypad";
  } else {
    btn.innerText = "🔒 PIN";
    btn.title = "Unlock Scoring Keypad";
  }
  const controls = document.getElementById("scorer-controls");
  const lockBanner = document.getElementById("pin-lock-banner");
  if (controls && typeof spectatorMode !== "undefined" && !spectatorMode) {
    controls.classList.toggle("hidden", !scorerPinUnlocked);
  }
  if (lockBanner) {
    lockBanner.classList.toggle("hidden", scorerPinUnlocked || (typeof spectatorMode !== "undefined" && spectatorMode));
  }
}

function handlePinButtonClick() {
  const pin = getSavedScorerPin();
  if (!pin) {
    const newPin = prompt("Set a 4-digit Scorer PIN (leave blank to cancel):");
    if (newPin && /^\d{4}$/.test(newPin.trim())) {
      localStorage.setItem(PIN_STORAGE_KEY, newPin.trim());
      scorerPinUnlocked = true;
      updatePinButtonUi();
      showToast("🔒 Scorer PIN set! Tap LOCK anytime to lock controls.");
    } else if (newPin !== null) {
      alert("Please enter exactly 4 digits.");
    }
    return;
  }
  if (scorerPinUnlocked) {
    scorerPinUnlocked = false;
    updatePinButtonUi();
    showToast("🔒 Scoring locked");
  } else {
    const entered = prompt("Enter 4-digit Scorer PIN to unlock (or type CLEAR to remove PIN):");
    if (!entered) return;
    if (entered.trim().toUpperCase() === "CLEAR") {
      const verify = prompt("Confirm current PIN to remove:");
      if (verify === pin) {
        localStorage.removeItem(PIN_STORAGE_KEY);
        scorerPinUnlocked = true;
        updatePinButtonUi();
        showToast("🔓 Scorer PIN removed");
      }
      return;
    }
    if (entered.trim() === pin) {
      scorerPinUnlocked = true;
      updatePinButtonUi();
      showToast("🔓 Scoring unlocked");
    } else {
      alert("Incorrect PIN!");
    }
  }
}

// 3. Partnership Tracker & Breakdown
function computeCurrentPartnership(inn) {
  if (!inn || !inn.history) return { runs: 0, balls: 0 };
  let runs = 0;
  let balls = 0;
  for (let i = inn.history.length - 1; i >= 0; i--) {
    const h = inn.history[i];
    if (h.type === "wicket" || h.type === "run+wicket" || h.type === "retire") break;
    runs += h.val || 0;
    if (h.isLegal) balls += 1;
  }
  return { runs, balls };
}

function renderPartnershipsBreakdown(inn, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!inn || !inn.history || inn.history.length === 0) {
    container.innerHTML = '<span class="text-gray-500 text-xs italic">No partnerships yet.</span>';
    return;
  }
  const parts = [];
  let cur = { runs: 0, balls: 0, wicketNum: 1 };
  inn.history.forEach((h) => {
    cur.runs += h.val || 0;
    if (h.isLegal) cur.balls += 1;
    if (h.type === "wicket" || h.type === "run+wicket" || h.type === "retire") {
      parts.push(cur);
      cur = { runs: 0, balls: 0, wicketNum: parts.length + 1 };
    }
  });
  if (cur.runs > 0 || cur.balls > 0) {
    cur.unbroken = true;
    parts.push(cur);
  }
  const maxR = Math.max(1, ...parts.map((p) => p.runs));
  container.innerHTML = parts
    .map((p) => {
      const pct = Math.max(8, Math.round((p.runs / maxR) * 100));
      return `
        <div class="space-y-1 text-xs">
          <div class="flex justify-between">
            <span class="text-gray-300 font-bold">Wicket ${p.wicketNum}${p.unbroken ? " (Unbroken)" : ""}</span>
            <span class="text-green-300 font-mono font-bold">${p.runs} runs (${p.balls}b)</span>
          </div>
          <div class="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div class="h-full bg-gradient-to-r from-green-500 to-cyan-400" style="width: ${pct}%"></div>
          </div>
        </div>`;
    })
    .join("");
}

// 4. Win Probability (2nd Innings)
function computeWinProbability(gameObj) {
  if (!gameObj || !gameObj.started || gameObj.status.currentInning !== 2) return null;
  const inn1 = gameObj.innings[1];
  const inn2 = gameObj.innings[2];
  if (!inn1 || !inn2) return null;
  const target = inn1.runs + 1;
  const needed = Math.max(0, target - inn2.runs);
  const totalBalls = gameObj.setup.overs * 6;
  const ballsLeft = Math.max(0, totalBalls - inn2.balls);
  const maxWickets = (gameObj.setup.teams[inn2.battingTeamKey]?.players?.length || 11) - 1;
  const wicketsLeft = Math.max(0, maxWickets - inn2.wickets);

  if (needed === 0) return { chasingPct: 100, defendingPct: 0 };
  if (ballsLeft === 0 || wicketsLeft === 0) return { chasingPct: 0, defendingPct: 100 };

  const crr = inn2.balls > 0 ? (inn2.runs / inn2.balls) * 6 : (inn1.runs / Math.max(1, gameObj.setup.overs));
  const rrr = (needed / ballsLeft) * 6;
  const rateDiff = crr - rrr;
  const wicketFactor = (wicketsLeft / Math.max(1, maxWickets)) * 25;
  let chasingPct = Math.round(50 + rateDiff * 6 + (wicketFactor - 12));
  chasingPct = Math.max(5, Math.min(95, chasingPct));
  return { chasingPct, defendingPct: 100 - chasingPct };
}

// 5. Score Comparison Worm Chart (SVG)
function renderWormChart(gameObj, containerId) {
  const container = document.getElementById(containerId);
  if (!container || !gameObj || !gameObj.innings) return;

  function getCumulativeOvers(inn) {
    if (!inn || !inn.history || inn.history.length === 0) return [];
    const pts = [{ over: 0, runs: 0, wickets: 0 }];
    let cumRuns = 0;
    let legal = 0;
    let overWickets = 0;
    inn.history.forEach((h) => {
      cumRuns += h.val || 0;
      if (h.type === "wicket" || h.type === "run+wicket") overWickets += 1;
      if (h.isLegal) {
        legal += 1;
        if (legal % 6 === 0) {
          pts.push({ over: legal / 6, runs: cumRuns, wickets: overWickets });
          overWickets = 0;
        }
      }
    });
    if (legal % 6 !== 0 || pts.length === 1) {
      pts.push({ over: +(legal / 6).toFixed(2), runs: cumRuns, wickets: overWickets });
    }
    return pts;
  }

  const p1 = getCumulativeOvers(gameObj.innings[1]);
  const p2 = getCumulativeOvers(gameObj.innings[2]);
  if (p1.length <= 1 && p2.length <= 1) {
    container.innerHTML = '<div class="text-gray-500 text-xs text-center py-6">Worm chart appears after balls are bowled.</div>';
    return;
  }

  const maxOv = Math.max(gameObj.setup.overs || 1, ...p1.map((x) => x.over), ...p2.map((x) => x.over));
  const maxRuns = Math.max(10, ...p1.map((x) => x.runs), ...p2.map((x) => x.runs));
  const W = 360;
  const H = 140;
  const pad = 20;

  const toX = (ov) => pad + (ov / maxOv) * (W - pad * 2);
  const toY = (r) => H - pad - (r / maxRuns) * (H - pad * 2);

  const linePath = (pts) =>
    pts.map((pt, i) => `${i === 0 ? "M" : "L"}${toX(pt.over).toFixed(1)},${toY(pt.runs).toFixed(1)}`).join(" ");

  const dots = (pts, color) =>
    pts
      .filter((pt) => pt.wickets > 0)
      .map((pt) => `<circle cx="${toX(pt.over).toFixed(1)}" cy="${toY(pt.runs).toFixed(1)}" r="4" fill="#ef4444" stroke="#fff" stroke-width="1" />`)
      .join("");

  const t1Name = gameObj.setup.teams[gameObj.innings[1].battingTeamKey]?.name || "Inn 1";
  const t2Name = gameObj.setup.teams[gameObj.innings[2].battingTeamKey]?.name || "Inn 2";

  container.innerHTML = `
    <div class="flex justify-between text-[10px] mb-1">
      <span class="text-green-400 font-bold">● ${escapeHtml(t1Name)}</span>
      <span class="text-red-400">● Wicket</span>
      <span class="text-blue-400 font-bold">● ${escapeHtml(t2Name)}</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" class="w-full h-36 overflow-visible">
      <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="rgba(255,255,255,0.15)" />
      <line x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}" stroke="rgba(255,255,255,0.15)" />
      ${p1.length > 1 ? `<path d="${linePath(p1)}" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" />` : ""}
      ${p2.length > 1 ? `<path d="${linePath(p2)}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round" />` : ""}
      ${dots(p1, "#22c55e")}
      ${dots(p2, "#38bdf8")}
      <text x="${pad}" y="12" fill="#94a3b8" font-size="9">${maxRuns}r</text>
      <text x="${W - pad}" y="${H - 4}" fill="#94a3b8" font-size="9" text-anchor="end">${maxOv} ov</text>
    </svg>
  `;
}

// 6. Over-by-Over Summary Log
function renderOverByOverLog(inn, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!inn || !inn.history || inn.history.length === 0) {
    container.innerHTML = '<span class="text-gray-500 text-xs italic">No overs bowled yet.</span>';
    return;
  }

  const overs = [];
  let current = { num: 1, balls: [], runs: 0, wickets: 0, bowlerName: "" };
  let legal = 0;

  inn.history.forEach((h) => {
    const bw = h.bowlerId && inn.bowlers[h.bowlerId];
    if (bw) current.bowlerName = bw.name;
    current.balls.push(h.label);
    current.runs += h.val || 0;
    if (h.type === "wicket" || h.type === "run+wicket") current.wickets += 1;
    if (h.isLegal) {
      legal += 1;
      if (legal % 6 === 0) {
        overs.push(current);
        current = { num: overs.length + 1, balls: [], runs: 0, wickets: 0, bowlerName: "" };
      }
    }
  });
  if (current.balls.length > 0) overs.push(current);

  container.innerHTML = [...overs]
    .reverse()
    .map(
      (ov) => `
      <div class="bg-slate-900/60 border border-white/5 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span class="font-bold text-yellow-300">Ov ${ov.num}</span>
          <span class="text-gray-400 text-[11px] ml-1.5">${escapeHtml(ov.bowlerName || "")}</span>
        </div>
        <div class="flex flex-wrap gap-1">
          ${ov.balls.map((lbl) => `<span class="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-gray-200">${escapeHtml(lbl)}</span>`).join("")}
        </div>
        <div class="font-bold text-white font-mono">${ov.runs}r ${ov.wickets > 0 ? `<span class="text-red-400">${ov.wickets}w</span>` : ""}</div>
      </div>`
    )
    .join("");
}

// 7. Man of the Match (MVP)
function computeMatchMvp(gameObj) {
  if (!gameObj || !gameObj.innings) return null;
  const map = {};
  [1, 2].forEach((n) => {
    const inn = gameObj.innings[n];
    if (!inn) return;
    const batTeam = gameObj.setup?.teams?.[inn.battingTeamKey]?.name || "";
    const bowlTeam = gameObj.setup?.teams?.[inn.bowlingTeamKey]?.name || "";
    Object.values(inn.batters || {}).forEach((b) => {
      if (b.balls === 0 && b.runs === 0) return;
      const k = b.name.toLowerCase();
      if (!map[k]) map[k] = { name: b.name, team: batTeam, points: 0, batStr: "", bowlStr: "" };
      map[k].points += b.runs + b.fours * 2 + b.sixes * 3;
      map[k].batStr = `${b.runs}${b.out ? "" : "*"}(${b.balls})`;
    });
    Object.values(inn.bowlers || {}).forEach((bw) => {
      if (bw.balls === 0 && bw.wickets === 0) return;
      const k = bw.name.toLowerCase();
      if (!map[k]) map[k] = { name: bw.name, team: bowlTeam, points: 0, batStr: "", bowlStr: "" };
      map[k].points += bw.wickets * 25 + bw.maidens * 10;
      map[k].bowlStr = `${bw.wickets}/${bw.runs}`;
    });
  });
  return Object.values(map).sort((a, b) => b.points - a.points)[0] || null;
}

// 8. WhatsApp Match Poster PNG Generator
function downloadMatchPoster(gameObj) {
  if (!gameObj || !gameObj.innings || !gameObj.innings[1]) return;
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1100;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 900, 1100);
  grad.addColorStop(0, "#0f172a");
  grad.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 1100);

  // Header
  ctx.fillStyle = "#22c55e";
  ctx.font = "bold 42px sans-serif";
  ctx.fillText("🏏 GULLYPRO CLUB CRICKET", 50, 80);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "22px sans-serif";
  ctx.fillText(gameObj.setup.seriesName || "Club Match Summary", 50, 118);

  const inn1 = gameObj.innings[1];
  const inn2 = gameObj.innings[2];
  const t1 = gameObj.setup.teams[inn1.battingTeamKey]?.name || "Team 1";
  const t2 = gameObj.setup.teams[inn2.battingTeamKey]?.name || "Team 2";
  const fmt = (b) => `${Math.floor(b / 6)}.${b % 6}`;

  // Score Cards
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(50, 160, 800, 180);
  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(t1, 80, 215);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 56px sans-serif";
  ctx.fillText(`${inn1.runs}/${inn1.wickets} (${fmt(inn1.balls)} ov)`, 80, 285);

  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(50, 360, 800, 180);
  ctx.fillStyle = "#60a5fa";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(t2, 80, 415);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 56px sans-serif";
  ctx.fillText(`${inn2.runs}/${inn2.wickets} (${fmt(inn2.balls)} ov)`, 80, 485);

  // Result Banner
  ctx.fillStyle = "#facc15";
  ctx.font = "bold 36px sans-serif";
  ctx.fillText(`🏆 ${gameObj.status?.winnerDesc || "Match In Progress"}`, 50, 610);

  // MVP
  const mvp = computeMatchMvp(gameObj);
  if (mvp) {
    ctx.fillStyle = "rgba(250,204,21,0.12)";
    ctx.fillRect(50, 650, 800, 110);
    ctx.fillStyle = "#fde047";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(`🏅 MAN OF THE MATCH: ${mvp.name} (${mvp.points} MVP pts)`, 80, 700);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "22px sans-serif";
    ctx.fillText(`${mvp.batStr ? `Bat: ${mvp.batStr}  ` : ""}${mvp.bowlStr ? `Bowl: ${mvp.bowlStr}` : ""}`, 80, 738);
  }

  // Top Batters
  const allBat = [...Object.values(inn1.batters || {}), ...Object.values(inn2.batters || {})]
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 4);
  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("TOP BATTERS", 50, 825);
  ctx.fillStyle = "#ffffff";
  ctx.font = "22px sans-serif";
  allBat.forEach((b, i) => {
    ctx.fillText(`${i + 1}. ${b.name} — ${b.runs}${b.out ? "" : "*"} (${b.balls}b, ${b.fours}x4, ${b.sixes}x6)`, 50, 865 + i * 38);
  });

  ctx.fillStyle = "#64748b";
  ctx.font = "18px sans-serif";
  ctx.fillText("Generated by GullyPro Club Cricket", 50, 1060);

  const link = document.createElement("a");
  link.download = `gullypro-match-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
  if (typeof showToast === "function") showToast("🖼️ Match poster downloaded!");
}

// 9. Player Career Card Poster PNG
function downloadPlayerCardPoster(p) {
  if (!p) return;
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 720, 480);
  grad.addColorStop(0, "#0f172a");
  grad.addColorStop(1, "#064e3b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 720, 480);

  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText("GULLYPRO PLAYER CARD", 40, 50);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 48px sans-serif";
  ctx.fillText(p.name, 40, 115);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "22px sans-serif";
  ctx.fillText(`${p.team || "Club Boys"} · ${p.role || "AR"}${p.isCaptain ? " (Captain)" : ""}`, 40, 152);

  const bat = p.batting;
  const bowl = p.bowling;
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(40, 185, 640, 110);
  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("CAREER BATTING", 60, 220);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(
    bat ? `${bat.runs} Runs | HS ${bat.hsDisplay} | Avg ${bat.avg} | SR ${bat.sr}` : "No batting innings yet",
    60,
    265
  );

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(40, 315, 640, 110);
  ctx.fillStyle = "#60a5fa";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("CAREER BOWLING", 60, 350);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(
    bowl ? `${bowl.wickets} Wkts | Best ${bowl.bestDisplay} | ${bowl.overs} Ov | ECO ${bowl.eco}` : "No bowling spells yet",
    60,
    395
  );

  const link = document.createElement("a");
  link.download = `${p.name.replace(/\s+/g, "_")}_card.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
  if (typeof showToast === "function") showToast("🖼️ Player card downloaded!");
}

// 11. Client-side Player Photo Compressor (112x112 JPEG data URL)
function compressImageToAvatar(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const size = 112;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// 10. Series & Points Table Renderer
function renderSeriesPointsTable(matches, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!matches || matches.length === 0) {
    container.innerHTML = '<div class="text-gray-500 text-xs text-center py-4">Play matches to generate Series Points Table.</div>';
    return;
  }

  const seriesMap = {};
  matches.forEach((m) => {
    const sName = m.seriesName || "Sunday Club Cup";
    if (!seriesMap[sName]) seriesMap[sName] = {};
    const table = seriesMap[sName];

    const ensureTeam = (name) => {
      if (!name) return null;
      if (!table[name]) table[name] = { name, p: 0, w: 0, l: 0, t: 0, pts: 0, runsFor: 0, ballsFor: 0, runsAg: 0, ballsAg: 0 };
      return table[name];
    };

    const t1 = ensureTeam(m.t1Name);
    const t2 = ensureTeam(m.t2Name);
    if (!t1 || !t2 || !m.winner) return;

    t1.p += 1;
    t2.p += 1;
    t1.runsFor += m.t1RawRuns || 0;
    t1.ballsFor += m.t1RawBalls || 0;
    t1.runsAg += m.t2RawRuns || 0;
    t1.ballsAg += m.t2RawBalls || 0;

    t2.runsFor += m.t2RawRuns || 0;
    t2.ballsFor += m.t2RawBalls || 0;
    t2.runsAg += m.t1RawRuns || 0;
    t2.ballsAg += m.t1RawBalls || 0;

    const wLow = m.winner.toLowerCase();
    if (wLow === "draw" || wLow.includes("tied")) {
      t1.t += 1; t2.t += 1; t1.pts += 1; t2.pts += 1;
    } else if (m.winner === m.t1Name) {
      t1.w += 1; t1.pts += 2; t2.l += 1;
    } else if (m.winner === m.t2Name) {
      t2.w += 1; t2.pts += 2; t1.l += 1;
    }
  });

  const blocks = Object.entries(seriesMap)
    .map(([sName, tbl]) => {
      const rows = Object.values(tbl)
        .map((r) => {
          const rf = r.ballsFor > 0 ? (r.runsFor / r.ballsFor) * 6 : 0;
          const ra = r.ballsAg > 0 ? (r.runsAg / r.ballsAg) * 6 : 0;
          return { ...r, nrr: (rf - ra).toFixed(2) };
        })
        .sort((a, b) => b.pts - a.pts || parseFloat(b.nrr) - parseFloat(a.nrr));

      if (rows.length === 0) return "";
      return `
        <div class="glass-card rounded-xl p-3 space-y-2">
          <div class="text-xs font-bold text-yellow-300 uppercase tracking-wider">🏆 ${escapeHtml(sName)} — Points Table</div>
          <table class="w-full scorecard-table">
            <thead><tr><th class="text-left">Team</th><th>P</th><th>W</th><th>L</th><th>T</th><th>NRR</th><th>PTS</th></tr></thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                <tr>
                  <td class="!text-left font-bold text-white">${escapeHtml(r.name)}</td>
                  <td class="text-gray-300">${r.p}</td>
                  <td class="text-green-400 font-bold">${r.w}</td>
                  <td class="text-red-400">${r.l}</td>
                  <td class="text-amber-300">${r.t}</td>
                  <td class="text-gray-300 font-mono">${r.nrr}</td>
                  <td class="text-yellow-300 font-bold">${r.pts}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`;
    })
    .filter(Boolean)
    .join("");

  container.innerHTML = blocks || '<div class="text-gray-500 text-xs text-center py-4">Complete a match to see Series Points Table.</div>';
}
