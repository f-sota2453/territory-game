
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

const nodes = [
  {x:.08,y:.50,owner:0,resource:5},
  {x:.23,y:.27,owner:-1,resource:0},
  {x:.25,y:.72,owner:-1,resource:0},
  {x:.43,y:.16,owner:-1,resource:0},
  {x:.48,y:.50,owner:-1,resource:0},
  {x:.43,y:.84,owner:-1,resource:0},
  {x:.65,y:.25,owner:-1,resource:0},
  {x:.68,y:.73,owner:-1,resource:0},
  {x:.91,y:.50,owner:1,resource:5},
  {x:.23,y:.08,owner:-1,resource:0},
  {x:.22,y:.92,owner:2,resource:5},
  {x:.77,y:.08,owner:3,resource:5},
  {x:.80,y:.92,owner:-1,resource:0}
];

// 陣地ごとの生産タイマー
nodes.forEach(node => {
  node.productionTimer = 0;
});

// ==========================
// 道
// ==========================

const edges = [
  [0,1],[0,2],
  [1,3],[1,4],[2,4],[2,5],
  [3,4],[4,5],
  [3,6],[4,6],[4,7],[5,7],
  [6,8],[7,8],
  [1,9],[2,10],[6,11],[7,12],
  [9,3],[10,5],[11,6],[12,7]
].map(([a,b],id)=>({id,a,b}));

// ==========================
// 移動中の球
// ==========================

let balls = [];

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
