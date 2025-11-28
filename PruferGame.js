/************************************************************
 *  PATCH 0 — CLEAN BASE ENGINE
 *  ---------------------------------------------------------
 *  - Prüfer-based memoryless dungeon graph
 *  - BFS grid embedding for minimap (visual only)
 *  - Current room navigation
 *  - Clean structure for future patches
 ************************************************************/

// -----------------------------------------------------------
// GLOBALS
// -----------------------------------------------------------
let n = 25;
let prufer = [];
let currentRoom = 1;

let treeEdges = [];        // Visualization only
let adj = {};              // Derived adjacency for grid layout only
let gridPos = {};          // room → {gx, gy}
let cellSize = 35;

let neighborClickable = {}; // For UI
let showTree = true;


// -----------------------------------------------------------
// PRNG HELPER (patch-ready)
// -----------------------------------------------------------
// Optional: Replace with a seedable PRNG in Patch 3
function rnd(min, max){ return random(min, max); }


// -----------------------------------------------------------
// 1. PRÜFER CODE GENERATION
// -----------------------------------------------------------
function randomPrufer(n) {
  let seq = [];
  for (let i = 0; i < n - 2; i++) {
    seq.push(int(rnd(1, n + 1)));
  }
  return seq;
}


// -----------------------------------------------------------
// 2. MEMORYLESS DEGREE + LEAF RECONSTRUCTION
// -----------------------------------------------------------
function getNeighbors(prufer, n, target) {
  let degree = new Array(n + 1).fill(1);
  for (let v of prufer) degree[v]++;

  let leaves = [];
  for (let i = 1; i <= n; i++) if (degree[i] === 1) leaves.push(i);
  leaves.sort((a, b) => a - b);

  let neighbors = [];

  for (let p of prufer) {
    let leaf = leaves.shift();

    if (leaf === target) neighbors.push(p);
    if (p === target) neighbors.push(leaf);

    degree[leaf]--;
    degree[p]--;

    if (degree[p] === 1) {
      // Insert sorted
      let pos = 0;
      while (pos < leaves.length && leaves[pos] < p) pos++;
      leaves.splice(pos, 0, p);
    }
  }

  // Final two leaves
  let a = leaves[0], b = leaves[1];
  if (a === target) neighbors.push(b);
  if (b === target) neighbors.push(a);

  return neighbors;
}


// -----------------------------------------------------------
// 3. BUILD FULL EDGE LIST (visual only)
// -----------------------------------------------------------
function buildTreeEdges(prufer, n) {
  let degree = new Array(n + 1).fill(1);
  for (let v of prufer) degree[v]++;

  let leaves = [];
  for (let i = 1; i <= n; i++) if (degree[i] === 1) leaves.push(i);
  leaves.sort((a, b) => a - b);

  let edges = [];

  for (let p of prufer) {
    let leaf = leaves.shift();
    edges.push([leaf, p]);

    degree[leaf]--;
    degree[p]--;

    if (degree[p] === 1) {
      let pos = 0;
      while (pos < leaves.length && leaves[pos] < p) pos++;
      leaves.splice(pos, 0, p);
    }
  }

  edges.push(leaves); // last two

  return edges;
}


// -----------------------------------------------------------
// 4. GRID EMBEDDING FOR MINIMAP
// -----------------------------------------------------------
function embedIntoGrid(edges) {
  // Reset adjacency
  for (let i = 1; i <= n; i++) adj[i] = [];
  for (let [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }

  // Reset grid
  gridPos = {};
  let occupied = {};

  function mark(gx, gy, id) {
    gridPos[id] = { gx, gy };
    occupied[`${gx},${gy}`] = true;
  }

  // BFS placement
  mark(0, 0, 1);
  let Q = [1];
  let visited = new Set([1]);

  const dirs = [
    [0, -1], [1, 0], [0, 1], [-1, 0]
  ];

  while (Q.length > 0) {
    let v = Q.shift();
    let { gx, gy } = gridPos[v];

    for (let u of adj[v]) {
      if (!visited.has(u)) {
        visited.add(u);

        let placed = false;
        let step = 1;

        while (!placed) {
          for (let [dx, dy] of dirs) {
            let tx = gx + dx * step;
            let ty = gy + dy * step;
            if (!occupied[`${tx},${ty}`]) {
              mark(tx, ty, u);
              placed = true;
              break;
            }
          }
          step++;
        }

        Q.push(u);
      }
    }
  }
}


// -----------------------------------------------------------
// 5. ROOM RENDERING (PATCH-ready)
// -----------------------------------------------------------
function drawRoom(id) {
  push();
  translate(200, 300);

  randomSeed(id * 1234567);

  // Main chamber
  noStroke();
  fill(40, 40, 70);
  ellipse(0, 0, 280, 280);

  // Decoration
  stroke(200);
  for (let i = 0; i < 6; i++) {
    let a = rnd(0, TWO_PI);
    let r = rnd(40, 120);
    line(0, 0, r * cos(a), r * sin(a));
  }

  // Room label
  fill(255);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(32);
  text("Room " + id, 0, 0);

  pop();
}


// -----------------------------------------------------------
// 6. NEIGHBOR DRAWING AND CLICKABLE UI
// -----------------------------------------------------------
function drawNeighbors(neighbors) {
  neighborClickable = {};

  push();
  translate(200, 300);

  neighbors.forEach((v, i) => {
    let angle = TWO_PI * (i / neighbors.length);
    let x = 150 * cos(angle);
    let y = 150 * sin(angle);

    stroke(180);
    strokeWeight(3);
    line(0, 0, x, y);

    fill(255);
    textSize(22);
    textAlign(CENTER, CENTER);
    text(v, x, y);

    // Screen coords for clicks
    neighborClickable[v] = {
      x: 200 + x,
      y: 300 + y,
      radius: 20
    };
  });

  pop();
}


// -----------------------------------------------------------
// 7. MINIMAP TREE DRAWING
// -----------------------------------------------------------
function drawFullTree() {
  // Compute bounding box
  let minGX = +9999, maxGX = -9999;
  let minGY = +9999, maxGY = -9999;

  for (let i = 1; i <= n; i++) {
    let p = gridPos[i];
    if (!p) continue;

    minGX = min(minGX, p.gx);
    maxGX = max(maxGX, p.gx);
    minGY = min(minGY, p.gy);
    maxGY = max(maxGY, p.gy);
  }

  let pad = 30;
  let mapShiftX = 50;

  let w = (maxGX - minGX + 1) * cellSize;
  let h = (maxGY - minGY + 1) * cellSize;

  let startX = width - w - pad - mapShiftX;
  let startY = (height - h) / 2;

  // Draw edges
  stroke(120);
  strokeWeight(3);

  for (let [a, b] of treeEdges) {
    let A = gridPos[a];
    let B = gridPos[b];

    let x1 = startX + (A.gx - minGX) * cellSize;
    let y1 = startY + (A.gy - minGY) * cellSize;
    let x2 = startX + (B.gx - minGX) * cellSize;
    let y2 = startY + (B.gy - minGY) * cellSize;

    line(x1, y1, x2, y1);
    line(x2, y1, x2, y2);
  }

  // Draw nodes
  for (let i = 1; i <= n; i++) {
    let p = gridPos[i];
    let x = startX + (p.gx - minGX) * cellSize;
    let y = startY + (p.gy - minGY) * cellSize;

    if (i === currentRoom) {
      fill(255, 0, 0);
    } else {
      // biome color
      switch (biome[i]) {
        case "entrance":       fill(200, 220, 255); break;
        case "crypt":          fill(120, 120, 160); break;
        case "fungus":         fill(0, 200, 130); break;
        case "lava":           fill(255, 80, 20); break;
        case "deep_ruins":     fill(180, 180, 0); break;
        case "ancient_city":   fill(180, 180, 220); break;
        case "mystic_grove":   fill(140, 0, 200); break;
        case "cavern_forest":  fill(40, 180, 70); break;
        case "crossroads":     fill(200, 160, 40); break;
        default:               fill(180);
      }
    }
    stroke(40);
    ellipse(x, y, 22, 22);

    fill(0);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(12);
    text(i, x, y);
  }
}


// -----------------------------------------------------------
// 8. INPUT HANDLERS
// -----------------------------------------------------------
function mousePressed() {
  for (let id in neighborClickable) {
    let p = neighborClickable[id];
    let d = dist(mouseX, mouseY, p.x, p.y);
    if (d < p.radius) {
      currentRoom = int(id);

      // Future patches hook:
      // onEnterRoom(id);

      break;
    }
  }
}

function keyPressed() {
  if (key === 'T' || key === 't') {
    showTree = !showTree;
  }

  // Press R to enter seed manually
  if (key === 'R' || key === 'r') {
    let s = prompt("Enter a world seed (integer):", worldSeed);

    if (s !== null) {
      let seedInt = parseInt(s);
      if (!isNaN(seedInt)) {
        regenerateWorld(seedInt);
        currentRoom = 1;
        console.log("World regenerated with seed:", seedInt);
      } else {
        console.log("Invalid seed input:", s);
      }
    }
  }
}



/************************************************************
 * PATCH 1 — GRAPH METRICS
 * ----------------------------------------------------------
 * This module computes:
 *  - BFS depths
 *  - Parents
 *  - Subtree sizes
 *  - Heights
 *  - Eccentricities
 *  - Diameter + endpoints
 *  - Centroids
 *
 * All structures derived ON DEMAND using memoryless neighbor
 * decoding. No adjacency list is stored permanently.
 ************************************************************/

// Global metric structures
let depthArr = {};
let parentArr = {};
let subtreeSize = {};
let heightArr = {};
let eccentricity = {};

let diameterValue = 0;
let diameterEnds = [];   // [u, v]
let centroidNodes = [];  // 1 or 2 nodes


//------------------------------------------------------------
// 1. BFS FROM ROOT (room 1 by default)
//------------------------------------------------------------
function computeDepths() {
  let Q = [1];
  depthArr = {};
  parentArr = {};

  depthArr[1] = 0;
  parentArr[1] = null;

  while (Q.length > 0) {
    let v = Q.shift();

    let neighbors = getNeighbors(prufer, n, v);

    for (let u of neighbors) {
      if (!(u in depthArr)) {
        depthArr[u] = depthArr[v] + 1;
        parentArr[u] = v;
        Q.push(u);
      }
    }
  }
}


//------------------------------------------------------------
// 2. COMPUTE SUBTREE SIZES (rooted at 1)
//------------------------------------------------------------
function computeSubtreeSizes() {
  subtreeSize = {};
  for (let i = 1; i <= n; i++) subtreeSize[i] = 1;

  // Order nodes by descending depth
  let order = Object.keys(depthArr)
    .map(x => int(x))
    .sort((a, b) => depthArr[b] - depthArr[a]);

  for (let v of order) {
    let p = parentArr[v];
    if (p !== null) subtreeSize[p] += subtreeSize[v];
  }
}


//------------------------------------------------------------
// 3. NODE HEIGHTS = max distance to any descendant
//------------------------------------------------------------
function computeHeights() {
  heightArr = {};
  for (let i = 1; i <= n; i++) heightArr[i] = 0;

  let order = Object.keys(depthArr)
    .map(x => int(x))
    .sort((a, b) => depthArr[b] - depthArr[a]);

  for (let v of order) {
    let p = parentArr[v];
    if (p !== null) heightArr[p] = max(heightArr[p], heightArr[v] + 1);
  }
}


//------------------------------------------------------------
// 4. ECCENTRICITY = max distance to any node
//------------------------------------------------------------
function computeEccentricity() {
  eccentricity = {};

  // Helper: BFS from a given node (memoryless)
  function bfsDistances(start) {
    let dist = {};
    let Q = [start];
    dist[start] = 0;

    while (Q.length > 0) {
      let v = Q.shift();
      for (let u of getNeighbors(prufer, n, v)) {
        if (!(u in dist)) {
          dist[u] = dist[v] + 1;
          Q.push(u);
        }
      }
    }
    return dist;
  }

  for (let i = 1; i <= n; i++) {
    let dist = bfsDistances(i);
    let ecc = 0;
    for (let j = 1; j <= n; j++) ecc = max(ecc, dist[j]);
    eccentricity[i] = ecc;
  }
}


//------------------------------------------------------------
// 5. DIAMETER (two BFS method)
//------------------------------------------------------------
function computeDiameter() {
  // BFS from arbitrary node (1)
  function bfsFarthest(start) {
    let Q = [start];
    let dist = {};
    dist[start] = 0;
    let far = start;

    while (Q.length > 0) {
      let v = Q.shift();
      if (dist[v] > dist[far]) far = v;

      for (let u of getNeighbors(prufer, n, v)) {
        if (!(u in dist)) {
          dist[u] = dist[v] + 1;
          Q.push(u);
        }
      }
    }
    return { farthest: far, distances: dist };
  }

  let res1 = bfsFarthest(1);
  let u = res1.farthest;

  let res2 = bfsFarthest(u);
  let v = res2.farthest;

  diameterValue = res2.distances[v];
  diameterEnds = [u, v];
}


//------------------------------------------------------------
// 6. CENTROID(S) = nodes with largest subtree ≤ n/2
//------------------------------------------------------------
function computeCentroids() {
  centroidNodes = [];

  for (let v = 1; v <= n; v++) {
    let isCentroid = true;

    let largestComp = n - subtreeSize[v]; // parent-side

    for (let u of getNeighbors(prufer, n, v)) {
      if (parentArr[u] === v) {
        largestComp = max(largestComp, subtreeSize[u]);
      }
    }

    if (largestComp <= n / 2) centroidNodes.push(v);
  }
}


//------------------------------------------------------------
// 7. CONVENIENCE — PATH FROM NODE TO ROOT
//------------------------------------------------------------
function pathToRoot(v) {
  let path = [];
  while (v !== null) {
    path.push(v);
    v = parentArr[v];
  }
  return path;
}


//------------------------------------------------------------
// MAIN GRAPH-METRICS PIPELINE
//------------------------------------------------------------
function computeAllGraphMetrics() {
  computeDepths();
  computeSubtreeSizes();
  computeHeights();
  computeDiameter();
  computeCentroids();
  computeEccentricity();
}

/************************************************************
 * PATCH 2 — PROCEDURAL BIOMES
 * ----------------------------------------------------------
 * Biomes are derived from:
 *   - depth
 *   - degree
 *   - subtree size
 *   - eccentricity
 *   - Prüfer code structure
 *   - diameter endpoints
 *   - centroid distance
 *
 * Stored in: biome[v] = string
 ************************************************************/

let biome = {};   // room → biome string


//------------------------------------------------------------
// COMPUTE DEGREE DIRECTLY FROM PRÜFER CODE (no graph stored)
//------------------------------------------------------------
function computeDegreeDistribution() {
  let degree = new Array(n + 1).fill(1);
  for (let v of prufer) degree[v]++;
  return degree;
}


//------------------------------------------------------------
// Prüfer local pattern score: counts consecutive occurrences
//------------------------------------------------------------
function pruferPatternScore(v) {
  let score = 0;
  for (let i = 0; i < prufer.length - 1; i++) {
    if (prufer[i] === v && prufer[i + 1] === v) score++;
  }
  return score;
}


//------------------------------------------------------------
// Main biome generator
//------------------------------------------------------------
function assignBiomes() {
  biome = {};

  const degree = computeDegreeDistribution();

  // Useful references
  let [dA, dB] = diameterEnds;      // diameter endpoints
  let cands = centroidNodes;        // centroids
  let centroid = cands[0];          // pick first (or handle 2 later)

  // Compute depth zones
  let maxDepth = 0;
  for (let i = 1; i <= n; i++) maxDepth = max(maxDepth, depthArr[i]);

  for (let v = 1; v <= n; v++) {

    let d = depthArr[v];
    let deg = degree[v];
    let sub = subtreeSize[v];
    let ecc = eccentricity[v];

    let toCentroid = abs(depthArr[v] - depthArr[centroid]);
    let pattern = pruferPatternScore(v);

    // ------------------------------------------------------
    // RULESET: Decide biome
    // ------------------------------------------------------

    // 1. ENTRANCE ZONE (near depth 0–1)
    if (d <= 1) {
      biome[v] = "entrance";
      continue;
    }

    // 2. DIAMETER END-CAPS → BOSSES / RUINS / FROZEN
    if (v === dA || v === dB) {
      biome[v] = "deep_ruins";
      continue;
    }

    // 3. HIGH DEGREE HUBS → RUINS / CITY
    if (deg >= 4) {
      biome[v] = "ancient_city";
      continue;
    }

    // 4. Prüfer repetition → MAGICAL / MYSTIC
    if (pattern >= 1) {
      biome[v] = "mystic_grove";
      continue;
    }

    // 5. LARGE SUBTREES → FOREST / CAVES
    if (sub >= n * 0.15) {
      biome[v] = "cavern_forest";
      continue;
    }

    // 6. NEAR CENTROID → CROSSROADS / MARKET
    if (toCentroid <= 1) {
      biome[v] = "crossroads";
      continue;
    }

    // 7. DEPTH-BASED THEMES
    let ratio = d / maxDepth;

    if (ratio < 0.33) biome[v] = "crypt";
    else if (ratio < 0.66) biome[v] = "fungus";
    else biome[v] = "lava";

    // 8. FALLBACK (should never trigger)
    if (!biome[v]) biome[v] = "neutral";
  }
}

/************************************************************
 * PATCH 3 — DETERMINISTIC WORLD SEEDS
 * ----------------------------------------------------------
 * We introduce:
 *   - mulberry32() deterministic RNG
 *   - seededRandom(), seededRandomInt()
 *   - deterministic Prüfer generator
 *   - deterministic room decoration
 *   - regenerateWorld(seed)
 ************************************************************/

let worldSeed = 121311;      // default
let rngState = null;        // current RNG function


//------------------------------------------------------------
// DETERMINISTIC PRNG — mulberry32
//------------------------------------------------------------
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
}


//------------------------------------------------------------
// Seed the PRNG globally
//------------------------------------------------------------
function setSeed(seed) {
  worldSeed = seed;
  rngState = mulberry32(seed);
}


//------------------------------------------------------------
// Deterministic random number helpers
//------------------------------------------------------------
function seededRandom() {
  return rngState();
}

function seededRandomInt(a, b) {
  // returns int in [a, b]
  return Math.floor(seededRandom() * (b - a + 1)) + a;
}


//------------------------------------------------------------
// Deterministic Prüfer code generator
//------------------------------------------------------------
function seededPrufer(n) {
  let seq = [];
  for (let i = 0; i < n - 2; i++) {
    seq.push(seededRandomInt(1, n));
  }
  return seq;
}


//------------------------------------------------------------
// Override drawRoom() randomness with seeded randomness
//------------------------------------------------------------
function drawRoom(id) {
  push();
  translate(200, 300);

  // deterministic pattern
  let localSeed = worldSeed + id * 99991;
  let localRNG = mulberry32(localSeed);

  function lr() { return localRNG(); }

  noStroke();
  fill(40, 40, 70);
  ellipse(0, 0, 280, 280);

  stroke(200, 50, 50);
  for (let i = 0; i < 6; i++) {
    let a = lr() * TWO_PI;
    let r = 40 + lr() * 80;
    line(0, 0, r * cos(a), r * sin(a));
  }

  noStroke();
  fill(255);
  textAlign(CENTER, CENTER);
  textSize(32);
  text("Room " + id, 0, 0);

  pop();
}


//------------------------------------------------------------
// FULL WORLD REGENERATION HOOK
//------------------------------------------------------------
function regenerateWorld(seed) {
  setSeed(seed);

  // generate Prüfer code deterministically
  prufer = seededPrufer(n);

  // rebuild everything consistently
  treeEdges = buildTreeEdges(prufer, n);
  embedIntoGrid(treeEdges);

  computeAllGraphMetrics();
  assignBiomes();
}



// -----------------------------------------------------------
// 9. SETUP + MAIN LOOP
// -----------------------------------------------------------
function setup() {
  createCanvas(1000, 600);

  prufer = randomPrufer(n);
  treeEdges = buildTreeEdges(prufer, n);
  embedIntoGrid(treeEdges);

  computeAllGraphMetrics();
  assignBiomes();
  regenerateWorld(worldSeed);
}


function draw() {
  background(20);

  drawRoom(currentRoom);

  let neighbors = getNeighbors(prufer, n, currentRoom);
  drawNeighbors(neighbors);

  fill(255);
  textAlign(LEFT, TOP);
  text("Click neighbors to move.\nPress T to toggle map.\nPrüfer: " + prufer.join(","), 10, 10);

  if (showTree) drawFullTree();
}