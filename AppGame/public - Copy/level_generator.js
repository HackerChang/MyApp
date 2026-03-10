const fs = require('fs');
const path = require('path');

const levelsFilePath = path.join(__dirname, 'levels.json');
let existingLevels = [];

// 🛑 核心修复：绝对的颜色上限！
const MAX_COLORS = 20; 

// 1. 智能读取与自动清理
try {
    existingLevels = JSON.parse(fs.readFileSync(levelsFilePath, 'utf8'));
    
    // 🧹 自动清理：扫描并剔除所有颜色超过 20 种的变态关卡！
    let originalCount = existingLevels.length;
    existingLevels = existingLevels.filter(lvl => lvl.paths.length <= MAX_COLORS);
    
    if(originalCount > existingLevels.length) {
        console.log(`🧹 已自动清理 ${originalCount - existingLevels.length} 个“颜色超标”的变态关卡！`);
    }
    console.log(`✅ 成功读取现有健康的 ${existingLevels.length} 关。`);
} catch (e) {
    console.log('⚠️ 未找到 levels.json，将创建全新的题库。');
}

// 2. 设定每次运行新增的关卡数量
const LEVELS_TO_ADD = 150; // 👈 每次无脑追加 150 关 (完美凑齐 5 页)

const startLevel = existingLevels.length > 0 ? Math.max(...existingLevels.map(l => l.id)) + 1 : 1;
const endLevel = startLevel + LEVELS_TO_ADD - 1;

// 关卡难度池
const RANDOM_POOL = [
    { w: 8,  h: 12, minDist: 4, minColors: 7, weight: 30 },
    { w: 10, h: 15, minDist: 5, minColors: 9, weight: 50 },
    { w: 12, h: 18, minDist: 6, minColors: 11, weight: 20 } 
];

function pickRandomConfig() {
    let totalWeight = RANDOM_POOL.reduce((sum, item) => sum + item.weight, 0);
    let random = Math.random() * totalWeight;
    for (let item of RANDOM_POOL) {
        random -= item.weight;
        if (random <= 0) return item;
    }
    return RANDOM_POOL[0];
}

// =========================================================
// 🧠 核心算法 (增加 MAX_COLORS 限制)
// =========================================================
function generateOneLevel(w, h, minDist, minColors) {
    let success = false;
    let attempts = 0;
    let result = null;

    while (!success && attempts < 300) {
        attempts++;
        try {
            let grid = Array(h).fill().map(() => Array(w).fill(0));
            let colorId = 1;
            let paths = [];
            let bridges = [];

            // 预埋十字桥
            let numBridges = Math.random() > 0.5 ? (Math.random() > 0.8 ? 2 : 1) : 0;
            for (let i = 0; i < numBridges; i++) {
                let bx = Math.floor(Math.random() * (w - 6)) + 3;
                let by = Math.floor(Math.random() * (h - 6)) + 3;
                if (grid[by][bx]!==0 || grid[by][bx-1]!==0 || grid[by][bx+1]!==0 || grid[by-1][bx]!==0 || grid[by+1][bx]!==0) continue;

                bridges.push({x: bx, y: by});
                grid[by][bx] = -1; 

                let p1 = [{x: bx-1, y: by}, {x: bx, y: by}, {x: bx+1, y: by}];
                grid[by][bx-1] = colorId; grid[by][bx+1] = colorId;
                paths.push({ id: colorId, cells: p1 }); colorId++;

                let p2 = [{x: bx, y: by-1}, {x: bx, y: by}, {x: bx, y: by+1}];
                grid[by-1][bx] = colorId; grid[by+1][bx] = colorId;
                paths.push({ id: colorId, cells: p2 }); colorId++;
            }

            for (let p of paths) {
                extendBridgePath(p.cells, grid, w, h, p.id);
                extendBridgePath(p.cells, grid, w, h, p.id); 
            }

            // 🌟 修复 1：生成主线时，不能超过 MAX_COLORS
            let failures = 0;
            while (failures < 30 && paths.length < MAX_COLORS) {
                let path = generatePath(grid, w, h, minDist);
                if (path) {
                    applyPath(grid, path, colorId);
                    paths.push({ id: colorId, cells: path });
                    colorId++;
                    failures = 0;
                } else failures++;
                if (countEmpty(grid) < (w * h * 0.1)) break;
            }

            // 🌟 修复 2：缝隙填充时，绝对不能超过 MAX_COLORS
            let fillRetries = 15;
            while (countEmpty(grid) > 0 && fillRetries > 0 && paths.length < MAX_COLORS) {
                let path = generatePath(grid, w, h, 2); 
                if (path) {
                    applyPath(grid, path, colorId);
                    paths.push({ id: colorId, cells: path });
                    colorId++;
                } else fillRetries--;
            }

            let stones = [];
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === 0) stones.push({x, y});
            
            let colorIndices = Array.from({length: paths.length}, (_, i) => i);
            shuffleArray(colorIndices);

            let finalPaths = paths.map((p, index) => ({
                p1: p.cells[0], p2: p.cells[p.cells.length - 1], id: p.id,
                colorIndex: colorIndices[index], solution: p.cells
            }));

            let constraints = generateConstraints(finalPaths);

            let stoneRatio = stones.length / (w * h);
            // 🌟 修复 3：校验时，确保最终路线数量 <= 20
            if (finalPaths.length >= minColors && finalPaths.length <= MAX_COLORS && stoneRatio < 0.09) {
                success = true;
                result = { width: w, height: h, bridges: bridges.length > 0 ? bridges : undefined, paths: finalPaths, stones: stones, constraints: constraints };
            }
        } catch (e) {}
    }
    return result || generateOneLevel(w, h, minDist, minColors);
}

function extendBridgePath(path, grid, w, h, id) {
    for(let i=0; i<15; i++) {
        let extendFront = Math.random() > 0.5;
        let curr = extendFront ? path[0] : path[path.length - 1];
        let lastDir = path.length > 1 ? (extendFront ? {x: path[0].x-path[1].x, y: path[0].y-path[1].y} : {x: path[path.length-1].x-path[path.length-2].x, y: path[path.length-1].y-path[path.length-2].y}) : {x:0, y:0};

        let moves = [];
        [[0,-1],[0,1],[-1,0],[1,0]].forEach(d => {
            let nx=curr.x+d[0], ny=curr.y+d[1];
            if(nx>=0 && nx<w && ny>=0 && ny<h && grid[ny][nx]===0) {
                if (createsClump(path, nx, ny)) return;
                let weight = 10;
                if(d.x===lastDir.x && d.y===lastDir.y) weight += 50; 
                let neighbors = 0;
                [[0,-1],[0,1],[-1,0],[1,0]].forEach(dd=>{
                    let nnx=nx+dd[0], nny=ny+dd[1];
                    if(nnx>=0 && nnx<w && nny>=0 && nny<h && grid[nny][nnx]!==0 && grid[nny][nnx]!==id && grid[nny][nnx]!==-1) neighbors++;
                });
                weight += neighbors * 5;
                moves.push({x:nx, y:ny, w:weight});
            }
        });

        if (moves.length === 0) break;
        let r = Math.random() * moves.reduce((a,b)=>a+b.w, 0);
        let next = moves[0];
        for(let m of moves) { r-=m.w; if(r<=0) { next=m; break; } }

        grid[next.y][next.x] = id;
        if (extendFront) path.unshift({x:next.x, y:next.y}); else path.push({x:next.x, y:next.y});
    }
}

function generatePath(grid, w, h, minD) {
    let start = findEmpty(grid, w, h); if(!start) return null;
    let path = [start]; 
    let visited = new Set([`${start.x},${start.y}`]); 
    let curr = start; let lastDir = {x:0, y:0};
    
    while(true) {
        let moves = [];
        [[0,-1],[0,1],[-1,0],[1,0]].forEach(d => {
            let nx=curr.x+d[0], ny=curr.y+d[1];
            if(nx>=0 && nx<w && ny>=0 && ny<h && grid[ny][nx]===0 && !visited.has(`${nx},${ny}`)) {
                if (createsClump(path, nx, ny)) return; 
                let weight = 10;
                if(d.x===lastDir.x && d.y===lastDir.y) weight+=50; 
                let neighbors = 0;
                [[0,-1],[0,1],[-1,0],[1,0]].forEach(dd=>{
                    let nnx=nx+dd[0], nny=ny+dd[1];
                    if(nnx<0||nnx>=w||nny<0||nny>=h||(grid[nny][nnx]!==0 && grid[nny][nnx]!==-1)) neighbors++;
                });
                weight += neighbors * 5; 
                moves.push({x:nx, y:ny, w:weight});
            }
        });
        if(moves.length===0) break;
        
        let total = moves.reduce((a,b)=>a+b.w, 0);
        let r = Math.random()*total;
        let next = moves[0];
        for(let m of moves) { r-=m.w; if(r<=0) { next=m; break; } }
        
        lastDir = {x:next.x-curr.x, y:next.y-curr.y};
        path.push({x:next.x, y:next.y}); visited.add(`${next.x},${next.y}`); curr = next;
    }
    let end = path[path.length-1];
    if (Math.abs(start.x-end.x)+Math.abs(start.y-end.y) < minD) return null;
    return path;
}

function createsClump(currentPath, x, y) {
    const has = (tx, ty) => currentPath.some(p => p.x === tx && p.y === ty);
    if (has(x-1, y) && has(x, y-1) && has(x-1, y-1)) return true;
    if (has(x+1, y) && has(x, y-1) && has(x+1, y-1)) return true;
    if (has(x-1, y) && has(x, y+1) && has(x-1, y+1)) return true;
    if (has(x+1, y) && has(x, y+1) && has(x+1, y+1)) return true;
    return false;
}

function applyPath(grid, path, id) { path.forEach(p => grid[p.y][p.x] = id); }
function findEmpty(grid, w, h) { for(let i=0;i<50;i++) { let x=Math.floor(Math.random()*w), y=Math.floor(Math.random()*h); if(grid[y][x]===0) return {x,y}; } for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(grid[y][x]===0) return {x,y}; return null; }
function countEmpty(grid) { let c=0; for(let r of grid) for(let v of r) if(v===0) c++; return c; }
function shuffleArray(array) { for (let i = array.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [array[i], array[j]] = [array[j], array[i]]; } }

function generateConstraints(allPaths) {
    let cons = [];
    allPaths.forEach(p => {
        let path = p.solution;
        let start = path[0], end = path[path.length-1];
        for (let i = 1; i < path.length - 1; i++) {
            let prev = path[i-1], curr = path[i], next = path[i+1];
            let needs = false;
            [[0,-1],[0,1],[-1,0],[1,0]].forEach(d => {
                let nx = curr.x + d[0], ny = curr.y + d[1];
                let isStart = (nx===start.x && ny===start.y);
                let isEnd = (nx===end.x && ny===end.y);
                if ((isStart || isEnd) && !(nx===prev.x && ny===prev.y) && !(nx===next.x && ny===next.y)) needs = true;
            });
            if (needs) {
                let type = getConstraintType(prev, curr, next);
                if(type) cons.push({x:curr.x, y:curr.y, type:type});
            }
        }
    });
    return cons;
}
function getConstraintType(prev, curr, next) {
    if (prev.x === next.x) return 'v'; if (prev.y === next.y) return 'h';
    let n = [prev, next];
    let T = n.some(p=>p.y<curr.y), B = n.some(p=>p.y>curr.y), L = n.some(p=>p.x<curr.x), R = n.some(p=>p.x>curr.x);
    if(T&&L) return 'tl'; if(T&&R) return 'tr'; if(B&&L) return 'bl'; if(B&&R) return 'br';
    return null;
}

// ==========================================
// 🚀 批量生成入口
// ==========================================
console.log(`🚀 开始执行智能生成任务...`);

for (let currentLevel = startLevel; currentLevel <= endLevel; currentLevel++) {
    let config = pickRandomConfig();
    let levelData = generateOneLevel(config.w, config.h, config.minDist, config.minColors);
    
    // 因为前面删除了坏档，这里的 ID 需要重新排个序，防止出现断层
    levelData.id = existingLevels.length + 1; 
    
    existingLevels.push(levelData);
    if(levelData.id % 20 === 0) console.log(`已完美生成至第 ${levelData.id} 关...`);
}

fs.writeFileSync(levelsFilePath, JSON.stringify(existingLevels, null, 2));
console.log(`🎉 生产完毕！成功追加了 ${LEVELS_TO_ADD} 关。目前总题库稳定在：${existingLevels.length} 关！`);