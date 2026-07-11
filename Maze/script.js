const LEVELS = {
  easy: { name: "Easy", size: 10, time: 50, extraOpenings: 14, chips: 4, points: 100 },
  medium: { name: "Medium", size: 14, time: 65, extraOpenings: 9, chips: 6, points: 160 },
  hard: { name: "Hard", size: 18, time: 85, extraOpenings: 5, chips: 8, points: 240 }
};

let levelKey = "easy";
let level = LEVELS[levelKey];
let maze = [];
let player = { x: 0, y: 0 };
let exitPos = { x: 0, y: 0 };
let timerId = null;
let timeLeft = level.time;
let moves = 0;
let score = 0;
let chips = [];
let collectedChips = 0;
let gameActive = false;
let paused = false;
let cellSize = 32;
let audioOn = true;
let audioStarted = false;
let audioContext;
let musicTimer;

const mazeEl = document.getElementById("maze");
const playerEl = document.getElementById("player");
const timerEl = document.getElementById("timer");
const movesEl = document.getElementById("moves");
const chipsEl = document.getElementById("chips");
const scoreEl = document.getElementById("score");
const stageNameEl = document.getElementById("stage-name");
const messageEl = document.getElementById("message");
const messageTextEl = document.getElementById("message-text");
const messageSubtextEl = document.getElementById("message-subtext");
const nextStageBtn = document.getElementById("next-stage");
const resumeBtn = document.getElementById("resume-game");
const toastEl = document.getElementById("toast");
const musicToggle = document.getElementById("music-toggle");
const pauseBtn = document.getElementById("pause-game");

function getCellSize() {
  return Number.parseInt(getComputedStyle(document.documentElement).getPropertyValue("--cell-size"), 10) || 32;
}

function createBlankMaze(size) {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({
      walls: { top: true, right: true, bottom: true, left: true },
      visited: false
    }))
  );
}

function getUnvisitedNeighbors(current, size) {
  const { x, y } = current;
  const neighbors = [];
  if (y > 0 && !maze[y - 1][x].visited) neighbors.push({ direction: "top", x, y: y - 1 });
  if (x < size - 1 && !maze[y][x + 1].visited) neighbors.push({ direction: "right", x: x + 1, y });
  if (y < size - 1 && !maze[y + 1][x].visited) neighbors.push({ direction: "bottom", x, y: y + 1 });
  if (x > 0 && !maze[y][x - 1].visited) neighbors.push({ direction: "left", x: x - 1, y });
  return neighbors;
}

function removeWallBetween(current, next, direction) {
  const opposite = { top: "bottom", right: "left", bottom: "top", left: "right" };
  maze[current.y][current.x].walls[direction] = false;
  maze[next.y][next.x].walls[opposite[direction]] = false;
}

function addExtraOpenings(size) {
  for (let i = 0; i < level.extraOpenings; i++) {
    const x = Math.floor(Math.random() * size);
    const y = Math.floor(Math.random() * size);
    const directions = [];
    if (y > 0) directions.push({ direction: "top", x, y: y - 1 });
    if (x < size - 1) directions.push({ direction: "right", x: x + 1, y });
    if (y < size - 1) directions.push({ direction: "bottom", x, y: y + 1 });
    if (x > 0) directions.push({ direction: "left", x: x - 1, y });
    const next = directions[Math.floor(Math.random() * directions.length)];
    removeWallBetween({ x, y }, next, next.direction);
  }
}

function generateMaze() {
  const size = level.size;
  maze = createBlankMaze(size);
  const stack = [];
  let current = { x: 0, y: 0 };
  maze[0][0].visited = true;

  while (true) {
    const neighbors = getUnvisitedNeighbors(current, size);
    if (neighbors.length > 0) {
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];
      removeWallBetween(current, next, next.direction);
      stack.push(current);
      current = { x: next.x, y: next.y };
      maze[current.y][current.x].visited = true;
    } else if (stack.length > 0) {
      current = stack.pop();
    } else {
      break;
    }
  }
  addExtraOpenings(size);
  exitPos = { x: size - 1, y: size - 1 };
  maze[exitPos.y][exitPos.x].walls.right = false;
}

function createChips() {
  chips = [];
  const used = new Set(["0,0", `${exitPos.x},${exitPos.y}`]);
  while (chips.length < level.chips) {
    const x = Math.floor(Math.random() * level.size);
    const y = Math.floor(Math.random() * level.size);
    const key = `${x},${y}`;
    if (!used.has(key)) {
      used.add(key);
      chips.push({ x, y, collected: false });
    }
  }
  collectedChips = 0;
}

function renderMaze() {
  const size = level.size;
  cellSize = getCellSize();
  mazeEl.style.gridTemplateColumns = `repeat(${size}, var(--cell-size))`;
  mazeEl.innerHTML = "";

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cell = document.createElement("div");
      const isExit = x === exitPos.x && y === exitPos.y;
      cell.className = `cell path-dot${isExit ? " exit locked" : ""}`;
      cell.dataset.x = x;
      cell.dataset.y = y;

      const chip = chips.find(item => item.x === x && item.y === y && !item.collected);
      if (chip) {
        const chipEl = document.createElement("div");
        chipEl.className = "chip";
        cell.appendChild(chipEl);
      }

      Object.entries(maze[y][x].walls).forEach(([direction, exists]) => {
        if (exists) {
          const wall = document.createElement("div");
          wall.className = `wall ${direction}`;
          cell.appendChild(wall);
        }
      });
      mazeEl.appendChild(cell);
    }
  }
  updateExitLock();
  updatePlayerPosition();
}

function updateExitLock() {
  document.querySelectorAll(".exit").forEach(cell => {
    cell.classList.toggle("locked", collectedChips < level.chips);
  });
}

function updateHud() {
  stageNameEl.textContent = level.name;
  timerEl.textContent = timeLeft;
  movesEl.textContent = moves;
  chipsEl.textContent = `${collectedChips}/${level.chips}`;
  scoreEl.textContent = score;
}

function updatePlayerPosition() {
  cellSize = getCellSize();
  playerEl.style.width = `${cellSize * 0.62}px`;
  playerEl.style.height = `${cellSize * 0.62}px`;
  playerEl.style.left = `${player.x * cellSize + cellSize * 0.19}px`;
  playerEl.style.top = `${player.y * cellSize + cellSize * 0.19}px`;
  checkCurrentCell();
}

function checkCurrentCell() {
  const chip = chips.find(item => item.x === player.x && item.y === player.y && !item.collected);
  if (chip) {
    chip.collected = true;
    collectedChips++;
    score += 50;
    playSound("chip");
    showToast("Neon chip collected!");
    renderMaze();
    updateHud();
  }

  if (player.x === exitPos.x && player.y === exitPos.y) {
    if (collectedChips < level.chips) {
      showToast("Portal locked — collect all chips first!");
      playSound("deny");
      return;
    }
    const isFinalStage = levelKey === "hard";
    const bonus = timeLeft * 10;
    score += level.points + bonus;
    updateHud();
    playSound(isFinalStage ? "win" : "stage");
    showMessage(
      isFinalStage ? "You escaped every maze!" : `${level.name} complete!`,
      isFinalStage ? `Final score: ${score}. You are a neon maze master!` : `Stage bonus: ${level.points + bonus}. Continue to the next maze.`,
      !isFinalStage,
      false
    );
  }
}

function movePlayer(direction) {
  if (!gameActive || paused) return;
  const walls = maze[player.y][player.x].walls;
  const next = { ...player };
  if (direction === "up" && !walls.top) next.y--;
  if (direction === "down" && !walls.bottom) next.y++;
  if (direction === "left" && !walls.left) next.x--;
  if (direction === "right" && !walls.right) next.x++;

  if (next.x !== player.x || next.y !== player.y) {
    player = next;
    moves++;
    score = Math.max(0, score - 1);
    playSound("move");
    updateHud();
    updatePlayerPosition();
  } else {
    playSound("bump");
  }
}

function showMessage(title, subtext, showNext, showResume = false) {
  gameActive = false;
  clearInterval(timerId);
  messageTextEl.textContent = title;
  messageSubtextEl.textContent = subtext;
  nextStageBtn.style.display = showNext ? "inline-block" : "none";
  resumeBtn.style.display = showResume ? "inline-block" : "none";
  messageEl.classList.add("show");
}

function hideMessage() {
  messageEl.classList.remove("show");
}

function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toastEl.classList.remove("show"), 1200);
}

function startTimer() {
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!gameActive || paused) return;
    timeLeft--;
    updateHud();
    if (timeLeft <= 10 && timeLeft > 0) playSound("tick");
    if (timeLeft <= 0) {
      playSound("lose");
      showMessage("Time up!", `Try ${level.name} again and collect every neon chip faster.`, false, false);
    }
  }, 1000);
}

function initGame(selectedLevel = levelKey, resetScore = false) {
  levelKey = selectedLevel;
  level = LEVELS[levelKey];
  player = { x: 0, y: 0 };
  moves = 0;
  if (resetScore) score = 0;
  timeLeft = level.time;
  paused = false;
  gameActive = true;
  pauseBtn.textContent = "Pause";
  hideMessage();
  document.querySelectorAll(".stage-btn").forEach(button => {
    button.classList.toggle("active", button.dataset.level === levelKey);
  });
  generateMaze();
  createChips();
  renderMaze();
  updateHud();
  startTimer();
  startAudio();
}

function goToNextStage() {
  const order = ["easy", "medium", "hard"];
  const next = order[order.indexOf(levelKey) + 1] || "hard";
  initGame(next, false);
}

function pauseGame() {
  if (!gameActive) return;
  paused = true;
  gameActive = false;
  pauseBtn.textContent = "Paused";
  playSound("pause");
  showMessage("Game paused", "Take a breath, then jump back into the neon maze.", false, true);
}

function resumeGame() {
  paused = false;
  gameActive = true;
  pauseBtn.textContent = "Pause";
  hideMessage();
  startTimer();
  startAudio();
}

function pressButton(direction, pressed) {
  const button = document.getElementById(direction);
  if (button) button.classList.toggle("active", pressed);
}

function startAudio() {
  if (!audioOn || audioStarted) return;
  audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") audioContext.resume();
  audioStarted = true;
  startMusicLoop();
}

function tone(freq, duration, type = "sine", volume = 0.045) {
  if (!audioOn || !audioContext) return;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + duration);
}

function playSound(type) {
  if (!audioOn) return;
  startAudio();
  const sounds = {
    move: () => tone(440, 0.06, "square", 0.018),
    bump: () => tone(120, 0.09, "sawtooth", 0.035),
    chip: () => { tone(760, 0.08, "triangle", 0.055); setTimeout(() => tone(1040, 0.08, "triangle", 0.045), 70); },
    stage: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.12, "triangle", 0.05), i * 90)); },
    win: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, "triangle", 0.055), i * 100)); },
    lose: () => { [300, 220, 150].forEach((f, i) => setTimeout(() => tone(f, 0.16, "sawtooth", 0.045), i * 110)); },
    tick: () => tone(880, 0.04, "square", 0.022),
    deny: () => tone(170, 0.12, "sawtooth", 0.035),
    pause: () => tone(330, 0.12, "triangle", 0.025)
  };
  sounds[type]?.();
}

function startMusicLoop() {
  clearInterval(musicTimer);
  const notes = [196, 246.94, 293.66, 369.99, 293.66, 246.94, 220, 293.66];
  let step = 0;
  musicTimer = setInterval(() => {
    if (!audioOn || !gameActive || paused) return;
    const note = notes[step % notes.length];
    tone(note, 0.16, step % 2 ? "triangle" : "square", 0.014);
    if (step % 4 === 0) tone(note / 2, 0.24, "sine", 0.018);
    step++;
  }, 260);
}

function toggleMusic() {
  audioOn = !audioOn;
  musicToggle.textContent = audioOn ? "Music: On" : "Music: Off";
  if (audioOn) {
    audioStarted = false;
    startAudio();
    showToast("Music on");
  } else {
    clearInterval(musicTimer);
    showToast("Music off");
  }
}

document.querySelectorAll(".stage-btn").forEach(button => {
  button.addEventListener("click", () => initGame(button.dataset.level, true));
});

document.querySelectorAll(".control-btn").forEach(button => {
  button.addEventListener("click", () => movePlayer(button.id));
});

document.getElementById("start-game").addEventListener("click", () => initGame("easy", true));
document.getElementById("new-game").addEventListener("click", () => initGame(levelKey, false));
document.getElementById("try-again").addEventListener("click", () => initGame(levelKey, false));
nextStageBtn.addEventListener("click", goToNextStage);
resumeBtn.addEventListener("click", resumeGame);
pauseBtn.addEventListener("click", pauseGame);
musicToggle.addEventListener("click", toggleMusic);

window.addEventListener("keydown", event => {
  const directions = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };
  if (event.key === " " || event.key === "Escape") {
    event.preventDefault();
    if (paused) resumeGame(); else pauseGame();
    return;
  }
  const direction = directions[event.key];
  if (direction) {
    event.preventDefault();
    pressButton(direction, true);
    movePlayer(direction);
  }
});

window.addEventListener("keyup", event => {
  const directions = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };
  const direction = directions[event.key];
  if (direction) pressButton(direction, false);
});

window.addEventListener("resize", () => {
  renderMaze();
});

showMessage("Ready to play?", "Press Start Game. The music begins after your first click.", false, false);
updateHud();
