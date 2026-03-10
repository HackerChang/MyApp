// ==========================================
// D2D Puzzle - Final Clean Version (Aurora Glassmorphism)
// ==========================================

let ALL_LEVELS = [];
let currentLevelIndex = 0; 
let GRID_W = 10, GRID_H = 10, CELL_SIZE; 
const PRO_COLORS = [
    '#EF4444', '#10B981', '#3B82F6', '#F59E0B', '#FF719E', 
    '#96F2ED', '#F97316', '#F8FAFC', '#84CC16', '#8B5CF6', 
    '#EC4899', '#4837C9', '#FFFF00', '#FFB6C1', '#006400', 
    '#778899', '#800000', '#00FA9A', '#191970', '#808000'
];

const LINE_WIDTH_RATIO = 0.35, RAIL_GAP_RATIO = 0.68, DOT_RADIUS_RATIO = 0.32;

let levelData=[], stoneLocations=[], constraints=[], paths={}, isDrawing=false, currentDrawingId=null;
let ghostCuts = []; // 用于记录当前手指悬停时，被“虚假切断”的线段或颜色
let bridgeLocations = [];
let hintedPathIds = []; 
let canvas, ctx, particles=[], pulseTime=0, audioCtx=null;
let activeEndpointId = null, activeEndpointUntil = 0;

let isPvpMode = false, pvpOpponent = null, pvpTargetTime = 0;
let isLevelCompleted=false, levelStartTime=0, isDailyMode=false;
let gameTimerInterval = null, lastHitTime = 0;
let bgmInterval = null, bgmNodes = [];
let dailyCountdownInterval = null;

let userData = { 
    currentLevel:1, coins:0, isAdFree:false, lastLoginDate:"", 
    medals:{gold:0,silver:0,bronze:0,iron:0}, totalPlayTime:0, 
    country:"UN", username:"Guest", avatar: null,
    settings: { sfx: true, music: false, vibration: true, colorblind: false },
    pvp: { wins: 0, losses: 0 } 
};
let localDailyState = { date:"", completed:[false,false,false], times:[0,0,0], rewardClaimed:false };
let todaysDailyLevels = [];
let currentPage = 1;
const LEVELS_PER_PAGE = 30;
let currentLeaderboardData = []; 

const EMBEDDED_LEVELS = [
    { "id": 1, "size": 5, "width": 5, "height": 5, "stones": [], "paths": [ { "id":1, "colorIndex":0, "p1":{"x":0,"y":0}, "p2":{"x":4,"y":0}, "solution":[{"x":0,"y":0},{"x":1,"y":0},{"x":2,"y":0},{"x":3,"y":0},{"x":4,"y":0}] }, { "id":2, "colorIndex":1, "p1":{"x":0,"y":1}, "p2":{"x":4,"y":1}, "solution":[{"x":0,"y":1},{"x":1,"y":1},{"x":2,"y":1},{"x":3,"y":1},{"x":4,"y":1}] }, { "id":3, "colorIndex":2, "p1":{"x":0,"y":2}, "p2":{"x":4,"y":2}, "solution":[{"x":0,"y":2},{"x":1,"y":2},{"x":2,"y":2},{"x":3,"y":2},{"x":4,"y":2}] } ] }
];

window.initGameWithExternalData = function(data) {
    if (data && data.length > 0) {
        ALL_LEVELS = data;
        todaysDailyLevels = []; 
        initDailyLevels(); 
    }
};

function initGameData(cloudData) {
    const local = localStorage.getItem('d2d_userdata');
    if (local) { try { userData = {...userData, ...JSON.parse(local)}; } catch(e){} }
    
    const todayStr = new Date().toDateString();
    const localLogin = userData.lastLoginDate;
    const localPending = userData.pendingDailyResult;

    if(cloudData) { 
        userData = {...userData, ...cloudData}; 
        if (localLogin === todayStr) userData.lastLoginDate = todayStr;
        if (localPending && localPending.date === todayStr) userData.pendingDailyResult = localPending;
    }

    if (window.window_levels && window.window_levels.length > 0) ALL_LEVELS = window.window_levels;
    if (!ALL_LEVELS || ALL_LEVELS.length === 0) ALL_LEVELS = JSON.parse(JSON.stringify(EMBEDDED_LEVELS));
    if(!userData.settings) userData.settings = { sfx: true, music: false, vibration: true, colorblind: false };
    if(!userData.pvp) userData.pvp = { wins: 0, losses: 0 };
    
    loadDailyStateLocal(); 
    initDailyLevels(); 
    updateCoinDisplay(); 
    checkDailyLogin(); 
    detectCountry(); 
    updateHomeUI();
    if(userData.settings.music) playBackgroundMusic();
}

function saveGameData() { 
    localStorage.setItem('d2d_userdata', JSON.stringify(userData)); 
    if (window.saveUserDataToCloud) window.saveUserDataToCloud(userData); 
}

function loadDailyStateLocal() { 
    const r = localStorage.getItem('d2d_daily_state'); 
    const t = new Date().toDateString(); 
    if(r) { 
        const p = JSON.parse(r); 
        if(p.date === t) { 
            localDailyState = p; 
            return; 
        } else {
            if (window.evaluateYesterdayDaily) window.evaluateYesterdayDaily(p); 
        }
    } 
    localDailyState = { date: t, completed:[false,false,false], times:[0,0,0], rewardClaimed:false }; 
    saveDailyStateLocal(); 
}

function checkDailyLogin() { 
    if (window.__dailyChecked) return;
    window.__dailyChecked = true;

    const today = new Date().toDateString(); 
    let backup = localStorage.getItem('d2d_backup_medal');
    if (backup && !userData.pendingDailyResult) userData.pendingDailyResult = JSON.parse(backup);

    if (userData.lastLoginDate !== today) { 
        setTimeout(() => { const m = document.getElementById('daily-modal'); if(m) m.classList.add('active'); }, 1000); 
    } else {
        setTimeout(window.checkAndShowHallOfFame, 800);
    }
}

function saveDailyStateLocal() { localStorage.setItem('d2d_daily_state', JSON.stringify(localDailyState)); }
async function detectCountry() { if(userData.country !== "UN") return; try { const r = await fetch('https://ipapi.co/json/'); const d = await r.json(); if(d.country_code){ userData.country = d.country_code; saveGameData(); } } catch(e) {} }
window.closeDailyModal = function(){ const m = document.getElementById('daily-modal'); if(m) m.classList.remove('active'); };
function initDailyLevels() { if (todaysDailyLevels.length > 0) return; if (!ALL_LEVELS || ALL_LEVELS.length === 0) return; let d = new Date().getDate(); todaysDailyLevels = [ ALL_LEVELS[(d * 1) % ALL_LEVELS.length], ALL_LEVELS[(d * 2 + 1) % ALL_LEVELS.length], ALL_LEVELS[(d * 3 + 2) % ALL_LEVELS.length] ]; }
function updateCoinDisplay() { const el = document.getElementById('coin-display'); if(el) el.innerText = userData.coins; const b = document.getElementById('btn-remove-ads'); if(b) b.style.display = userData.isAdFree ? 'none' : 'flex'; }

function updateHomeUI() { 
    const miniName = document.getElementById('home-mini-name');
    const miniAvatar = document.getElementById('home-mini-avatar');
    if (miniName && miniAvatar) {
        miniName.innerText = userData.username || "Guest";
        if (userData.avatar) { miniAvatar.innerHTML = `<img src="${userData.avatar}" referrerpolicy="no-referrer">`; } 
        else { miniAvatar.innerHTML = (userData.username || "G").charAt(0).toUpperCase(); }
    }
    const classicSub = document.getElementById('home-classic-sub'); 
    if (classicSub) {
        if (userData.currentLevel > 1) { classicSub.innerText = "Level " + userData.currentLevel; } 
        else { classicSub.innerText = "Start Journey"; }
    }
    const dailyBadge = document.getElementById('home-daily-badge'); 
    const dailyTimerText = document.getElementById('home-daily-timer');
    if(dailyBadge && dailyTimerText) {
        const rem = localDailyState.completed.filter(c => !c).length; 
        if (rem > 0) { dailyBadge.innerText = rem; dailyBadge.style.display = 'inline-block'; } else { dailyBadge.style.display = 'none'; }
        if (rem === 0) { dailyTimerText.innerText = "All Completed!"; stopHomeTimer(); } 
        else { startHomeTimer(); }
    }
}

let __inGameScrollLocked = false;
function lockInGameScroll(locked){
  const html = document.documentElement;
  if(locked){
    if(__inGameScrollLocked) return;
    __inGameScrollLocked = true;
    html.classList.add('in-game'); document.body.classList.add('in-game');
    document.addEventListener('touchmove', preventInGameTouchMove, { passive: false });
    document.addEventListener('wheel', preventInGameWheel, { passive: false });
  }else{
    if(!__inGameScrollLocked) return;
    __inGameScrollLocked = false;
    html.classList.remove('in-game'); document.body.classList.remove('in-game');
    document.removeEventListener('touchmove', preventInGameTouchMove, { passive: false });
    document.removeEventListener('wheel', preventInGameWheel, { passive: false });
  }
}
function preventInGameTouchMove(e){ if(document.body.classList.contains('in-game')) { const gc = document.getElementById('game-container'); if(gc && (e.target === gc || gc.contains(e.target))) e.preventDefault(); } }
function preventInGameWheel(e){ if(document.body.classList.contains('in-game')) { const gc = document.getElementById('game-container'); if(gc && (e.target === gc || gc.contains(e.target))) e.preventDefault(); } }

function switchView(id) { 
    if (document.body) document.body.dataset.view = id;
    document.querySelectorAll('.view-section').forEach(e => e.classList.remove('active')); 
    const target = document.getElementById(id); 
    if(target) target.classList.add('active');
    lockInGameScroll(id === 'view-game'); 
    const nav = document.querySelector('.bottom-nav'); 
    if(nav) nav.style.display = (id === 'view-game') ? 'none' : 'flex'; 

    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    let activeNavId = null;
    if (id === 'view-home') activeNavId = 'nav-home';
    if (id === 'view-leaderboard') activeNavId = 'nav-rank';
    if (id === 'view-setting') activeNavId = 'nav-setting';
    if (id === 'view-level-select') activeNavId = 'nav-levels';
    if (id === 'view-profile') activeNavId = 'nav-profile';
    if (activeNavId) { const activeBtn = document.getElementById(activeNavId); if (activeBtn) activeBtn.classList.add('active'); }

    const hud = document.getElementById('hud-top'); 
    if(hud) hud.style.display = 'flex';

    const backBtn = document.getElementById('btn-back-hud');
    if (backBtn) {
      backBtn.style.display = (id === 'view-home') ? 'none' : 'inline-flex';
      backBtn.style.pointerEvents = (id === 'view-home') ? 'none' : 'auto';
    }
    if (id === 'view-home') { updateHomeUI(); startHomeTimer(); } else { stopHomeTimer(); }
}

const I18N = {
  zh: {
    nav_profile: "档案", nav_rank: "排名", nav_home: "主页", nav_levels: "关卡", nav_setting: "设置",
    setting_title: "系统设置", setting_lang: "语言", setting_sfx: "音效 (SFX)", setting_bgm: "背景音乐 (BGM)", setting_vibration: "触感震动", setting_colorblind: "色盲辅助",
    rank_title: "全球排名", levels_title: "选择关卡", profile_title: "玩家档案",
    home_classic: "经典模式", home_daily: "每日挑战", profile_medals_title: "每日勋章", profile_account_title: "账号",
    ui_ready: "准备", ui_free: "免费", ui_sale: "特惠", ui_shop: "商店", ui_back: "返回",
    rank_col_player: "玩家", rank_col_level: "关卡"
  },
  en: {
    nav_profile: "Profile", nav_rank: "Rank", nav_home: "Home", nav_levels: "Levels", nav_setting: "Setting",
    setting_title: "Settings", setting_lang: "Language", setting_sfx: "SFX", setting_bgm: "BGM", setting_vibration: "Haptics", setting_colorblind: "Color Assist",
    rank_title: "Leaderboard", levels_title: "Select Level", profile_title: "Profile",
    home_classic: "Classic Mode", home_daily: "Daily Challenge", profile_medals_title: "Daily Medals", profile_account_title: "Account",
    ui_ready: "READY", ui_free: "FREE", ui_sale: "SALE", ui_shop: "Shop", ui_back: "Back",
    rank_col_player: "PLAYER", rank_col_level: "LEVEL"
  }
};

function getLang() { return localStorage.getItem('d2d_lang') || 'en'; }
window.t = function(key) { const lang = getLang(); const dict = I18N[lang] || I18N.en; return dict[key] || (I18N.en[key] || key); };
window.setLanguage = function(lang) { localStorage.setItem('d2d_lang', lang); applyI18n(); };
function applyI18n() {
  const lang = getLang(); const dict = I18N[lang] || I18N.zh; document.documentElement.lang = (lang === 'en') ? 'en' : 'zh-CN';
  document.querySelectorAll('[data-i18n]').forEach(el => { const key = el.getAttribute('data-i18n'); if (dict[key]) el.textContent = dict[key]; });
}
document.addEventListener('DOMContentLoaded', () => { applyI18n(); });

let homeTimerInterval = null;
function startHomeTimer() {
    const rem = localDailyState.completed.filter(c => !c).length; if (rem === 0) return; if (homeTimerInterval) return;
    const timerEl = document.getElementById('home-daily-timer'); if (!timerEl) return;
    const update = () => {
        const now = new Date(); const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); const diff = tomorrow - now;
        if (diff <= 0) { window.location.reload(); return; }
        const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const s = Math.floor((diff % (1000 * 60)) / 1000);
        timerEl.innerText = `Resets in ${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
    };
    update(); homeTimerInterval = setInterval(update, 1000);
}
function stopHomeTimer() { if (homeTimerInterval) { clearInterval(homeTimerInterval); homeTimerInterval = null; } }

window.goToLevelSelect = function() { 
    if (!ALL_LEVELS || ALL_LEVELS.length === 0) { 
        if(window.window_levels && window.window_levels.length > 0) ALL_LEVELS = window.window_levels; 
        else { alert("Loading..."); return; } 
    } 
    resumeAudioContext(); 
    const maxLevel = ALL_LEVELS.length;
    let safeLevel = Math.min(userData.currentLevel, maxLevel);
    if (safeLevel < 1) safeLevel = 1;
    currentPage = Math.ceil(safeLevel / LEVELS_PER_PAGE); 
    if (currentPage < 1) currentPage = 1; 
    renderLevelGrid(); 
    switchView('view-level-select'); 
};

function renderLevelGrid() { 
    const grid = document.getElementById('level-grid'); 
    if(!grid) return; grid.innerHTML = ""; 
    const start = (currentPage - 1) * LEVELS_PER_PAGE + 1; 
    const end = Math.min(start + LEVELS_PER_PAGE - 1, ALL_LEVELS.length); 
    document.getElementById('page-indicator').innerText = `PAGE ${currentPage}`; 
    for (let i = start; i <= end; i++) { 
        const btn = document.createElement('div'); btn.className = 'level-btn'; btn.innerText = i; 
        if (i > userData.currentLevel) { btn.classList.add('locked'); btn.innerText = "🔒"; } 
        else { 
            if (i === userData.currentLevel) btn.classList.add('current'); else btn.classList.add('passed'); 
            btn.onclick = () => startMainLevel(i); 
        }
        grid.appendChild(btn); 
    } 
}

function changePage(d) { 
    const max = Math.ceil(ALL_LEVELS.length / LEVELS_PER_PAGE); 
    currentPage += d; 
    if(currentPage < 1) currentPage = 1; if(currentPage > max) currentPage = max; 
    renderLevelGrid(); 
}
window.backToHome = function() { updateHomeUI(); switchView('view-home'); };

window.backToMenu = function() { 
    if(document.getElementById('view-game').classList.contains('active')) { 
        if(isPvpMode && !isLevelCompleted) {
            window.showSysDialog("SURRENDER?", "Are you sure you want to surrender?\nYou will lose this match and your 100 🪙 entry fee.", "Surrender", function() { losePvpMatch(); }, "Cancel", null);
            return; 
        }
        if(isPvpMode) switchView('view-home'); else if(isDailyMode) goToDailyChallenge(); else goToLevelSelect(); 
    } else { switchView('view-home'); }
};

window.onMainBtnClick = function() { goToLevelSelect(); };
function startDailyCountdown() {
    var update = function(){
        var d = new Date(); var t = d.getDate()+1; var dif = new Date(d.getFullYear(),d.getMonth(),t).getTime() - d.getTime();
        var h = Math.floor((dif % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)); var m = Math.floor((dif % (1000 * 60 * 60)) / (1000 * 60)); var s = Math.floor((dif % (1000 * 60)) / 1000);
        const el = document.getElementById('daily-countdown-timer'); if(el) el.innerText = `${(h<10?'0':'')+h}:${(m<10?'0':'')+m}:${(s<10?'0':'')+s}`;
    }; update(); dailyCountdownInterval = setInterval(update,1000);
}

window.goToDailyChallenge = function() { if((!ALL_LEVELS || ALL_LEVELS.length === 0) && window.window_levels) ALL_LEVELS = window.window_levels; initDailyLevels(); resumeAudioContext(); loadDailyStateLocal(); switchView('view-daily'); startDailyCountdown(); updateDailyUI(); };

function updateDailyUI() { 
    let t = 0; let allDone = true; let nextPlayable = 0;
    for(let i=0; i<3; i++) { if(!localDailyState.completed[i]) { nextPlayable = i; break; } }
    const timeLogContainer = document.getElementById('daily-time-log'); if(timeLogContainer) timeLogContainer.innerHTML = '';

    for(let i=0; i<3; i++) { 
        const btn = document.getElementById(`daily-btn-${i}`); if(!btn) continue;
        btn.className = 'level-btn'; btn.removeAttribute('style'); btn.onclick = null;

        if(localDailyState.completed[i]) {
            btn.classList.add('passed'); btn.innerHTML = "✔"; 
            const levelMs = (localDailyState.times[i] || 0);
            t += levelMs;
            
            if(timeLogContainer) {
                const row = document.createElement('div');
                row.style.cssText = "display: flex; justify-content: space-between; width: 240px; padding: 14px 20px; background: rgba(255,255,255,0.05); border-radius: 12px; font-weight: 800; color: var(--text-main); font-size: 16px; margin-bottom: 8px;";
                row.innerHTML = `<span style="color: var(--text-muted);">LEVEL ${i+1}</span><span style="color: var(--accent-primary); font-family: monospace;">${window.formatTimeHms(levelMs)}</span>`;
                timeLogContainer.appendChild(row);
            }
        } else {
            allDone = false;
            const playable = (i===0) || localDailyState.completed[i-1];
            if(playable) {
                if(i === nextPlayable) btn.classList.add('current');
                btn.innerText = (i+1).toString(); btn.onclick = () => startDailyLevel(i);
            } else { btn.classList.add('locked'); btn.innerText = "🔒"; }
        }
    }
    
    const totalEl = document.getElementById('daily-total-timer'); 
    if(totalEl) totalEl.innerText = window.formatTimeHms(t);
    const bottomSec = document.getElementById('daily-bottom-section'); if(bottomSec) bottomSec.style.display = allDone ? 'flex' : 'none';
}

window.startDailyLevel = function(i) { if(localDailyState.completed[i]) return; if(!todaysDailyLevels || todaysDailyLevels.length === 0) { if(ALL_LEVELS.length > 0) initDailyLevels(); else return; } resumeAudioContext(); if(userData.settings.music) { stopBackgroundMusic(); playBackgroundMusic(); } isDailyMode = true; isPvpMode = false; currentLevelIndex = -1; window.currentDailyIndex = i; loadLevelFromData(todaysDailyLevels[i]); document.getElementById('level-title').innerText = `DAILY ${i+1}/3`; };
function startMainLevel(n) { if((!ALL_LEVELS || ALL_LEVELS.length === 0) && window.window_levels) ALL_LEVELS = window.window_levels; resumeAudioContext(); if(userData.settings.music) { stopBackgroundMusic(); playBackgroundMusic(); } isDailyMode = false; isPvpMode = false; jumpToLevel(n); }
function jumpToLevel(n) { if(n < 1) n = 1; if(n > ALL_LEVELS.length) n = ALL_LEVELS.length; currentLevelIndex = n - 1; if(!isDailyMode && !isPvpMode) { if(n > userData.currentLevel) { userData.currentLevel = n; saveGameData(); } document.getElementById('level-title').innerText = `LEVEL ${n}`; } loadLevelFromData(ALL_LEVELS[currentLevelIndex]); }

window.startPvpMatch = async function() {
    if (window.isPvpMatchingNow) return;
    
    if (!userData.pvp) userData.pvp = { wins: 0, losses: 0 };
    if (userData.coins < 100) {
        window.showSysDialog("INSUFFICIENT COINS", "You need at least 100 🪙 to enter the PVP Arena.", "OK", null, "Watch Ad 📺", function() { watchAdForCoins(); });
        return;
    }
    if (!ALL_LEVELS || ALL_LEVELS.length === 0) return;
    resumeAudioContext();

    const modal = document.getElementById('pvp-matching-modal');
    if(!modal) return;

    window.isPvpMatchingNow = true;
    userData.coins -= 100; updateCoinDisplay(); saveGameData();

    document.getElementById('pvp-match-title').innerText = "🔍 SEARCHING...";
    document.getElementById('pvp-match-title').style.color = "var(--text-muted)";
    document.getElementById('pvp-match-title').style.textShadow = "none";
    
    document.getElementById('vs-emblem').className = "pvp-center-vs searching";
    document.querySelector('.vs-right')?.classList.remove('found');
    document.getElementById('opp-searching-ui').style.display = "flex";
    document.getElementById('opp-found-ui').style.display = "none";
    
    const myName = userData.username || "Guest";
    document.getElementById('pvp-my-name').innerText = myName;
    const myAvatarEl = document.getElementById('pvp-my-avatar');
    if (myAvatarEl) { 
        if (userData.avatar) myAvatarEl.innerHTML = `<img src="${userData.avatar}" referrerpolicy="no-referrer" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`; 
        else myAvatarEl.innerHTML = myName.charAt(0).toUpperCase(); 
    }

    let myLv = Math.max(0, (userData.currentLevel || 1) - 1);
    let myPvp = userData.pvp || { wins: 0, losses: 0 };
    let myTotal = myPvp.wins + myPvp.losses;
    let myRate = myTotal > 0 ? Math.round((myPvp.wins / myTotal) * 100) : 0;
    let myM = userData.medals || { gold: 0, silver: 0, bronze: 0 };
    const myRateNum = parseFloat(myRate) || 0;

    document.getElementById('vs-my-lv').innerText = myLv;
    document.getElementById('vs-my-w').innerText = myPvp.wins;
    document.getElementById('vs-my-l').innerText = myPvp.losses;
    document.getElementById('vs-my-rate-ring')?.style.setProperty('--rate', myRateNum);
    document.getElementById('vs-my-rate').textContent = `${myRateNum}%`;
    
    let myRateBar = document.getElementById('vs-my-rate-bar');
    if(myRateBar) { myRateBar.style.width = '0%'; setTimeout(() => myRateBar.style.width = myRate + '%', 100); }

    document.getElementById('vs-my-g').innerText = myM.gold || 0;
    document.getElementById('vs-my-s').innerText = myM.silver || 0;
    document.getElementById('vs-my-b').innerText = myM.bronze || 0;

    let myFlag = userData.country || "UN"; 
    let myFlagImg = document.getElementById('vs-my-flag');
    if (myFlagImg) myFlagImg.src = `https://flagpedia.net/data/flags/h80/${myFlag.toLowerCase()}.png`;

    document.getElementById('pvp-stage-combined').classList.add('active');
    modal.classList.add('active'); 

    let startIndex = Math.min(10, ALL_LEVELS.length - 1);
    let randomLevelIndex = startIndex + Math.floor(Math.random() * (ALL_LEVELS.length - startIndex));
    let level = ALL_LEVELS[randomLevelIndex];

    let w = level.width || level.size || 5; let h = level.height || level.size || 5; let area = w * h;
    let baseTimeSec = area <= 25 ? 45 : area <= 36 ? 90 : area <= 64 ? 180 : area <= 100 ? 300 : 480;
    let variance = Math.floor(Math.random() * (baseTimeSec * 0.4)) - (baseTimeSec * 0.2);
    pvpTargetTime = (baseTimeSec + variance) * 1000;
    let matchStartTime = Date.now();

    let opponents = [];
    try {
        if (window.fetchLeaderboardData) {
            let realUsers = await window.fetchLeaderboardData('main');
            if (realUsers && realUsers.length > 0) opponents = realUsers.filter(u => !u.isMe);
        }
    } catch(e) {}

    if (opponents.length === 0) opponents = [{ name: "Bot_Server", flag: "un", avatar: null, lv: 5, pvp: {wins:5, losses:2} }];
    pvpOpponent = opponents[Math.floor(Math.random() * opponents.length)];
    pvpOpponent.name = pvpOpponent.name || pvpOpponent.username || "Unknown";

    let elapsed = Date.now() - matchStartTime;
    let remainingWait = Math.max(2000, 2500 - elapsed); 

    setTimeout(() => {
        playSound('connect');
        document.getElementById('pvp-match-title').innerText = "⚔️ MATCH FOUND!";
        document.getElementById('pvp-match-title').style.color = "var(--danger)";
        document.getElementById('pvp-match-title').style.textShadow = "0 0 15px rgba(239, 68, 68, 0.4)";
        
        document.getElementById('opp-searching-ui').style.display = "none";
        document.getElementById('opp-found-ui').style.display = "block";
        document.getElementById('vs-emblem').className = "pvp-center-vs found";
        document.querySelector('.vs-right')?.classList.add('found');

        const oppAvatarEl = document.getElementById('pvp-opp-avatar');
        if (oppAvatarEl) { 
            if (pvpOpponent.avatar) oppAvatarEl.innerHTML = `<img src="${pvpOpponent.avatar}" referrerpolicy="no-referrer" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`; 
            else oppAvatarEl.innerHTML = pvpOpponent.name.charAt(0).toUpperCase(); 
        }
        document.getElementById('pvp-opp-name').innerText = pvpOpponent.name;
        
        let oppLv = Math.max(0, (pvpOpponent.lv || Math.floor(Math.random()*15)+5) - 1);
        let oppPvp = pvpOpponent.pvp || { wins: Math.floor(Math.random()*20), losses: Math.floor(Math.random()*10) };
        let oppTotal = oppPvp.wins + oppPvp.losses;
        let oppRate = oppTotal > 0 ? Math.round((oppPvp.wins / oppTotal) * 100) : 0;
        const oppRateNum = parseFloat(oppRate) || 0;

        document.getElementById('vs-opp-lv').innerText = oppLv;
        document.getElementById('vs-opp-w').innerText = oppPvp.wins;
        document.getElementById('vs-opp-l').innerText = oppPvp.losses;
        /*document.getElementById('vs-opp-rate').innerText = oppRate + '%';*/
        document.getElementById('vs-opp-rate-ring')?.style.setProperty('--rate', oppRateNum);
        document.getElementById('vs-opp-rate').textContent = `${oppRateNum}%`;
        
        let oppRateBar = document.getElementById('vs-opp-rate-bar');
        if(oppRateBar) { oppRateBar.style.width = '0%'; setTimeout(() => oppRateBar.style.width = oppRate + '%', 100); }

        document.getElementById('vs-opp-g').innerText = pvpOpponent.gold || 0;
        document.getElementById('vs-opp-s').innerText = pvpOpponent.silver || 0;
        document.getElementById('vs-opp-b').innerText = pvpOpponent.bronze || 0;

        let oppFlag = pvpOpponent.flag || pvpOpponent.country || "UN";
        let oppFlagImg = document.getElementById('vs-opp-flag');
        if (oppFlagImg) oppFlagImg.src = `https://flagpedia.net/data/flags/h80/${oppFlag.toLowerCase()}.png`;

        setTimeout(() => {
            isPvpMode = true; isDailyMode = false; currentLevelIndex = randomLevelIndex;
            if(userData.settings.music) { stopBackgroundMusic(); playBackgroundMusic(); }
            if(window.playCinematicSwoosh) window.playCinematicSwoosh(); 
            
            loadLevelFromDataPvp(level); 

            let gameView = document.getElementById('view-game');
            modal.style.animation = "modalZoomOut 0.6s cubic-bezier(0.55, 0.085, 0.68, 0.53) forwards";
            document.getElementById('pvp-stage-combined').style.animation = "modalZoomOut 0.6s cubic-bezier(0.55, 0.085, 0.68, 0.53) forwards";
            if (gameView) gameView.style.animation = "gameZoomIn 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards";
            
            setTimeout(() => {
                modal.classList.remove('active');
                document.getElementById('pvp-stage-combined').classList.remove('active');
                modal.style.animation = '';
                document.getElementById('pvp-stage-combined').style.animation = '';
                if (gameView) gameView.style.animation = '';
                window.isPvpMatchingNow = false;
                document.querySelector('.vs-right')?.classList.remove('found');
                document.getElementById('vs-emblem').className = "pvp-center-vs";
            }, 600); 

        }, 3500); 

    }, remainingWait);
};

function setProfileStyleRing(progressEl, valueEl, percent, color) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const circumference = 264;
  const offset = circumference * (1 - p / 100);

  if (progressEl) {
    progressEl.style.strokeDasharray = String(circumference);
    progressEl.style.strokeDashoffset = String(offset);
    progressEl.style.stroke = color;
    progressEl.style.opacity = '1';
  }

  if (valueEl) {
    valueEl.textContent = `${p}%`;
    valueEl.style.color = color;
  }
}

function setVsRing(el, percent) {
  if (!el) return;
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const circumference = 264; // r=42
  const offset = circumference * (1 - p / 100);
  el.style.strokeDashoffset = offset;
}

window.loadLevelFromDataPvp = function(data){
    isPvpMode = true; isDailyMode = false;
    loadLevelFromData(data); 
    
    if(gameTimerInterval) { clearInterval(gameTimerInterval); gameTimerInterval = null; }
    const t = document.getElementById('game-timer'); if(t) t.innerText = "00:00"; 
    
    setTimeout(() => {
        const title = document.getElementById('level-title'); if (title) title.innerText = `VS ${pvpOpponent.name}`;
        const statusEl = document.getElementById('status'); if (statusEl) { statusEl.innerText = `READY!`; statusEl.style.color = 'var(--danger)'; }
    }, 50);
    
    const overlay = document.getElementById('game-countdown-overlay');
    const numberEl = document.getElementById('countdown-number');
    if (overlay && numberEl) {
        overlay.classList.add('active'); 
        numberEl.innerText = '';         
    }
    
    setTimeout(() => {
        window.startInGameCountdown();
    }, 600);
}

window.startInGameCountdown = function() {
    const overlay = document.getElementById('game-countdown-overlay');
    const numberEl = document.getElementById('countdown-number');
    
    if (!overlay || !numberEl) { 
        levelStartTime = Date.now(); 
        startTimer(); 
        return; 
    }

    overlay.classList.add('active');
    let count = 3; 
    
    numberEl.innerText = count;
    numberEl.style.animation = 'none'; 
    void numberEl.offsetWidth; 
    numberEl.style.animation = 'countPop 1s ease';
    playSound('hit');

    const interval = setInterval(() => {
        count--;
        if (count === 0) {
            playSound('win'); 
            clearInterval(interval); 
            overlay.classList.remove('active'); 
            
            levelStartTime = Date.now(); 
            startTimer(); 
            
            const statusEl = document.getElementById('status'); 
            if (statusEl) { statusEl.innerText = `RACING...`; statusEl.style.color = 'var(--accent-amber)'; }
        } else {
            playSound('hit'); 
            numberEl.innerText = count; 
            numberEl.style.animation = 'none'; 
            void numberEl.offsetWidth; 
            numberEl.style.animation = 'countPop 1s ease';
        }
    }, 1000);
}

function loadLevelFromData(data) { 
    if(!data) return; 
    switchView('view-game');
    setTimeout(resizeCanvas, 0); particles=[]; isLevelCompleted=false; hintedPathIds = []; 
    
    const stEl = document.getElementById('status'); if (stEl) { stEl.innerText = t('ui_ready'); stEl.style.color = "var(--text-muted)"; }
    const wm = document.getElementById('win-modal'); if(wm) wm.classList.remove('active');
    const ov = document.getElementById('overlay'); if(ov) ov.style.opacity = 0; 
    let maxX = 0; let maxY = 0;
    if(data.stones) { data.stones.forEach(s => { if(s.x > maxX) maxX = s.x; if(s.y > maxY) maxY = s.y; }); }
    if(data.paths) { data.paths.forEach(p => { if(p.p1.x > maxX) maxX = p.p1.x; if(p.p1.y > maxY) maxY = p.p1.y; if(p.p2.x > maxX) maxX = p.p2.x; if(p.p2.y > maxY) maxY = p.p2.y; }); }
    let definedW = data.width || data.size; let definedH = data.height || data.size; 
    GRID_W = (definedW > maxX + 2) ? (maxX + 1) : definedW; GRID_H = (definedH > maxY + 2) ? (maxY + 1) : definedH; 
    resizeCanvas(); 
    stoneLocations = data.stones||[]; constraints = data.constraints||[]; bridgeLocations = data.bridges||[];
    levelData = []; paths = {}; 
    if(data.paths) data.paths.forEach(p=>{ let cIdx = p.colorIndex || 0; let c = PRO_COLORS[cIdx % PRO_COLORS.length] || '#FFF'; levelData.push({ id:p.id, color:c, p1:p.p1, p2:p.p2, solution:p.solution || [] }); paths[p.id]=[]; }); 
    startTimer(); 
}

function startTimer() { 
    if(gameTimerInterval) clearInterval(gameTimerInterval); 
    const t = document.getElementById('game-timer'); if(t) t.innerText = "00:00"; 
    levelStartTime = Date.now(); 
    gameTimerInterval = setInterval(() => { 
        if(!isLevelCompleted) { 
            const e = Date.now() - levelStartTime; 
            if(t) { t.innerText = formatTime(e); t.style.color = ''; }
            if (isPvpMode && e >= pvpTargetTime) losePvpMatch(); 
        } 
    }, 1000); 
}

function losePvpMatch() {
    isLevelCompleted = true; clearInterval(gameTimerInterval);
    if (!userData.pvp) userData.pvp = { wins: 0, losses: 0 };
    userData.pvp.losses += 1; saveGameData(); playSound('hit');
    const statusEl = document.getElementById('status'); if (statusEl) { statusEl.innerText = "TIME'S UP!"; statusEl.style.color = 'var(--danger)'; }
    setTimeout(() => { showPvpResultModal(false); }, 500);
}

window.playCinematicSwoosh = function() {
    try {
        if (!window.audioCtx) window.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (window.audioCtx.state === 'suspended') window.audioCtx.resume();
        const bufferSize = window.audioCtx.sampleRate * 0.8; 
        const buffer = window.audioCtx.createBuffer(1, bufferSize, window.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) { data[i] = Math.random() * 2 - 1; }
        const noise = window.audioCtx.createBufferSource(); noise.buffer = buffer;
        const filter = window.audioCtx.createBiquadFilter(); filter.type = 'lowpass';
        filter.frequency.setValueAtTime(100, window.audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(3000, window.audioCtx.currentTime + 0.3);
        filter.frequency.exponentialRampToValueAtTime(100, window.audioCtx.currentTime + 0.8);
        const gain = window.audioCtx.createGain();
        gain.gain.setValueAtTime(0, window.audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.4, window.audioCtx.currentTime + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.01, window.audioCtx.currentTime + 0.8);
        noise.connect(filter); filter.connect(gain); gain.connect(window.audioCtx.destination);
        noise.start();
    } catch(e) { console.log("Swoosh error", e); }
};

function formatTime(ms) { let s=Math.floor(ms/1000); return `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`; }
window.formatTimeHms = function(ms) {
    if (!ms || isNaN(ms)) return "00:00.000";
    let msec = Math.floor(ms % 1000);
    let totalSeconds = Math.floor(ms / 1000);
    let minutes = Math.floor(totalSeconds / 60);
    let seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${msec.toString().padStart(3, '0')}`;
};

window.resetCurrentLevel = function() { 
    if(isDailyMode && localDailyState.completed[window.currentDailyIndex]) { alert("Completed!"); return; } 
    const t = document.getElementById('game-timer'); if(t) t.innerText = "00:00"; 
    particles=[]; isLevelCompleted=false; 
    const stEl = document.getElementById('status'); if(stEl) { stEl.innerText="RESTART"; stEl.style.color="var(--text-muted)"; }
    const ov2=document.getElementById('overlay'); if(ov2) ov2.style.opacity=0; 
    paths={}; levelData.forEach(p=>paths[p.id]=[]); startTimer(); 
};

window.nextLevel = function() {
    const wm2=document.getElementById('win-modal'); if (wm2) wm2.classList.remove('active');
    if (isDailyMode) { window.goToDailyChallenge(); return; }
    const nextN = (currentLevelIndex || 0) + 2;
    if (nextN <= ALL_LEVELS.length) jumpToLevel(nextN); else { alert("Completed!"); window.goToLevelSelect(); }
};

function showWinFeedbackAndAutoAdvance(ms=650) {
    const statusEl = document.getElementById('status'); if (statusEl) { statusEl.innerText = window.t ? window.t('completed') : 'COMPLETED'; statusEl.style.color = 'var(--accent-primary)'; }
    setTimeout(() => { try { window.nextLevel(); } catch(e) { console.error(e); } }, ms);
}

function checkWin() {
    if(isLevelCompleted) return;
    if(!levelData || levelData.length === 0) return;
    let f = countFilled(), a = (GRID_W*GRID_H)-stoneLocations.length;
    let allConnected = levelData.every(p=>isPathComplete(p.id));

    if(allConnected && f>=a) {
        isLevelCompleted = true; clearInterval(gameTimerInterval); const time = Date.now() - levelStartTime; playSound('win'); userData.totalPlayTime += time;
        let isFirstClear = false; 
        
        if(isDailyMode) {
            const i = window.currentDailyIndex; localDailyState.completed[i] = true; localDailyState.times[i] = time; saveDailyStateLocal();
            if(localDailyState.completed.every(c=>c) && !localDailyState.rewardClaimed) { localDailyState.rewardClaimed = true; saveDailyStateLocal(); saveGameData(); }
            isFirstClear = true; 
        } else if (isPvpMode) {
            if (!userData.pvp) userData.pvp = { wins: 0, losses: 0 };
            userData.pvp.wins += 1; userData.coins += 200; updateCoinDisplay(); saveGameData();
            const lt = document.getElementById('level-time'); if(lt) lt.innerText = formatTime(time);
            setTimeout(()=>{ showPvpResultModal(true, time); }, 450);
            return; 
        } else {
            const playingLevel = (currentLevelIndex || 0) + 1;
            if(playingLevel >= userData.currentLevel) {
                userData.currentLevel = playingLevel + 1;
                isFirstClear = true; 
            }
        }
        saveGameData();
        const lt = document.getElementById('level-time'); if(lt) lt.innerText = formatTime(time);
        setTimeout(() => { showWinModal(time, isFirstClear); }, 450);

    } else if (allConnected && f < a) {
        const stEl = document.getElementById('status'); 
        if (stEl) { stEl.innerText = "FILL ALL SPACES!"; stEl.style.color = "var(--accent-amber)"; }
        
        if (!window.__fillWarningShown) {
            window.__fillWarningShown = true;
            playSound('hit');
            window.showSysDialog(
                "ALMOST THERE", 
                "All colors are connected, but you must fill EVERY empty space on the board to clear the level!", 
                "Got it", 
                null
            );
        }
    } else {
        window.__fillWarningShown = false;
        const stEl = document.getElementById('status');
        if (stEl && stEl.innerText === "FILL ALL SPACES!") {
            stEl.innerText = isPvpMode ? "RACING..." : (window.t ? window.t('ui_ready') : 'READY');
            stEl.style.color = "var(--text-muted)";
        }
    }
}

function draw() { 
    if (!Number.isFinite(GRID_W) || !Number.isFinite(GRID_H) || !Number.isFinite(CELL_SIZE) || GRID_W<=0 || GRID_H<=0 || CELL_SIZE<=0) return;
    const w = GRID_W * CELL_SIZE; const h = GRID_H * CELL_SIZE;
    
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(255, 255, 255, 0.2)'; ctx.lineWidth=1; ctx.shadowBlur=0; ctx.beginPath(); 
    for(let i=0; i<=GRID_W; i++) { let p=i*CELL_SIZE; ctx.moveTo(p,0); ctx.lineTo(p,GRID_H*CELL_SIZE); } 
    for(let i=0; i<=GRID_H; i++) { let p=i*CELL_SIZE; ctx.moveTo(0,p); ctx.lineTo(GRID_W*CELL_SIZE,p); } 
    ctx.stroke(); 

    if (bridgeLocations && bridgeLocations.length > 0) {
        bridgeLocations.forEach(b => {
            let s = CELL_SIZE; let cx = b.x * s + s / 2; let cy = b.y * s + s / 2; let pad = s * 0.28; 
            ctx.fillStyle = '#050A14'; ctx.fillRect(cx - pad, cy - pad, pad * 2, pad * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'; ctx.beginPath(); ctx.roundRect(cx - pad, cy - pad, pad * 2, pad * 2, s * 0.08); ctx.fill();
        });
    }

    stoneLocations.forEach(st => {
        let x = st.x * CELL_SIZE, y = st.y * CELL_SIZE, s = CELL_SIZE; const pad = s * 0.12; const r = s * 0.12;
        ctx.save(); ctx.beginPath();
        const rx = x + pad, ry = y + pad, rw = s - pad * 2, rh = s - pad * 2;
        ctx.moveTo(rx + r, ry); ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, r); ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, r); ctx.arcTo(rx, ry + rh, rx, ry, r); ctx.arcTo(rx, ry, rx + rw, ry, r); ctx.closePath();
        ctx.fillStyle = 'rgba(245, 158, 11, 0.10)'; ctx.fill(); ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)'; ctx.lineWidth = Math.max(2, s * 0.05); ctx.stroke();
        ctx.clip(); ctx.beginPath(); ctx.strokeStyle = 'rgba(245, 158, 11, 0.3)'; ctx.lineWidth = Math.max(3, s * 0.12);
        for(let i = -s; i < s * 2; i += s * 0.3) { ctx.moveTo(rx + i, ry - s); ctx.lineTo(rx + i - s, ry + rh + s); }
        ctx.stroke(); ctx.restore();
    }); 
    
    for(let idStr in paths) {
        let id=parseInt(idStr), p=paths[idStr], data=levelData.find(x=>x.id===id); if(!data || !p || p.length<1) continue;
        
        // 💥 关键魔法：判断这条线当前是否正在被手指压住（被警告）
        let isGhostCut = ghostCuts.some(cut => cut.id === idStr);
        
        let c = data.color || '#fff'; let isLocked = hintedPathIds.includes(id); let baseWidth = CELL_SIZE * LINE_WIDTH_RATIO;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';

        // 如果被压住，开启半透明和虚线特效！
        if (isGhostCut) {
            ctx.globalAlpha = 0.35;
            ctx.setLineDash([CELL_SIZE * 0.25, CELL_SIZE * 0.25]);
        } else {
            ctx.globalAlpha = 1.0;
            ctx.setLineDash([]);
        }

        ctx.beginPath(); ctx.strokeStyle = '#0B1220'; ctx.lineWidth = baseWidth + (CELL_SIZE * 0.18); ctx.shadowBlur = 0; 
        ctx.moveTo(p[0].x*CELL_SIZE+CELL_SIZE/2, p[0].y*CELL_SIZE+CELL_SIZE/2);
        for(let i=1; i<p.length; i++) ctx.lineTo(p[i].x*CELL_SIZE+CELL_SIZE/2, p[i].y*CELL_SIZE+CELL_SIZE/2); ctx.stroke();

        ctx.beginPath(); ctx.strokeStyle = c; ctx.lineWidth = baseWidth; ctx.shadowBlur = isLocked ? 20 : 8; ctx.shadowColor = c; 
        ctx.moveTo(p[0].x*CELL_SIZE+CELL_SIZE/2, p[0].y*CELL_SIZE+CELL_SIZE/2);
        for(let i=1; i<p.length; i++) ctx.lineTo(p[i].x*CELL_SIZE+CELL_SIZE/2, p[i].y*CELL_SIZE+CELL_SIZE/2); ctx.stroke();
        
        // 为了视觉清晰，被压住变成虚线时，去掉内发光效果
        if (!isGhostCut) {
            ctx.globalCompositeOperation = 'lighter'; ctx.beginPath(); ctx.strokeStyle = c; ctx.lineWidth = baseWidth * 0.45; ctx.globalAlpha = 0.5; ctx.shadowBlur = 0;
            ctx.moveTo(p[0].x*CELL_SIZE+CELL_SIZE/2, p[0].y*CELL_SIZE+CELL_SIZE/2);
            for(let i=1; i<p.length; i++) ctx.lineTo(p[i].x*CELL_SIZE+CELL_SIZE/2, p[i].y*CELL_SIZE+CELL_SIZE/2); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1.0; 
        }
        
        // 恢复默认画笔，防止污染下一条线
        ctx.globalAlpha = 1.0;
        ctx.setLineDash([]);
    } 

    if (bridgeLocations && bridgeLocations.length > 0) {
        bridgeLocations.forEach(b => {
            let s = CELL_SIZE; let cx = b.x * s + s / 2; let cy = b.y * s + s / 2; let len = s * 0.42; let gap = s * 0.14; 
            ctx.shadowBlur = 6; ctx.shadowColor = 'rgba(0, 0, 0, 0.8)'; ctx.lineCap = 'round';
            ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2, s * 0.06); ctx.beginPath();
            ctx.moveTo(cx - len, cy - gap); ctx.lineTo(cx + len, cy - gap); ctx.moveTo(cx - len, cy + gap); ctx.lineTo(cx + len, cy + gap);
            ctx.moveTo(cx - gap, cy - len); ctx.lineTo(cx - gap, cy + len); ctx.moveTo(cx + gap, cy - len); ctx.lineTo(cx + gap, cy + len); ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#F59E0B'; 
            [[-1,-1], [1,-1], [-1,1], [1,1]].forEach(pos => { ctx.beginPath(); ctx.arc(cx + pos[0]*gap, cy + pos[1]*gap, Math.max(1.5, s*0.04), 0, Math.PI*2); ctx.fill(); });
        });
    }
    drawGoldenWalls(); 
    levelData.forEach((p, index) => { let r = Math.sin(pulseTime*2)*1; let c = p.color || '#FFF'; let isLocked = hintedPathIds.includes(p.id); drawDot(p.p1, c, r, isLocked, userData.settings.colorblind, index); drawDot(p.p2, c, r, isLocked, userData.settings.colorblind, index); }); 
    ctx.globalCompositeOperation='lighter'; particles.forEach(p => { ctx.fillStyle=p.color; ctx.globalAlpha=p.life; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI*2); ctx.fill(); }); 
    ctx.globalAlpha=1; ctx.globalCompositeOperation='source-over'; 
}

function drawDot(p, c, rMod, isLocked, isColorblind, index) { if(!p || !c) return; let cx = p.x * CELL_SIZE + CELL_SIZE/2; let cy = p.y * CELL_SIZE + CELL_SIZE/2; let r = CELL_SIZE * DOT_RADIUS_RATIO + (rMod || 0); ctx.save(); ctx.fillStyle = c; ctx.shadowBlur = isLocked ? 20 : 15; ctx.shadowColor = c; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(cx - r*0.3, cy - r*0.3, r*0.25, 0, Math.PI*2); ctx.fill(); ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${Math.floor(CELL_SIZE * 0.5)}px Arial`; if (isColorblind) { let label = String.fromCharCode(65 + (index % 26)); ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#000000'; ctx.lineWidth = 3; ctx.strokeText(label, cx, cy); ctx.fillText(label, cx, cy); } else if (isLocked) { ctx.fillStyle = '#000'; ctx.font = `${Math.floor(CELL_SIZE * 0.4)}px Arial`; ctx.fillText('🔒', cx, cy); } ctx.restore(); }
function drawGoldenWalls() { ctx.lineCap='butt'; ctx.lineWidth=4; ctx.strokeStyle='#FFD700'; ctx.shadowColor='#FFD700'; ctx.shadowBlur=3; constraints.forEach(c => { let x=c.x*CELL_SIZE, y=c.y*CELL_SIZE, s=CELL_SIZE; ctx.beginPath(); if ((c.type==='h'||c.type==='bl'||c.type==='br')&&c.y>0) { ctx.moveTo(x,y); ctx.lineTo(x+s,y); } if ((c.type==='h'||c.type==='tl'||c.type==='tr')&&c.y<GRID_H-1) { ctx.moveTo(x,y+s); ctx.lineTo(x+s,y+s); } if ((c.type==='v'||c.type==='tr'||c.type==='br')&&c.x>0) { ctx.moveTo(x,y); ctx.lineTo(x,y+s); } if ((c.type==='v'||c.type==='tl'||c.type==='bl')&&c.x<GRID_W-1) { ctx.moveTo(x+s,y); ctx.lineTo(x+s,y+s); } ctx.stroke(); }); }
function spawnParticles(x, y, c) { for(let i=0; i<12; i++) { particles.push({ x: x * CELL_SIZE + CELL_SIZE/2, y: y * CELL_SIZE + CELL_SIZE/2, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, life: 1.0, color: c }); } }
function updateParticles() { for(let i = particles.length - 1; i >= 0; i--) { let p = particles[i]; p.x += p.vx; p.y += p.vy; p.life -= 0.05; if(p.life <= 0) particles.splice(i, 1); } }
function gameLoop() { pulseTime += 0.05; try { draw(); updateParticles(); } catch (e) { console.error(e); } finally { requestAnimationFrame(gameLoop); } }
function resizeCanvas() {
    const container = document.getElementById('game-container'); if (!container) return;
    const gw = (Number.isFinite(GRID_W) && GRID_W > 0) ? GRID_W : 10; const gh = (Number.isFinite(GRID_H) && GRID_H > 0) ? GRID_H : 10;
    GRID_W = gw; GRID_H = gh;
    const canvas = document.getElementById('gameCanvas'); if (!canvas) return;
    const ctxLocal = canvas.getContext('2d'); if (!ctxLocal) return;
    container.style.aspectRatio = `${gw} / ${gh}`; container.style.setProperty('--board-aspect', `${gw} / ${gh}`);
    const appShell = document.getElementById('app-shell'); const hud = document.getElementById('hud-top'); const nav = document.querySelector('.bottom-nav'); const titleEl = document.getElementById('level-title'); const timerEl = document.getElementById('game-timer'); const statusEl = document.getElementById('status'); const controlsEl = document.querySelector('#view-game .game-controls-bar');
    const shellW = (appShell ? appShell.getBoundingClientRect().width : window.innerWidth); const viewportH = window.innerHeight;
    const hudH = hud ? hud.getBoundingClientRect().height : 0; const navH = nav ? nav.getBoundingClientRect().height : 0; const titleH = titleEl ? titleEl.getBoundingClientRect().height : 0; const timerH = timerEl ? timerEl.getBoundingClientRect().height : 0; const statusH = statusEl ? statusEl.getBoundingClientRect().height : 0; const controlsH = controlsEl ? controlsEl.getBoundingClientRect().height : 0;
    const extra = 34; const availableH = Math.max(120, viewportH - (hudH + navH + titleH + timerH + statusH + controlsH + extra)); const maxW = Math.max(200, shellW - 32); const aspect = gw / gh;
    let boardW = Math.min(maxW, availableH * aspect); let boardH = boardW / aspect;
    if (boardH > availableH) { boardH = availableH; boardW = boardH * aspect; }
    container.style.width = `${Math.floor(boardW)}px`; container.style.height = `${Math.floor(boardH)}px`;
    const cellX = boardW / gw; const cellY = boardH / gh; CELL_SIZE = Math.max(6, Math.min(cellX, cellY));
    if (!Number.isFinite(CELL_SIZE)) CELL_SIZE = 24; if (CELL_SIZE > 56) CELL_SIZE = 56;
    const dpr = window.devicePixelRatio || 1; canvas.style.width = '100%'; canvas.style.height = '100%';
    const drawW = Math.round(gw * CELL_SIZE); const drawH = Math.round(gh * CELL_SIZE);
    canvas.width = Math.max(1, Math.round(drawW * dpr)); canvas.height = Math.max(1, Math.round(drawH * dpr));
    if (ctxLocal.setTransform) { ctxLocal.setTransform(1, 0, 0, 1, 0, 0); ctxLocal.setTransform(dpr, 0, 0, dpr, 0, 0); }
}

function getGridPos(e) {
    const r = canvas.getBoundingClientRect(); const x = e.touches ? e.touches[0].clientX : e.clientX; const y = e.touches ? e.touches[0].clientY : e.clientY;
    const gw = (Number.isFinite(GRID_W) && GRID_W > 0) ? GRID_W : 10; const gh = (Number.isFinite(GRID_H) && GRID_H > 0) ? GRID_H : 10;
    const cellX = r.width / gw; const cellY = r.height / gh;
    return { x: Math.floor((x - r.left) / cellX), y: Math.floor((y - r.top) / cellY) };
}
function isValidPos(p) { return p.x >= 0 && p.x < GRID_W && p.y >= 0 && p.y < GRID_H; }
function isSame(a,b) { return a.x===b.x&&a.y===b.y; }
function isPathComplete(id) { let p=levelData.find(x=>x.id===id), path=paths[id]; if(path.length<2)return false; let h=path[0], t=path[path.length-1]; return (isSame(h,p.p1)&&isSame(t,p.p2))||(isSame(h,p.p2)&&isSame(t,p.p1)); }
function countFilled() { let c=0; for(let y=0;y<GRID_H;y++)for(let x=0;x<GRID_W;x++){let f=false;for(let id in paths)if(paths[id].some(p=>p.x===x&&p.y===y)){f=true;break;}if(f)c++;} return c; }
function isMoveAllowed(type, dx, dy) { switch(type) { case 'h': return dy === 0; case 'v': return dx === 0; case 'tl': return (dy === -1 && dx === 0) || (dx === -1 && dy === 0); case 'tr': return (dy === -1 && dx === 0) || (dx === 1 && dy === 0); case 'bl': return (dy === 1 && dx === 0) || (dx === -1 && dy === 0); case 'br': return (dy === 1 && dx === 0) || (dx === 1 && dy === 0); } return true; }

// ==========================================
// 👻 幽灵切断 (Ghost Cut) 核心逻辑引擎
// ==========================================
function updateGhostCuts() {
    ghostCuts = [];
    if (!currentDrawingId) return;
    let currentPath = paths[currentDrawingId];
    if (!currentPath || currentPath.length === 0) return;

    for (let idStr in paths) {
        let id = parseInt(idStr);
        if (id === currentDrawingId) continue;
        if (hintedPathIds.includes(id)) continue; // 锁定的提示线永远不会被切断

        let cutIdx = -1;
        for (let i = 0; i < paths[idStr].length; i++) {
            let pOther = paths[idStr][i];
            if (currentPath.some(pCur => isSame(pCur, pOther))) {
                let isPBridge = bridgeLocations.some(b => isSame(b, pOther));
                if (isPBridge) {
                    let occupants = 0;
                    for (let cid in paths) {
                        if (parseInt(cid) !== currentDrawingId && paths[cid].some(p => isSame(p, pOther))) occupants++;
                    }
                    if (occupants < 2) continue; // 桥上允许有两条线，没满就不算切断
                }
                cutIdx = i;
                break;
            }
        }
        if (cutIdx !== -1) ghostCuts.push({ id: idStr, idx: cutIdx });
    }
}

function executeRealCuts() {
    if (ghostCuts && ghostCuts.length > 0) {
        ghostCuts.forEach(cut => {
            if (paths[cut.id]) paths[cut.id] = paths[cut.id].slice(0, cut.idx);
        });
    }
    ghostCuts = [];
}

function handleStart(e) { 
    if(isLevelCompleted)return; e.preventDefault(); if(document.getElementById('overlay').style.opacity>0)return; 
    const pos=getGridPos(e); if(!isValidPos(pos))return; 
    for (let lockedId of hintedPathIds) { let lockedPath = paths[lockedId]; if (lockedPath && lockedPath.some(p => isSame(p, pos))) return; } 
    let h=null; levelData.forEach(p=>{if(isSame(p.p1,pos)||isSame(p.p2,pos)){h=p.id;paths[p.id]=[pos];playSound('pop');}}); 
    if(!h) for(let id in paths){let idx=paths[id].findIndex(p=>isSame(p,pos));if(idx!==-1){h=parseInt(id);paths[id]=paths[id].slice(0,idx+1);playSound('pop');break;}} 
    if(h){isDrawing=true;currentDrawingId=h;playHaptic(10); updateGhostCuts();} 
    activeEndpointId = h; activeEndpointUntil = (performance.now ? performance.now() : Date.now()) + 900; 
}

function handleMove(e) { 
    if(isLevelCompleted) return; e.preventDefault(); if(!isDrawing || !currentDrawingId) return; 
    const pos = getGridPos(e); if(!isValidPos(pos)) return; 
    const path = paths[currentDrawingId]; if(path.length > 0 && isSame(pos, path[path.length-1])) return; 
    const last = path[path.length-1]; if(Math.abs(pos.x - last.x) + Math.abs(pos.y - last.y) !== 1) return; 
    
    let dx = pos.x - last.x, dy = pos.y - last.y; 
    let cLast = constraints.find(c => c.x === last.x && c.y === last.y); if(cLast && !isMoveAllowed(cLast.type, dx, dy)) { playSound('hit'); return; } 
    let cNext = constraints.find(c => c.x === pos.x && c.y === pos.y); if(cNext && !isMoveAllowed(cNext.type, -dx, -dy)) { playSound('hit'); return; } 
    
    if(isPathComplete(currentDrawingId)){ if(path.length>1 && isSame(pos, path[path.length-2])) { path.pop(); updateGhostCuts(); } return; } 
    if(stoneLocations.some(s=>isSame(s,pos))) return; 
    for(let p of levelData) if((isSame(pos,p.p1)||isSame(pos,p.p2)) && p.id !== currentDrawingId) return; 
    
    if(path.length>1 && isSame(pos, path[path.length-2])){ 
        path.pop(); playSound('pop'); 
        updateGhostCuts(); // 玩家把手缩回去了，重置警告状态！
        return; 
    } 
    if(path.some(p=>isSame(p,pos))) return; 

    // 碰撞检测：仅阻挡被“提示”锁定的线，其他普通的线统统放行，交给 Ghost Cut 处理
    let isBridge = bridgeLocations.some(b => isSame(b, pos)); let moveBlocked = false;
    for(let idStr in paths) {
        let id = parseInt(idStr);
        if(id !== currentDrawingId) {
            let idx = paths[idStr].findIndex(p => isSame(p, pos));
            if(idx !== -1) {
                let isLocked = hintedPathIds.includes(id); 
                if (isBridge) {
                    let occupants = 0; for (let cid in paths) { if (parseInt(cid) !== currentDrawingId && paths[cid].some(p => isSame(p, pos))) occupants++; }
                    if (occupants >= 2 && isLocked) { moveBlocked = true; break; } 
                } else {
                    if (isLocked) { moveBlocked = true; break; }
                }
            }
        }
    } 
    if (moveBlocked) { playSound('hit'); return; }
    
    path.push(pos); playSound('pop'); playHaptic(5); 
    updateGhostCuts(); // 玩家往前走了一步，触发（或解除）警告特效！

    if(isPathComplete(currentDrawingId)){ 
        isDrawing = false; playSound('connect'); playHaptic(20); 
        spawnParticles(pos.x, pos.y, levelData.find(p=>p.id===currentDrawingId).color); 
        executeRealCuts(); // 连线连到终点了，直接执行真实切断！
        checkWin(); 
    } 
}

function handleEnd() { 
    if (isDrawing) executeRealCuts(); // 玩家松手了，木已成舟，执行真实切断！
    isDrawing = false; currentDrawingId = null; activeEndpointUntil = (performance.now ? performance.now() : Date.now()) + 220; checkWin(); 
}

window.realShowHint = function() { 
    let candidates = levelData.filter(p => { 
        if (hintedPathIds.includes(p.id)) return false; 
        let currentPath = paths[p.id]; 
        if (!currentPath || currentPath.length !== p.solution.length) return true; 
        
        let isPerfectNormal = true;
        let isPerfectReversed = true;
        let len = p.solution.length;

        for (let i = 0; i < len; i++) { 
            if (!isSame(currentPath[i], p.solution[i])) isPerfectNormal = false;
            if (!isSame(currentPath[i], p.solution[len - 1 - i])) isPerfectReversed = false;
        } 
        if (isPerfectNormal || isPerfectReversed) return false; 
        return true; 
    }); 

    if (candidates.length === 0) { 
        window.showSysDialog("PERFECT", "All connected paths are already perfect!\nJust fill the remaining empty spaces.", "OK"); 
        return; 
    } 
    
    candidates.sort((a, b) => a.solution.length - b.solution.length); 
    
    let t = candidates[0]; 
    let tId = t.id; 
    let sol = t.solution; 
    
    for (let p of sol) { 
        for (let idStr in paths) { 
            let id = parseInt(idStr); 
            if (id !== tId) { 
                let idx = paths[id].findIndex(op => isSame(op, p)); 
                if (idx !== -1) {
                    let isBridge = bridgeLocations.some(b => isSame(b, p));
                    if (!isBridge) { paths[id] = paths[id].slice(0, idx); }
                }
            } 
        } 
    } 
    
    paths[tId] = [...sol]; 
    hintedPathIds.push(tId); 
    playSound('connect'); 
    checkWin(); 
};

window.toggleSetting = function(key) { userData.settings[key] = !userData.settings[key]; updateSettingsUI(); saveGameData(); if(key === 'music') { if(userData.settings.music) playBackgroundMusic(); else stopBackgroundMusic(); } if(key === 'vibration' && userData.settings.vibration) playHaptic(50); if(key === 'colorblind' && document.getElementById('view-game') && document.getElementById('view-game').classList.contains('active')) { draw(); } };
function updateSettingsUI() { const s = userData.settings; setSwitch('toggle-sfx', s.sfx); setSwitch('toggle-music', s.music); setSwitch('toggle-vibration', s.vibration); setSwitch('toggle-colorblind', s.colorblind); const uidEl = document.getElementById('setting-uid'); if(uidEl) uidEl.innerText = userData.username; }
function setSwitch(id, isActive) { const el = document.getElementById(id); if(el) { if(isActive) el.classList.add('active'); else el.classList.remove('active'); } }
window.openSettings = function() { updateSettingsUI(); switchView('view-setting'); };
window.openShop = function() { document.getElementById('shop-modal').classList.add('active'); };
window.closeShop = function() { document.getElementById('shop-modal').classList.remove('active'); };
window.watchAdForCoins = async function() { if(await playSimulatedAd(30)) { userData.coins += 100; updateCoinDisplay(); saveGameData(); window.showSysDialog("REWARD", "You received 100 🪙!", "OK"); } };
window.purchaseCoins = function() { window.showSysDialog("PURCHASE", "Pay $0.99 for 500 🪙?", "Buy", function() { userData.coins += 500; updateCoinDisplay(); saveGameData(); playSound('win'); window.showSysDialog("SUCCESS", "500 🪙 added to your account!", "OK"); }, "Cancel", null); };
window.purchaseNoAds = function() { window.showSysDialog("REMOVE ADS", "Pay $4.99 to remove all ads?", "Buy", function() { userData.isAdFree = true; updateCoinDisplay(); saveGameData(); playSound('win'); window.showSysDialog("SUCCESS", "Ads removed successfully!", "OK"); }, "Cancel", null); };
window.buySkip = function() { 
    if(userData.coins >= 300) { 
        window.showSysDialog("SKIP LEVEL?", "Spend 300 🪙 to automatically complete this level?", "Skip (300)", function() { userData.coins -= 300; window.updateCoinDisplay(); levelData.forEach(p => { paths[p.id] = [...p.solution] }); draw(); checkWin(); saveGameData(); }, "Cancel", null);
    } else { 
        window.showSysDialog("INSUFFICIENT COINS", "You need 300 🪙 to skip this level.", "Shop", function() { openShop(); }, "Watch Ad 📺", function() { watchAdForCoins(); });
    } 
};

window.openProfile = function(targetUser) {
    switchView('view-profile'); const isMe = !targetUser; window.__profileEditable = !!isMe;
    const page = document.getElementById('view-profile'); if (!page) return;
    const editBtn = page.querySelector('.pp-edit-btn'); const uploadBtn = page.querySelector('.pp-camera-icon'); const accountSection = page.querySelector('.profile-account-minimal');
    if (editBtn) editBtn.style.display = isMe ? 'flex' : 'none'; if (uploadBtn) uploadBtn.style.display = isMe ? 'flex' : 'none'; if (accountSection) accountSection.style.display = isMe ? 'block' : 'none';

    const userToDisplay = targetUser || userData;
    const nameEl = document.getElementById('profile-name'); if (nameEl) nameEl.innerText = userToDisplay.username || "Guest";
    const avatarEl = document.getElementById('profile-avatar');
    if (avatarEl) { if (userToDisplay.avatar) { avatarEl.innerHTML = `<img src="${userToDisplay.avatar}" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`; } else { avatarEl.innerHTML = (userToDisplay.name || userToDisplay.username || "G").charAt(0).toUpperCase(); } }
    const flagImg = document.getElementById('profile-flag-img'); const country = userToDisplay.country || "UN";
    const countryNameMap = {
        "AF": "Afghanistan", "AL": "Albania", "DZ": "Algeria", "AD": "Andorra", "AO": "Angola", 
        "AR": "Argentina", "AM": "Armenia", "AU": "Australia", "AT": "Austria", "AZ": "Azerbaijan", 
        "BS": "Bahamas", "BH": "Bahrain", "BD": "Bangladesh", "BB": "Barbados", "BY": "Belarus", 
        "BE": "Belgium", "BZ": "Belize", "BJ": "Benin", "BT": "Bhutan", "BO": "Bolivia", 
        "BA": "Bosnia and Herzegovina", "BW": "Botswana", "BR": "Brazil", "BN": "Brunei", "BG": "Bulgaria", 
        "BF": "Burkina Faso", "BI": "Burundi", "KH": "Cambodia", "CM": "Cameroon", "CA": "Canada", 
        "CV": "Cape Verde", "CF": "Central African Republic", "TD": "Chad", "CL": "Chile", "CN": "China", 
        "CO": "Colombia", "KM": "Comoros", "CG": "Congo", "CR": "Costa Rica", "HR": "Croatia", 
        "CU": "Cuba", "CY": "Cyprus", "CZ": "Czechia", "DK": "Denmark", "DJ": "Djibouti", 
        "DM": "Dominica", "DO": "Dominican Republic", "EC": "Ecuador", "EG": "Egypt", "SV": "El Salvador", 
        "GQ": "Equatorial Guinea", "ER": "Eritrea", "EE": "Estonia", "SZ": "Eswatini", "ET": "Ethiopia", 
        "FJ": "Fiji", "FI": "Finland", "FR": "France", "GA": "Gabon", "GM": "Gambia", "GE": "Georgia", 
        "DE": "Germany", "GH": "Ghana", "GR": "Greece", "GD": "Grenada", "GT": "Guatemala", 
        "GN": "Guinea", "GW": "Guinea-Bissau", "GY": "Guyana", "HT": "Haiti", "HN": "Honduras", 
        "HK": "Hong Kong", "HU": "Hungary", "IS": "Iceland", "IN": "India", "ID": "Indonesia", 
        "IR": "Iran", "IQ": "Iraq", "IE": "Ireland", "IL": "Israel", "IT": "Italy", "JM": "Jamaica", 
        "JP": "Japan", "JO": "Jordan", "KZ": "Kazakhstan", "KE": "Kenya", "KI": "Kiribati", 
        "KR": "South Korea", "KW": "Kuwait", "KG": "Kyrgyzstan", "LA": "Laos", "LV": "Latvia", 
        "LB": "Lebanon", "LS": "Lesotho", "LR": "Liberia", "LY": "Libya", "LI": "Liechtenstein", 
        "LT": "Lithuania", "LU": "Luxembourg", "MO": "Macao", "MG": "Madagascar", "MW": "Malawi", 
        "MY": "Malaysia", "MV": "Maldives", "ML": "Mali", "MT": "Malta", "MH": "Marshall Islands", 
        "MR": "Mauritania", "MU": "Mauritius", "MX": "Mexico", "FM": "Micronesia", "MD": "Moldova", 
        "MC": "Monaco", "MN": "Mongolia", "ME": "Montenegro", "MA": "Morocco", "MZ": "Mozambique", 
        "MM": "Myanmar", "NA": "Namibia", "NR": "Nauru", "NP": "Nepal", "NL": "Netherlands", 
        "NZ": "New Zealand", "NI": "Nicaragua", "NE": "Niger", "NG": "Nigeria", "KP": "North Korea", 
        "MK": "North Macedonia", "NO": "Norway", "OM": "Oman", "PK": "Pakistan", "PW": "Palau", 
        "PS": "Palestine", "PA": "Panama", "PG": "Papua New Guinea", "PY": "Paraguay", "PE": "Peru", 
        "PH": "Philippines", "PL": "Poland", "PT": "Portugal", "QA": "Qatar", "RO": "Romania", 
        "RU": "Russia", "RW": "Rwanda", "KN": "Saint Kitts and Nevis", "LC": "Saint Lucia", "VC": "Saint Vincent", 
        "WS": "Samoa", "SM": "San Marino", "ST": "Sao Tome and Principe", "SA": "Saudi Arabia", "SN": "Senegal", 
        "RS": "Serbia", "SC": "Seychelles", "SL": "Sierra Leone", "SG": "Singapore", "SK": "Slovakia", 
        "SI": "Slovenia", "SB": "Solomon Islands", "SO": "Somalia", "ZA": "South Africa", "SS": "South Sudan", 
        "ES": "Spain", "LK": "Sri Lanka", "SD": "Sudan", "SR": "Suriname", "SE": "Sweden", 
        "CH": "Switzerland", "SY": "Syria", "TW": "Taiwan", "TJ": "Tajikistan", "TZ": "Tanzania", 
        "TH": "Thailand", "TL": "Timor-Leste", "TG": "Togo", "TO": "Tonga", "TT": "Trinidad and Tobago", 
        "TN": "Tunisia", "TR": "Turkey", "TM": "Turkmenistan", "TV": "Tuvalu", "UG": "Uganda", 
        "UA": "Ukraine", "AE": "United Arab Emirates", "GB": "United Kingdom", "US": "United States", "UY": "Uruguay", 
        "UZ": "Uzbekistan", "VU": "Vanuatu", "VA": "Vatican City", "VE": "Venezuela", "VN": "Vietnam", 
        "YE": "Yemen", "ZM": "Zambia", "ZW": "Zimbabwe", "UN": "Unknown"
    };
    const countryNameEl = document.getElementById('profile-country-name');
    if (countryNameEl) countryNameEl.innerText = countryNameMap[country] || country;
    if (flagImg) { if (country !== "UN") { flagImg.src = `https://flagcdn.com/24x18/${country.toLowerCase()}.png`; flagImg.style.display = "inline-block"; } else { flagImg.style.display = "none"; } }
    const levelEl = document.getElementById('profile-level-display'); if (levelEl) levelEl.innerText = "Lv " + Math.max(0, (userToDisplay.currentLevel || userToDisplay.lv || 1) - 1);

    let timeMs = userToDisplay.totalPlayTime || userToDisplay.time || 0; let s = Math.floor(timeMs / 1000);
    const timeEl = document.getElementById('profile-total-time'); if (timeEl) timeEl.innerText = `${Math.floor(s/3600)}h ${Math.floor((s%3600)/60)}m`;

    let m = userToDisplay.medals || { gold:0, silver:0, bronze:0, iron:0 };
    const mGold = document.getElementById('medal-gold'); if (mGold) mGold.innerText = m.gold;
    const mSilver = document.getElementById('medal-silver'); if (mSilver) mSilver.innerText = m.silver;
    const mBronze = document.getElementById('medal-bronze'); if (mBronze) mBronze.innerText = m.bronze;
    const mIron = document.getElementById('medal-iron'); if (mIron) mIron.innerText = m.iron;

    let p = userToDisplay.pvp || { wins: 0, losses: 0 }; let totalMatches = p.wins + p.losses; let winRate = totalMatches > 0 ? Math.round((p.wins / totalMatches) * 100) : 0;
    const wEl = document.getElementById('pvp-w'); if (wEl) wEl.innerText = p.wins;
    const lEl = document.getElementById('pvp-l'); if (lEl) lEl.innerText = p.losses;
    const rateEl = document.getElementById('pvp-rate'); if (rateEl) rateEl.innerText = winRate + '%';
    const rateRing = document.getElementById('pvp-rate-ring'); if (rateRing) rateRing.style.setProperty('--rate', winRate);
    applyI18n(); 
}

window.openProfileFromRank = function(index) { 
    if (currentLeaderboardData && currentLeaderboardData[index]) { 
        let user = currentLeaderboardData[index]; 
        if(user.isMe) { openProfile(null); } else { window.showPlayerProfileModal(user); } 
    } 
}

window.showPlayerProfileModal = function(user) {
    const modal = document.getElementById('player-profile-modal'); if (!modal) return;
    document.getElementById('modal-player-name').innerText = user.name || "Guest";
    const avatarEl = document.getElementById('modal-player-avatar');
    if(user.avatar) { avatarEl.innerHTML = `<img src="${user.avatar}" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;">`; } else { avatarEl.innerHTML = (user.name || "G").charAt(0).toUpperCase(); }
    const flagEl = document.getElementById('modal-player-flag'); let flagCode = user.flag ? user.flag.toLowerCase() : "un";
    if (flagCode !== "un") { flagEl.src = `https://flagcdn.com/24x18/${flagCode}.png`; flagEl.style.display = "inline-block"; } else { flagEl.style.display = "none"; }
    document.getElementById('modal-player-level').innerText = "Lv " + Math.max(0, (user.lv || 1) - 1);
    document.getElementById('modal-player-gold').innerText = user.gold || 0;
    document.getElementById('modal-player-silver').innerText = user.silver || 0;
    document.getElementById('modal-player-bronze').innerText = user.bronze || 0;
    document.getElementById('modal-player-iron').innerText = user.iron || 0; 
    let pWins = user.pvp ? user.pvp.wins : 0; let pLosses = user.pvp ? user.pvp.losses : 0; let totalMatches = pWins + pLosses; let pRate = totalMatches > 0 ? Math.round((pWins / totalMatches) * 100) : 0;
    document.getElementById('modal-player-wins').innerText = pWins;
    document.getElementById('modal-player-losses').innerText = pLosses;
    document.getElementById('modal-player-rate').innerText = pRate + '%';
    modal.classList.add('active');
}
window.closePlayerProfile = function() { const modal = document.getElementById('player-profile-modal'); if(modal) modal.classList.remove('active'); }

window.claimDaily = function(isDouble) { 
    let baseAmount = 100; 
    let onRewardClaimed = function() { 
        setTimeout(window.checkAndShowHallOfFame, 400); 
    };
    if(isDouble) { 
        window.showSysDialog("DOUBLE REWARD", "Watch a short ad to get 200 🪙?", "Watch Ad 📺", function() { playSimulatedAd(15).then(() => { userData.coins += 200; finishClaim(); window.showSysDialog("REWARD", "You received 200 🪙!", "OK", onRewardClaimed); }); }, "Cancel", null);
        return; 
    } 
    userData.coins += baseAmount; finishClaim(); window.showSysDialog("REWARD", `You received ${baseAmount} 🪙!`, "OK", onRewardClaimed);
};

// 💥 修复：耐心等待云端 + 午夜 00:02 智能错峰起步
window.checkAndShowHallOfFame = async function(retryCount = 0) {
    const now = new Date();
    const todayStr = now.toDateString();
    const seenHof = localStorage.getItem('d2d_hof_date');

    let yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const expectedDateStr = yesterday.toDateString();

    if (seenHof === todayStr && (!userData || !userData.pendingDailyResult)) return;

    // 🌟 核心魔法：如果是半夜 00:00 ~ 00:01 之间，不要去撞墙，等到 00:02 再出发！
    if (retryCount === 0 && now.getHours() === 0 && now.getMinutes() < 2) {
        const msUntil0002 = ((2 - now.getMinutes()) * 60000) - (now.getSeconds() * 1000);
        console.log(`🌙 午夜错峰：已知云端正在疯狂计算中，${Math.round(msUntil0002/1000)}秒后（即 00:02）再查榜...`);
        setTimeout(() => window.checkAndShowHallOfFame(0), msUntil0002);
        return; // 直接挂起，不发起任何数据库请求
    }

    try {
        const projectId = "appgame-bbea8"; 
        const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/system/daily_top3`;

        const response = await fetch(url);
        const data = await response.json();

        if (data && data.fields && data.fields.top3_json) {
            let docDateStr = data.fields.date ? data.fields.date.stringValue : "";
            // 🚨 兜底防御：就算等到 00:02，如果日期还是不对？
            if (docDateStr !== expectedDateStr) {
                if (retryCount < 15) {
                // 继续等！每次 1 分钟，最多等 15 次
                    console.warn(`⏳ 云端仍在难产中（当前:${docDateStr}, 期望:${expectedDateStr}）。1分钟后重试... (${retryCount + 1}/15)`);
                    setTimeout(() => window.checkAndShowHallOfFame(retryCount + 1), 60000);
                } else {
                // 超过 15 次（即 00:17 分了还没好），云端彻底宕机，放弃推送！
                    console.error("🚨 等待 15 分钟云端仍未更新，彻底放弃推送昨日错误榜单。");
                    if (userData && userData.pendingDailyResult && window.showDailyResultModal) {
                        window.showDailyResultModal();
                    }
                }
                // 💥 发现日期不对，直接 return，绝对不弹前天的假榜单！
                return;
            }
            // ====== 下面是正常弹出最新榜单的逻辑 ======
            let top3Data = JSON.parse(data.fields.top3_json.stringValue);
            document.getElementById('hof-date').innerText = docDateStr.toUpperCase();

            let container = document.getElementById('hof-list-container');
            if (container) {
                container.innerHTML = ""; 
                const medals = ["🥇", "🥈", "🥉"];
                const classes = ["rank-1", "rank-2", "rank-3"];
                top3Data.forEach((player, index) => {
                    let cleanTime = window.formatTimeHms(player.time);
                    let pName = player.username || "Player";
                    let avatarHtml = player.avatar ? `<img src="${player.avatar}" class="hof-avatar">` : `<div class="hof-avatar placeholder">${pName.charAt(0).toUpperCase()}</div>`;
                    let flagCode = (player.flag || player.country || "un").toLowerCase();
                    let flagHtml = (flagCode !== 'un') ? `<img src="https://flagcdn.com/24x18/${flagCode}.png" class="hof-flag">` : '';

                    container.innerHTML += `
                    <div class="hof-item ${classes[index]}">
                    <div class="hof-left"><div class="hof-medal">${medals[index]}</div>${avatarHtml}<div class="hof-name-box"><span class="hof-name">${pName}</span>${flagHtml}</div></div>
                    <div class="hof-time">${cleanTime}</div>
                    </div>`;
                });
            }
        
            localStorage.setItem('d2d_hof_date', todayStr);
            const btn = document.querySelector('#hall-of-fame-modal .btn-primary');
            if (btn) btn.innerText = (userData && userData.pendingDailyResult) ? "CONTINUE TO MY REWARD 🎁" : "AWESOME!";
            const modal = document.getElementById('hall-of-fame-modal');
            if (modal) modal.classList.add('active');
            return; 
        }
    } catch (e) { console.error("读取失败:", e); }
    
    // 兜底：如果没网或者报错了，也要让玩家能领奖
    if (userData && userData.pendingDailyResult && window.showDailyResultModal) {
        window.showDailyResultModal();
    }
};

window.closeHallOfFameAndShowReward = function() {
    document.getElementById('hall-of-fame-modal').classList.remove('active');
    setTimeout(() => {
        if (userData && userData.pendingDailyResult && window.showDailyResultModal) {
            window.showDailyResultModal();
        }
    }, 300);
};

window.openLeaderboard = function(type) { window.switchView('view-leaderboard'); setTimeout(() => { window.switchLeaderboardTab(type || 'main'); }, 10); };
window.openLeaderboardFromWin = function() { const wm2=document.getElementById('win-modal'); if(wm2) wm2.classList.remove('active'); window.openLeaderboard('main'); };

// ==========================================
// 飞金币与弹窗动效
// ==========================================
function getHudCoinRect(){ const pill = document.getElementById('coin-display') || document.querySelector('.hud-pill'); return pill ? pill.getBoundingClientRect() : { left: window.innerWidth - 40, top: 20, width: 20, height: 20 }; }
function flyCoins(fromElOrRect, toRect, count=6){
  if(!fromElOrRect || !toRect) return; const r = fromElOrRect.getBoundingClientRect ? fromElOrRect.getBoundingClientRect() : fromElOrRect;
  const startX = r.left + r.width/2; const startY = r.top + r.height/2; const endX = toRect.left + toRect.width/2; const endY = toRect.top + toRect.height/2; const layer = document.body;
  for(let i=0;i<count;i++) {
    const c = document.createElement('div'); c.className = 'coin-fly'; c.textContent = '🪙';
    const dx = (Math.random()-0.5)*70; const dy = (Math.random()-0.5)*70;
    c.style.left = (startX + dx) + 'px'; c.style.top = (startY + dy) + 'px'; layer.appendChild(c);
    const delay = i * 25; const targetX = endX - (startX + dx); const targetY = endY - (startY + dy);
    const anim = c.animate([{ transform: 'translate(-50%,-50%) scale(0.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 1, offset: 0.15 }, { transform: `translate(calc(-50% + ${targetX}px), calc(-50% + ${targetY}px)) scale(0.5)`, opacity: 1 }], { duration: 700, delay, easing: 'ease-in-out' });
    anim.onfinish = ()=>{ c.remove(); };
  }
}

function showWinModal(timeMs, isFirstClear = true) {
    const wm = document.getElementById('win-modal'); if(!wm){ showWinFeedbackAndAutoAdvance(650); return; }
    const timeEl = wm.querySelector('[data-win-time]'); const rewardEl = wm.querySelector('[data-win-reward]'); const rewardWrap = document.getElementById('win-reward-wrap');
    const reward = isFirstClear ? 10 : 0; if(timeEl) timeEl.textContent = formatTime(timeMs); wm.dataset.reward = reward;
    if (reward > 0) { if(rewardEl) rewardEl.textContent = '+' + reward; if(rewardWrap) rewardWrap.style.display = 'flex'; userData.coins = (userData.coins||0) + reward; updateCoinDisplay(); saveGameData(); } else { if(rewardWrap) rewardWrap.style.display = 'none'; }
    wm.classList.add('active');
}

window.closeWinModalAndContinue = function(){
    const wm = document.getElementById('win-modal'); let startRect = { left: window.innerWidth/2, top: window.innerHeight/2, width: 0, height: 0 };
    const coinIcon = wm ? wm.querySelector('[data-win-coin]') : null; if (coinIcon) startRect = coinIcon.getBoundingClientRect();
    let reward = wm ? parseInt(wm.dataset.reward || "0") : 0; if(wm) wm.classList.remove('active');
    if (reward > 0) { playSound('coin'); const hudRect = getHudCoinRect(); if(hudRect) flyCoins(startRect, hudRect, 10); setTimeout(() => { nextLevel(); }, 850); } else { playSound('pop'); nextLevel(); }
};

window.showPvpResultModal = function(isWin, timeMs) {
    const modal = document.getElementById('pvp-result-modal'); if(!modal) { window.backToMenu(); return; }
    modal.dataset.isWin = isWin ? "true" : "false";
    const iconEl = document.getElementById('pvp-result-icon'); 
    const titleEl = document.getElementById('pvp-result-title'); 
    const subEl = document.getElementById('pvp-result-sub'); 
    const rewardWrap = document.getElementById('pvp-result-reward-wrap');
    const oppName = pvpOpponent ? pvpOpponent.name : 'Opponent';
    
    // 💥 修复：PVP 结果界面完全回归 Emoji 与 主题色
    if (isWin) {
        if(iconEl) { 
            iconEl.innerText = '🏆'; 
            iconEl.style.borderColor = 'var(--accent-primary)'; 
            iconEl.style.background = 'rgba(6, 182, 212, 0.1)'; 
        }
        if(titleEl) { titleEl.innerText = 'VICTORY!'; titleEl.style.color = 'var(--accent-primary)'; }
        
        if(subEl) {
            subEl.innerHTML = `
                <div style="font-size: 18px; font-weight: 900; color: #fff; margin-bottom: 6px;">You beat ${oppName}!</div>
                <div style="font-size: 13px; font-weight: 700; color: var(--text-muted); letter-spacing: 0.5px;">Time: ${formatTime(timeMs)}</div>
            `;
        }
        if(rewardWrap) { rewardWrap.innerHTML = `<span id="pvp-result-coin-icon">🪙</span> <span style="color: var(--accent-amber);">+200</span>`; rewardWrap.style.display = 'flex'; rewardWrap.style.alignItems = 'center'; rewardWrap.style.justifyContent = 'center'; rewardWrap.style.gap = '8px'; }
    } else {
        if(iconEl) { 
            iconEl.innerText = '💀'; 
            iconEl.style.borderColor = 'var(--danger)'; 
            iconEl.style.background = 'rgba(239, 68, 68, 0.1)'; 
        }
        if(titleEl) { titleEl.innerText = 'DEFEAT'; titleEl.style.color = 'var(--danger)'; }
        
        if(subEl) {
            subEl.innerHTML = `
                <div style="font-size: 18px; font-weight: 900; color: #fff; margin-bottom: 6px;">${oppName} won.</div>
                <div style="font-size: 13px; font-weight: 700; color: var(--text-muted); letter-spacing: 0.5px;">Better luck next time!</div>
            `;
        }
        if(rewardWrap) rewardWrap.style.display = 'none'; 
    }
    modal.classList.add('active');
}

window.handlePvpContinue = function() {
    const modal = document.getElementById('pvp-result-modal'); if (!modal) { window.backToMenu(); return; }
    const isWin = modal.dataset.isWin === "true";
    if (isWin) {
        let startRect = { left: window.innerWidth/2, top: window.innerHeight/2, width: 0, height: 0 };
        const coinIcon = document.getElementById('pvp-result-coin-icon'); if (coinIcon) startRect = coinIcon.getBoundingClientRect();
        modal.classList.remove('active'); playSound('coin');
        const hudRect = getHudCoinRect(); if(hudRect) flyCoins(startRect, hudRect, 15);
        setTimeout(() => { window.backToMenu(); }, 1000); 
    } else { modal.classList.remove('active'); window.backToMenu(); }
}

window.showSysDialog = function(title, msg, confirmText, onConfirmCallback, cancelText, onCancelCallback) {
    const modal = document.getElementById('sys-dialog-modal'); const titleEl = document.getElementById('sys-dialog-title'); const msgEl = document.getElementById('sys-dialog-msg'); const btnCancel = document.getElementById('sys-dialog-cancel'); const btnConfirm = document.getElementById('sys-dialog-confirm');
    if (!modal) return;
    if(titleEl) titleEl.innerText = title; if(msgEl) msgEl.innerText = msg;
    btnConfirm.innerText = confirmText || "OK";
    btnConfirm.onclick = function() { modal.classList.remove('active'); playSound('pop'); if(onConfirmCallback) onConfirmCallback(); };
    if (cancelText) { btnCancel.style.display = 'block'; btnCancel.innerText = cancelText; btnCancel.onclick = function() { modal.classList.remove('active'); playSound('connect'); if(onCancelCallback) onCancelCallback(); }; } else { btnCancel.style.display = 'none'; }
    modal.classList.add('active');
}

// ==========================================
// 全局唯一正确的奖牌结算弹窗引擎
// ==========================================
window.showDailyResultModal = function() {
    let backup = localStorage.getItem('d2d_backup_medal');
    if (backup && !userData.pendingDailyResult) userData.pendingDailyResult = JSON.parse(backup);
    if (!userData.pendingDailyResult) return;
    const res = userData.pendingDailyResult;
    const modal = document.getElementById('daily-result-modal'); if (!modal) return;

    const iconEl = document.getElementById('dr-medal-icon');
    const rankEl = document.getElementById('dr-rank-val');
    const coinEl = document.getElementById('dr-coin-val');

    // 💥 修复：用最纯粹的 Emoji 来发奖
    if(iconEl) {
        if (res.rank === 1) iconEl.innerText = '🥇';
        else if (res.rank === 2) iconEl.innerText = '🥈';
        else if (res.rank === 3) iconEl.innerText = '🥉';
        else iconEl.innerText = '🛡️';
        
        // 去掉可能干扰 Emoji 的边框色
        iconEl.style.borderColor = 'rgba(255,255,255,0.05)';
        iconEl.style.background = 'rgba(0,0,0,0.5)';
    }

    if(rankEl) rankEl.innerText = '#' + res.rank; 
    if(coinEl) coinEl.innerText = '+' + res.coins;
    
    userData.coins += res.coins; 
    if(!userData.medals) userData.medals = {gold:0, silver:0, bronze:0, iron:0}; 
    if(userData.medals[res.medal] !== undefined) userData.medals[res.medal]++;
    
    // 清除状态，防止无限刷奖
    userData.pendingDailyResult = null; localStorage.removeItem('d2d_backup_medal'); 
    saveGameData(); updateCoinDisplay(); playSound('win');
    modal.classList.add('active');
};

window.closeDailyResultModal = function() {
    const modal = document.getElementById('daily-result-modal'); if (modal) modal.classList.remove('active');
    let startRect = { left: window.innerWidth/2, top: window.innerHeight/2, width: 0, height: 0 };
    const iconEl = document.getElementById('dr-medal-icon'); if (iconEl) startRect = iconEl.getBoundingClientRect();
    playSound('coin'); const hudRect = getHudCoinRect(); if(hudRect) flyCoins(startRect, hudRect, 10);
};

window.showYesterdayTop3Modal = function() {
    let top3Data = localStorage.getItem('d2d_backup_top3');
    if (!top3Data) { checkAndShowMedalReward(); return; }
    
    let top3 = JSON.parse(top3Data); let html = ''; let medals = ['🥇', '🥈', '🥉'];
    top3.forEach((p, i) => {
        let isMeStyle = p.isMe ? 'background: rgba(6, 182, 212, 0.2); border: 1px solid var(--accent-primary);' : 'background: rgba(255,255,255,0.05);';
        let nameColor = p.isMe ? 'var(--accent-primary)' : 'var(--text-main)';
        html += `<div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-radius: 12px; ${isMeStyle}">
            <div style="display: flex; align-items: center; gap: 10px;"><span style="font-size: 20px;">${medals[i] || ''}</span><span style="font-weight: 800; color: ${nameColor};">${p.name}</span></div>
            <span style="font-weight: bold; color: var(--text-muted);">${formatTime(p.time)}</span></div>`;
    });
    document.getElementById('yt-list').innerHTML = html; document.getElementById('yesterday-top3-modal').classList.add('active');
};

window.closeYesterdayTop3 = function() { document.getElementById('yesterday-top3-modal').classList.remove('active'); localStorage.removeItem('d2d_backup_top3'); checkAndShowMedalReward(); };
window.checkAndShowMedalReward = function() { 
    let backup = localStorage.getItem('d2d_backup_medal'); 
    if (backup && !userData.pendingDailyResult) { userData.pendingDailyResult = JSON.parse(backup); }
    if (userData.pendingDailyResult) { setTimeout(window.checkAndShowHallOfFame, 400); }
};

function finishClaim() { userData.lastLoginDate = new Date().toDateString(); updateCoinDisplay(); saveGameData(); document.getElementById('daily-modal').classList.remove('active'); playSound('win'); }

function playSimulatedAd(s) { return new Promise(r=>{ const d=document.getElementById('ad-overlay'); const c=document.getElementById('ad-countdown'); d.style.display='flex'; let cd=s; c.innerText="AD: "+cd; const t=setInterval(()=>{ cd--; c.innerText="AD: "+cd; if(cd<=0){ clearInterval(t); d.style.display='none'; r(true); }},1000); }); }
function initAudio() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
function resumeAudioContext() { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }
function playBackgroundMusic() { if (!userData.settings.music) return; initAudio(); if(bgmInterval) return; scheduleNextNote(); bgmInterval = setInterval(scheduleNextNote, 250); }
function stopBackgroundMusic() { if (bgmInterval) clearInterval(bgmInterval); bgmInterval = null; bgmNodes.forEach(n => { try{n.stop();}catch(e){} }); bgmNodes = []; }
function scheduleNextNote() { if (!userData.settings.music || !audioCtx) return; if (audioCtx.state === 'suspended') return; const freqs = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00]; if(Math.random() > 0.8) return; const freq = freqs[Math.floor(Math.random() * freqs.length)]; const osc = audioCtx.createOscillator(); const g = audioCtx.createGain(); osc.type = 'sine'; osc.frequency.value = freq; const now = audioCtx.currentTime; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.3, now + 0.01); g.gain.exponentialRampToValueAtTime(0.001, now + 0.4); osc.connect(g); g.connect(audioCtx.destination); osc.start(now); osc.stop(now + 0.5); bgmNodes.push(osc); if(bgmNodes.length > 20) bgmNodes.shift(); }
function playSound(t) { 
    if(!userData.settings.sfx) return; 
    initAudio(); if(audioCtx.state==='suspended')audioCtx.resume(); 
    const now=audioCtx.currentTime; 
    if(t==='hit') { if(Date.now()-lastHitTime<150)return; lastHitTime=Date.now(); } 
    const o=audioCtx.createOscillator(), g=audioCtx.createGain(); o.connect(g); g.connect(audioCtx.destination); 
    if(t==='pop'){ 
        o.frequency.setValueAtTime(400,now);o.frequency.exponentialRampToValueAtTime(600,now+0.05); 
        g.gain.setValueAtTime(0.2,now);g.gain.exponentialRampToValueAtTime(0.01,now+0.05); 
        o.start(now);o.stop(now+0.05); 
    } else if(t==='connect'){ 
        o.type='triangle';o.frequency.setValueAtTime(600,now); 
        g.gain.setValueAtTime(0.3,now);g.gain.linearRampToValueAtTime(0.01,now+0.2); 
        o.start(now);o.stop(now+0.2); 
    } else if(t==='win'){ 
        o.type='triangle';o.frequency.setValueAtTime(523.25,now);o.frequency.linearRampToValueAtTime(1046.5,now+0.2); 
        g.gain.setValueAtTime(0.3,now);g.gain.linearRampToValueAtTime(0.01,now+0.6); 
        o.start(now);o.stop(now+0.6); 
    } else if(t==='hit'){ 
        o.type='square';o.frequency.setValueAtTime(150,now); 
        g.gain.setValueAtTime(0.15,now);g.gain.exponentialRampToValueAtTime(0.01,now+0.1); 
        o.start(now);o.stop(now+0.1); 
    } else if(t==='coin'){ 
        o.type='sine'; o.frequency.setValueAtTime(1200,now); o.frequency.exponentialRampToValueAtTime(1800,now+0.1); 
        g.gain.setValueAtTime(0.3,now); g.gain.exponentialRampToValueAtTime(0.01,now+0.4); 
        o.start(now); o.stop(now+0.4); 
    } 
}
function playHaptic(ms) { if(userData.settings.vibration && navigator.vibrate) navigator.vibrate(ms); }

// ==========================================
// 极简离线兜底数据引擎
// ==========================================
window.generateFakeData = function(type) {
    let displayList = [];
    if (type === 'main') { displayList.push({ name: (userData.username || "Guest"), flag: userData.country === "UN" ? "un" : userData.country.toLowerCase(), lv: userData.currentLevel, time: userData.totalPlayTime || 0, isMe: true }); } 
    else if (type === 'daily-speed') { 
        let myTime = localDailyState.times.reduce((a,b)=>a+b,0); 
        let isDone = localDailyState.completed.every(c=>c); 
        if(isDone) { displayList.push({ name: (userData.username || "Guest"), flag: userData.country === "UN" ? "un" : userData.country.toLowerCase(), time: myTime, isMe: true }); } 
    } 
    else { let m = userData.medals || {gold:0, silver:0, bronze:0, iron:0}; displayList.push({ name: (userData.username || "Guest"), flag: userData.country === "UN" ? "un" : userData.country.toLowerCase(), gold: m.gold, silver: m.silver, bronze: m.bronze, iron: m.iron, isMe: true }); }
    return displayList;
};

// ==========================================
// 🏆 智能分级缓存版排行榜引擎 (终极省流)
// ==========================================
window.leaderboardCache = { 'main': { data: null, timestamp: 0 }, 'daily-medals': { data: null, timestamp: 0 } };
const CACHE_TTL_MS = 5 * 60 * 1000;

window.switchLeaderboardTab = async function(type) { 
    const tabs = document.querySelectorAll('.lb-tab'); tabs.forEach(b => b.classList.remove('active'));
    const activeTab = document.getElementById(`tab-${type}`); if(activeTab) activeTab.classList.add('active');
    
    const headerRow = document.getElementById('lb-header-row');
    const myRank = document.getElementById('lb-my-rank');
    if(myRank) myRank.style.display = 'none';

    if (type === 'daily-medals') { headerRow.innerHTML = `<th class="col-rank">#</th><th class="col-user">${t('rank_col_player')}</th><th class="col-medal">🥇</th><th class="col-medal">🥈</th><th class="col-medal">🥉</th>`; } 
    else { let scoreTitle = type === 'main' ? t('rank_col_level') : 'TIME'; headerRow.innerHTML = `<th class="col-rank">#</th><th class="col-user">${t('rank_col_player')}</th><th class="col-score" style="text-align:center">${scoreTitle}</th>`; }
    
    let data = []; const now = Date.now(); const listBody = document.getElementById('lb-body'); 
    const todayStr = new Date().toDateString();
    
    if (!window.leaderboardCache[type]) {
        window.leaderboardCache[type] = { data: null, timestamp: 0, dateStr: "" };
    }

    let useCache = false;
    if (window.leaderboardCache[type].data) {
        if (type === 'daily-medals') {
            if (window.leaderboardCache[type].dateStr === todayStr) useCache = true;
        } else {
            if (now - window.leaderboardCache[type].timestamp < CACHE_TTL_MS) useCache = true;
        }
    }

    if (useCache) {
        data = window.leaderboardCache[type].data;
    } else {
        if (listBody) listBody.innerHTML = `<tr><td colspan="3" style="text-align:center; padding: 40px; color: var(--text-muted); font-weight: 800;">📡 Loading live data...</td></tr>`;
        
        if (window.fetchLeaderboardData) {
            let cloudData = await window.fetchLeaderboardData(type);
            if (cloudData && cloudData.length > 0) {
                data = cloudData;
                if (type === 'daily-speed') { data.sort((a, b) => a.time - b.time); }
                
                window.leaderboardCache[type].data = data; 
                window.leaderboardCache[type].timestamp = now;
                window.leaderboardCache[type].dateStr = todayStr;
            }
        }
        if (data.length === 0) { data = window.generateFakeData(type); }
    }
    
    window.renderLeaderboardList(data, type);
};

window.renderLeaderboardList = function(data, type) {
    currentLeaderboardData = data; const listBody = document.getElementById('lb-body'); const myRankContainer = document.getElementById('lb-my-rank');
    if (!listBody) return; listBody.innerHTML = ""; 
    if(myRankContainer) { myRankContainer.innerHTML = ""; myRankContainer.style.display = 'none'; }
    
    let cleanData = data.filter(p => {
        if (type === 'main' && p.lv <= 1) return false;
        if (type === 'daily-speed' && (!p.time || p.time <= 0)) return false; 
        if (type === 'daily-medals' && !p.gold && !p.silver && !p.bronze) return false; 
        return true; 
    });

    const top50 = cleanData.slice(0, 50); let myRankData = null; let myIndex = -1;

    top50.forEach((p, index) => {
        const tr = document.createElement('tr'); if (index < 3) tr.classList.add(`rank-${index+1}`); if (p.isMe) tr.classList.add('is-me');
        tr.innerHTML = getRankTableCells(p, index + 1, type); tr.onclick = () => window.openProfileFromRank(index); listBody.appendChild(tr);
        if (p.isMe) { myRankData = p; myIndex = index + 1; }
    });

    if (!myRankData) { 
        const realIndex = cleanData.findIndex(p => p.isMe); 
        if (realIndex !== -1) { 
            myRankData = cleanData[realIndex]; myIndex = realIndex + 1; 
        } else {
            let hasScore = true;
            if (type === 'main' && userData.currentLevel <= 1) hasScore = false;
            if (type === 'daily-speed' && (!userData.dailyRecord || userData.dailyRecord.time <= 0)) hasScore = false;
            if (type === 'daily-medals' && (!userData.medalScore || userData.medalScore <= 0)) hasScore = false;

            if (hasScore) {
                let fakeData = window.generateFakeData(type);
                if (fakeData && fakeData.length > 0) {
                    myRankData = fakeData[0];
                    myIndex = "..."; 
                    
                    if (window.fetchMyExactRank) {
                        window.fetchMyExactRank(type).then(exactRank => {
                            myIndex = exactRank;
                            if (myRankContainer) myRankContainer.innerHTML = getRankStickyCells(myRankData, myIndex, type);
                            if (myRankContainer) myRankContainer.onclick = () => window.openProfile(null);
                        });
                    }
                }
            }
        }
    }
    
    if(myRankContainer && myRankData === null){
        myRankContainer.style.display = 'none';
    } else{
        if (myRankContainer && myRankData) { 
            myRankContainer.innerHTML = getRankStickyCells(myRankData, myIndex, type); 
            myRankContainer.onclick = () => {
                if (myIndex === "..." || typeof myIndex === 'string') window.openProfile(null);
                else window.openProfileFromRank(myIndex - 1);
            };
            myRankContainer.style.display = 'flex'; 
        }
    }
};

function getGoogleAvatarColor(name) {
    const palette = ['#7B1FA2','#E64A19','#388E3C','#1976D2','#D32F2F','#00796B'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return palette[Math.abs(hash) % palette.length];
}

function getRankTableCells(p, rank, type) {
    let flagCode = (p.flag || p.country || "un").toLowerCase();
    let flagHtml = (flagCode !== 'un') ? `<img src="https://flagcdn.com/24x18/${flagCode}.png">` : ``;
    let pName = p.name || "Player";
    
    let avatarHtml = "";
    if (p.avatar) {
        avatarHtml = `<img src="${p.avatar}" style="width: 34px; height: 34px; border-radius: 50%; object-fit: cover; border: 1px solid rgba(255,255,255,0.1);">`;
    } else if (pName.startsWith("Guest")) {
        avatarHtml = `<div style="width: 34px; height: 34px; border-radius: 50%; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); display: grid; place-items: center; font-weight: 900; color: #94a3b8; font-size: 14px;">${pName.charAt(0).toUpperCase()}</div>`;
    } else {
        avatarHtml = `<div style="width: 34px; height: 34px; border-radius: 50%; background: ${getGoogleAvatarColor(pName)}; display: grid; place-items: center; font-weight: 900; color: #fff; font-size: 14px;">${pName.charAt(0).toUpperCase()}</div>`;
    }

    let nameStyle = p.isMe ? `color: var(--accent-primary); font-weight: 900;` : `color: #fff; font-weight: 500;`;

    let userHtml = `<td class="user"><div class="user-wrap" style="display: flex; align-items: center; gap: 10px;">${avatarHtml}<span class="username" style="${nameStyle}">${pName}</span>${flagHtml}</div></td>`;
    let rankHtml = `<td class="rank"><span class="rank-badge">${rank}</span></td>`;
    
    let scoreHtml = "";
    if (type === 'daily-medals') {
        scoreHtml = `<td class="medal-val gold">${p.gold || 0}</td><td class="medal-val silver">${p.silver || 0}</td><td class="medal-val bronze">${p.bronze || 0}</td>`;
    } else {
        let val = (type === 'main') ? `${Math.max(0, (p.lv || 1) - 1)}` : (window.formatTimeHms ? window.formatTimeHms(p.time) : p.time);
        scoreHtml = `<td class="score" style="text-align:center">${val}</td>`;
    }
    return rankHtml + userHtml + scoreHtml;
}

function getRankStickyCells(p, rank, type) {
    let flagCode = (p.flag || p.country || "un").toLowerCase();
    let flagHtml = (flagCode !== 'un') ? `<img src="https://flagcdn.com/24x18/${flagCode}.png" style="width: 20px; border-radius: 2px; margin-left: 2px;">` : ``;
    let pName = p.name || "Player";
    
    let avatarHtml = "";
    if (p.avatar) {
        avatarHtml = `<img src="${p.avatar}" style="width: 30px; height: 30px; border-radius: 50%; object-fit: cover; border: 1px solid rgba(255,255,255,0.1);">`;
    } else if (pName.startsWith("Guest")) {
        avatarHtml = `<div style="width: 30px; height: 30px; border-radius: 50%; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.1); display: grid; place-items: center; font-weight: 900; color: #94a3b8; font-size: 12px;">${pName.charAt(0).toUpperCase()}</div>`;
    } else {
        avatarHtml = `<div style="width: 30px; height: 30px; border-radius: 50%; background: ${getGoogleAvatarColor(pName)}; display: grid; place-items: center; font-weight: 900; color: #fff; font-size: 12px;">${pName.charAt(0).toUpperCase()}</div>`;
    }

    let scorePart = "";
    if (type === 'daily-medals') {
        scorePart = `
            <div class="medal-group" style="flex:1">
                <div>${p.gold || 0}</div>
                <div>${p.silver || 0}</div>
                <div>${p.bronze || 0}</div>
            </div>`;
    } else {
        let val = (type === 'main') ? `${Math.max(0, (p.lv || 1) - 1)}` : (window.formatTimeHms ? window.formatTimeHms(p.time) : p.time);
        scorePart = `<div class="score-cell">${val}</div>`;
    }
    return `
        <div class="rank-cell" style="width:40px; text-align:center; font-weight:900;">${rank}</div>
        <div class="user-cell" style="display: flex; align-items: center; gap: 10px; flex: 1.5; margin-left:6px;">
            ${avatarHtml}
            <span class="username" style="white-space:nowrap;">${pName}</span>
            ${flagHtml}
        </div>
        ${scorePart}`;
}

// ==========================================
// 🚀 防冲突游戏引擎启动器 (The Ignition Key!)
// ==========================================
function bootGameEngine() {
    if(window.__engineBooted) return;
    window.__engineBooted = true;

    canvas = document.getElementById('gameCanvas'); 
    if (canvas) {
        ctx = canvas.getContext('2d');
        ['mousedown','touchstart'].forEach(e=>canvas.addEventListener(e,handleStart,{passive:false}));
        ['mousemove','touchmove'].forEach(e=>canvas.addEventListener(e,handleMove,{passive:false}));
        ['mouseup','touchend'].forEach(e=>window.addEventListener(e,handleEnd));
    }
    document.body.addEventListener('click', resumeAudioContext, {once:true});
    window.addEventListener('click', (e) => { if(e.target.classList.contains('modal-overlay')) { e.target.classList.remove('active'); } });
    
    if (window.initGameData) window.initGameData();
    try { switchView('view-home'); } catch(e) {} 
    
    // 重新点火渲染引擎！
    requestAnimationFrame(gameLoop); 
}

// 采用最安全的 DOMContentLoaded 监听，确保不会和 index.html 里的 onload 冲突
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootGameEngine);
} else {
    bootGameEngine();
}