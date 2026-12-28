
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const COLORS = [
  "#398fe0", // Player
  "#65bd79", // BOT 1
  "#f29a48", // BOT 2
  "#a77cce"  // BOT 3
];

const NEUTRAL = "#e8dfcf";

const MAX_RESOURCE = 5;
const MIN_RESOURCE = 0.5;

// 2秒ごとに資源+1
const PRODUCTION_INTERVAL = 2;

const BALL_SPEED = 0.32;

let width, height;
let lastTime = 0;
let botTimer = 0;
let gameOver = false;

// ==========================
// 陣地
// ==========================

// ==========================
// ランダムマップ生成
// ==========================

const NODE_COUNT = 13;
const MAX_CONNECTIONS = 3;

function generatePositions() {
  const positions = [];
  const minDistance = 0.14;

  let attempts = 0;

  while (positions.length < NODE_COUNT && attempts < 50000) {
    attempts++;

    const point = {
      x: 0.10 + Math.random() * 0.80,
      y: 0.10 + Math.random() * 0.80
    };

    const valid = positions.every(p =>
      Math.hypot(p.x - point.x, p.y - point.y) >= minDistance
    );

    if (valid) positions.push(point);
  }

  // ランダム配置に失敗した場合は格子状に配置
  if (positions.length < NODE_COUNT) {
    positions.length = 0;

    const cells = [];

    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        cells.push({ x, y });
      }
    }

    cells.sort(() => Math.random() - 0.5);

    for (let i = 0; i < NODE_COUNT; i++) {
      const cell = cells[i];

      positions.push({
        x: 0.125 + cell.x * 0.25 + (Math.random() - 0.5) * 0.04,
        y: 0.125 + cell.y * 0.25 + (Math.random() - 0.5) * 0.04
      });
    }
  }

  return positions;
}
// ==========================
// 初期勢力をランダム配置
// ==========================

function assignOwners(positions) {

  const owners = Array(NODE_COUNT).fill(-1);

  // 最初の勢力をランダムに選ぶ
  const selected = [
    Math.floor(Math.random() * NODE_COUNT)
  ];

  // 残り3勢力は、既存の勢力から
  // できるだけ離れた陣地を選ぶ
  while (selected.length < 4) {

    let bestIndex = -1;
    let bestDistance = -1;

    for (let i = 0; i < NODE_COUNT; i++) {

      if (selected.includes(i)) continue;

      const minDist = Math.min(
        ...selected.map(index =>
          Math.hypot(
            positions[i].x - positions[index].x,
            positions[i].y - positions[index].y
          )
        )
      );

      if (minDist > bestDistance) {
        bestDistance = minDist;
        bestIndex = i;
      }
    }

    selected.push(bestIndex);
  }

  // プレイヤーとBOT3人を配置
  selected.forEach((index, i) => {
    owners[index] = i;
  });

  return owners;
}

// ==========================
// 道の交差判定
// ==========================

function segmentsCross(a, b, c, d) {

  const cross = (p1, p2, p3) => {

    return (
      (p2.x - p1.x) * (p3.y - p1.y) -
      (p2.y - p1.y) * (p3.x - p1.x)
    );
  };

  const ab1 = cross(a, b, c);
  const ab2 = cross(a, b, d);
  const cd1 = cross(c, d, a);
  const cd2 = cross(c, d, b);

  return (
    ab1 * ab2 < 0 &&
    cd1 * cd2 < 0
  );
}

// ==========================
// 道をランダム生成
// ==========================

function generateEdges(positions) {
  const result = [];
  const degree = Array(NODE_COUNT).fill(0);

  function addEdge(a, b) {
    if (degree[a] >= MAX_CONNECTIONS) return false;
    if (degree[b] >= MAX_CONNECTIONS) return false;

    if (result.some(e =>
      (e.a === a && e.b === b) ||
      (e.a === b && e.b === a)
    )) return false;

    // 既存の道との交差を確認
    for (const edge of result) {
      if (
        edge.a === a || edge.a === b ||
        edge.b === a || edge.b === b
      ) continue;

      if (segmentsCross(
        positions[a],
        positions[b],
        positions[edge.a],
        positions[edge.b]
      )) {
        return false;
      }
    }

    result.push({
      id: result.length,
      a,
      b
    });

    degree[a]++;
    degree[b]++;

    return true;
  }

  // 陣地の中心を計算
  const center = {
    x: positions.reduce((s, p) => s + p.x, 0) / NODE_COUNT,
    y: positions.reduce((s, p) => s + p.y, 0) / NODE_COUNT
  };

  // 中心からの角度順に並べる
  const order = positions
    .map((p, i) => ({
      index: i,
      angle: Math.atan2(
        p.y - center.y,
        p.x - center.x
      )
    }))
    .sort((a, b) => a.angle - b.angle)
    .map(p => p.index);

  // 全陣地を環状につなぐ
  for (let i = 0; i < NODE_COUNT; i++) {
    const a = order[i];
    const b = order[(i + 1) % NODE_COUNT];

    addEdge(a, b);
  }

  // 追加の道をランダムに作る
  const candidates = [];

  for (let a = 0; a < NODE_COUNT; a++) {
    for (let b = a + 1; b < NODE_COUNT; b++) {
      const distance = Math.hypot(
        positions[a].x - positions[b].x,
        positions[a].y - positions[b].y
      );

      if (distance < 0.42) {
        candidates.push({ a, b });
      }
    }
  }

  candidates.sort(() => Math.random() - 0.5);

  for (const edge of candidates) {
    if (Math.random() < 0.35) {
      addEdge(edge.a, edge.b);
    }
  }

  result.forEach((edge, i) => {
    edge.id = i;
  });

  return result;
}
  // ==========================
  // まず全陣地をつなぐ
  // ==========================

  const connected = [
    Math.floor(Math.random() * NODE_COUNT)
  ];

  const remaining = Array.from(
    { length: NODE_COUNT },
    (_, i) => i
  ).filter(i => !connected.includes(i));

  while (remaining.length > 0) {

    const candidates = [];

    for (const a of connected) {

      if (degree[a] >= MAX_CONNECTIONS) continue;

      for (const b of remaining) {

        if (degree[b] >= MAX_CONNECTIONS) continue;

        const distance = Math.hypot(
          positions[a].x - positions[b].x,
          positions[a].y - positions[b].y
        );

        candidates.push({
          a,
          b,
          distance
        });
      }
    }

    if (candidates.length === 0) {
      throw new Error("道の生成に失敗しました");
    }

    // 近い道を優先しつつランダム性を加える
    candidates.sort((a, b) =>
      a.distance - b.distance
    );

    const pool = candidates.slice(
      0,
      Math.min(5, candidates.length)
    );

    let added = false;

    // 交差しない接続を探す
    for (const candidate of pool) {

      if (addEdge(candidate.a, candidate.b)) {

        connected.push(candidate.b);

        remaining.splice(
          remaining.indexOf(candidate.b),
          1
        );

        added = true;
        break;
      }
    }

    // 接続できない場合は交差を許容して
    // 接続性を優先する
    if (!added) {

      const candidate = candidates[0];

      result.push({
        id: result.length,
        a: candidate.a,
        b: candidate.b
      });

      degree[candidate.a]++;
      degree[candidate.b]++;

      connected.push(candidate.b);

      remaining.splice(
        remaining.indexOf(candidate.b),
        1
      );
    }
  }

  // ==========================
  // 追加の道をランダムに作る
  // ==========================

  const possible = [];

  for (let a = 0; a < NODE_COUNT; a++) {

    for (let b = a + 1; b < NODE_COUNT; b++) {

      if (
        result.some(e =>
          e.a === a && e.b === b ||
          e.a === b && e.b === a
        )
      ) continue;

      const distance = Math.hypot(
        positions[a].x - positions[b].x,
        positions[a].y - positions[b].y
      );

      if (distance > 0.40) continue;

      possible.push({ a, b });
    }
  }

  // 候補をシャッフル
  possible.sort(() => Math.random() - 0.5);

  for (const edge of possible) {

    if (Math.random() > 0.25) continue;

    addEdge(edge.a, edge.b);
  }

  // IDを振り直す
  result.forEach((edge, i) => {
    edge.id = i;
  });

  return result;
}

// ==========================
// マップを完成させる
// ==========================

const positions = generatePositions();
const owners = assignOwners(positions);

const nodes = positions.map((p, i) => ({

  x: p.x,
  y: p.y,

  owner: owners[i],

  resource: owners[i] === -1 ? 0 : 5,

  productionTimer: 0

}));

const edges = generateEdges(positions);

// 移動中の球
let balls = [];

// 陣地ごとの生産タイマー
nodes.forEach(node => {
  node.productionTimer = 0;
});





// ==========================
// 画面サイズ
// ==========================

function resize() {

  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  width = rect.width;
  height = rect.height;

  canvas.width = width * dpr;
  canvas.height = height * dpr;

  ctx.setTransform(dpr,0,0,dpr,0,0);
}

window.addEventListener("resize",resize);
resize();

function position(node) {

  return {
    x: node.x * width,
    y: node.y * height
  };
}

// ==========================
// 資源生産
// ==========================

function produce(dt) {

  for (const node of nodes) {

    if (node.owner === -1) continue;

    if (node.resource >= MAX_RESOURCE) {

      node.resource = MAX_RESOURCE;
      node.productionTimer = 0;

      continue;
    }

    node.productionTimer += dt;

    while (
      node.productionTimer >= PRODUCTION_INTERVAL &&
      node.resource < MAX_RESOURCE
    ) {

      node.resource = Math.min(
        MAX_RESOURCE,
        node.resource + 1
      );

      node.productionTimer -= PRODUCTION_INTERVAL;
    }

    if (node.resource >= MAX_RESOURCE) {
      node.productionTimer = 0;
    }
  }
}

// ==========================
// 送り込み量の計算
// ==========================

function calculateAmount(resource) {

  if (resource <= MIN_RESOURCE) return 0;

  return Math.min(
    resource / 2,
    resource - MIN_RESOURCE
  );
}

// ==========================
// 道の検索
// ==========================

function findEdge(sourceIndex,targetIndex) {

  return edges.find(edge =>
    (edge.a === sourceIndex && edge.b === targetIndex) ||
    (edge.b === sourceIndex && edge.a === targetIndex)
  );
}

// ==========================
// 球の送り込み
// ==========================

function launch(sourceIndex,targetIndex,owner) {

  const source = nodes[sourceIndex];

  if (source.owner !== owner) return false;

  if (source.resource <= MIN_RESOURCE) return false;

  const edge = findEdge(sourceIndex,targetIndex);

  if (!edge) return false;

  const amount = calculateAmount(source.resource);

  if (amount <= 0) return false;

  // 送り元の資源を消費
  source.resource -= amount;

  balls.push({
    edgeId: edge.id,
    from: sourceIndex,
    to: targetIndex,
    owner,
    amount,
    progress: 0
  });

  return true;
}

// ==========================
// 陣地到着時の処理
// ==========================

function arrive(ball) {

  const target = nodes[ball.to];

  // 中立陣地の占領
  if (target.owner === -1) {

    target.owner = ball.owner;

    target.resource = Math.min(
      MAX_RESOURCE,
      ball.amount
    );

    target.productionTimer = 0;

    return;
  }

  // 味方陣地への資源供給
  if (target.owner === ball.owner) {

    target.resource = Math.min(
      MAX_RESOURCE,
      target.resource + ball.amount
    );

    return;
  }

  // 敵陣地の占領成功
  if (ball.amount > target.resource) {

    const remaining = ball.amount - target.resource;

    target.owner = ball.owner;

    target.resource = Math.min(
      MAX_RESOURCE,
      remaining
    );

    target.productionTimer = 0;

  } else {

    // 攻撃失敗
    target.resource = Math.max(
      MIN_RESOURCE,
      target.resource - ball.amount
    );
  }
}

// ==========================
// 道上の衝突処理
// ==========================

function resolveCollisions() {

  for (let i = 0; i < balls.length; i++) {

    const a = balls[i];

    if (!a) continue;

    for (let j = i + 1; j < balls.length; j++) {

      const b = balls[j];

      if (!b) continue;

      // 違う道では衝突しない
      if (a.edgeId !== b.edgeId) continue;

      // 味方同士は完全にすり抜ける
      if (a.owner === b.owner) continue;

      // 逆方向の球だけ衝突
      if (
        a.from !== b.to ||
        a.to !== b.from
      ) continue;

      // 球が交差していなければ衝突しない
      if (a.progress + b.progress < 1) continue;

      const difference = a.amount - b.amount;

      // 同数なら双方消滅
      if (Math.abs(difference) < 0.000001) {

        balls[i] = null;
        balls[j] = null;

      }

      // A側が勝った場合
      else if (difference > 0) {

        a.amount = difference;

        a.progress = Math.max(
          0,
          Math.min(
            1,
            (a.progress + 1 - b.progress) / 2
          )
        );

        balls[j] = null;

      }

      // B側が勝った場合
      else {

        b.amount = -difference;

        b.progress = Math.max(
          0,
          Math.min(
            1,
            (b.progress + 1 - a.progress) / 2
          )
        );

        balls[i] = null;

        break;
      }
    }
  }

  balls = balls.filter(Boolean);
}

// ==========================
// 球の移動
// ==========================

function updateBalls(dt) {

  // すべての球を移動
  for (const ball of balls) {

    ball.progress += BALL_SPEED * dt;
  }

  // 到着する前に衝突判定
  resolveCollisions();

  // 到着処理
  for (let i = balls.length - 1; i >= 0; i--) {

    const ball = balls[i];

    if (ball.progress >= 1) {

      arrive(ball);

      balls.splice(i,1);
    }
  }
}

// ==========================
// BOTのAI
// ==========================

function botAction(owner) {

  const candidates = [];

  nodes.forEach((node,sourceIndex)=>{

    if (node.owner !== owner) return;

    if (node.resource <= MIN_RESOURCE) return;

    edges.forEach(edge=>{

      let targetIndex = -1;

      if (edge.a === sourceIndex) {
        targetIndex = edge.b;
      }

      if (edge.b === sourceIndex) {
        targetIndex = edge.a;
      }

      if (targetIndex < 0) return;

      const target = nodes[targetIndex];

      const amount = calculateAmount(node.resource);

      if (amount <= 0) return;

      let type;

      if (target.owner === -1) {

        type = "neutral";

      } else if (target.owner === owner) {

        type = "supply";

        // BOTは満タンの味方陣地への供給を避ける
        if (target.resource >= MAX_RESOURCE) return;

      } else {

        type = "attack";
      }

      candidates.push({
        sourceIndex,
        targetIndex,
        amount,
        target,
        type
      });
    });
  });

  if (!candidates.length) return;

  // 優先順位
  candidates.sort((a,b)=>{

    const score = item => {

      if (item.type === "neutral") {
        return item.target.resource * 0.05;
      }

      if (item.type === "attack") {
        return 1 + item.target.resource * 0.15;
      }

      return 2 + item.target.resource * 0.1;
    };

    return score(a)-score(b);
  });

  const choice = candidates[0];

  launch(
    choice.sourceIndex,
    choice.targetIndex,
    owner
  );
}

// ==========================
// 勝敗判定
// ==========================

function checkWinner() {

  if (nodes.every(n=>n.owner===0)) {

    finish("YOU WIN!");

    return;
  }

  for (let owner=1;owner<=3;owner++) {

    if (nodes.every(n=>n.owner===owner)) {

      finish("YOU LOSE");

      return;
    }
  }
}

// ==========================
// ゲーム終了
// ==========================

function finish(message) {

  gameOver = true;

  document.getElementById("resultText").textContent = message;

  document.getElementById("result").classList.remove("hidden");
}

// ==========================
// スコア
// ==========================

function updateScore() {

  const count = nodes.filter(n=>n.owner===0).length;

  document.getElementById("score").textContent =
    `${count} / ${nodes.length}`;
}

// ==========================
// 描画
// ==========================

function draw() {

  ctx.clearRect(0,0,width,height);

  // 道
  edges.forEach(edge=>{

    const a = position(nodes[edge.a]);
    const b = position(nodes[edge.b]);

    // 外側
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);

    ctx.strokeStyle = "#e4d9c7";
    ctx.lineWidth = 24;
    ctx.lineCap = "round";
    ctx.stroke();

    // 内側
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);

    ctx.strokeStyle = "#fffaf0";
    ctx.lineWidth = 17;
    ctx.stroke();

    // 中央の目印
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);

    ctx.strokeStyle = "#e8dfcf";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4,7]);
    ctx.stroke();

    ctx.setLineDash([]);
  });

  // 移動中の球
  balls.forEach(ball=>{

    const a = position(nodes[ball.from]);
    const b = position(nodes[ball.to]);

    const x = a.x+(b.x-a.x)*ball.progress;
    const y = a.y+(b.y-a.y)*ball.progress;

    ctx.beginPath();

    ctx.arc(
      x,
      y,
      7+Math.min(ball.amount,5),
      0,
      Math.PI*2
    );

    ctx.fillStyle = COLORS[ball.owner];
    ctx.fill();

    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // 陣地
  nodes.forEach(node=>{

    const p = position(node);

    ctx.beginPath();

    ctx.arc(
      p.x,
      p.y,
      20,
      0,
      Math.PI*2
    );

    ctx.fillStyle = node.owner === -1
      ? NEUTRAL
      : COLORS[node.owner];

    ctx.fill();

    ctx.strokeStyle = "#fffaf0";
    ctx.lineWidth = 4;
    ctx.stroke();

    // 資源ゲージ
    if (node.owner !== -1) {

      ctx.beginPath();

      ctx.arc(
        p.x,
        p.y,
        24,
        -Math.PI/2,
        -Math.PI/2 +
          Math.PI*2*node.resource/MAX_RESOURCE
      );

      ctx.strokeStyle = "#8c8174";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  });
}

// ==========================
// 道のタップ判定
// ==========================


canvas.addEventListener("pointerdown", event => {

  if (gameOver) return;

  const rect = canvas.getBoundingClientRect();

  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  let best = null;
  let bestT = 0;
  let bestDistance = 45;

  // タップされた道を検索
  edges.forEach(edge => {

    const a = position(nodes[edge.a]);
    const b = position(nodes[edge.b]);

    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const length2 = dx * dx + dy * dy;

    let t = (
      (x - a.x) * dx +
      (y - a.y) * dy
    ) / length2;

    t = Math.max(0, Math.min(1, t));

    const px = a.x + t * dx;
    const py = a.y + t * dy;

    const distance = Math.hypot(x - px, y - py);

    if (distance < bestDistance) {
      bestDistance = distance;
      best = edge;
      bestT = t;
    }
  });

  if (!best) return;

  const ownerA = nodes[best.a].owner;
  const ownerB = nodes[best.b].owner;

  let sourceIndex = -1;
  let targetIndex = -1;

  // ==========================
  // 味方同士の場合
  // タップした側だけが資源を送る
  // ==========================

  if (ownerA === 0 && ownerB === 0) {

    if (bestT < 0.5) {
      sourceIndex = best.a;
      targetIndex = best.b;
    } else {
      sourceIndex = best.b;
      targetIndex = best.a;
    }

  }

  // ==========================
  // 味方と敵・中立の場合
  // 道のどこをタップしても攻撃
  // ==========================

  else if (ownerA === 0 && ownerB !== 0) {

    sourceIndex = best.a;
    targetIndex = best.b;

  }

  else if (ownerB === 0 && ownerA !== 0) {

    sourceIndex = best.b;
    targetIndex = best.a;

  }

  // ==========================
  // 送信
  // ==========================

  if (sourceIndex === -1) return;

  launch(
    sourceIndex,
    targetIndex,
    0
  );

});


// ==========================
// ゲームループ
// ==========================

function loop(time) {

  const dt = lastTime
    ? Math.min((time-lastTime)/1000,0.05)
    : 0;

  lastTime = time;

  if (!gameOver) {

    produce(dt);

    updateBalls(dt);

    botTimer += dt;

    if (botTimer >= 1.5) {

      botTimer = 0;

      for (let owner=1;owner<=3;owner++) {

        botAction(owner);
      }
    }

    checkWinner();

    updateScore();
  }

  draw();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
