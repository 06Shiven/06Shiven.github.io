// A small fixed-maze adaptation for the project page.
const maze = [
  '#############',
  '#S    #     #',
  '### # # ### #',
  '#   #   #   #',
  '# ##### # ###',
  '#       #  G#',
  '#############'
];
const columns = maze[0].length;
const cells = maze.join('');
const start = cells.indexOf('S');
const goal = cells.indexOf('G');
const moves = [-columns, 1, columns, -1];
const values = Array.from(cells, () => [0, 0, 0, 0]);
const context = document.querySelector('#maze-grid').getContext('2d');
let episodes = 0;

function move(cell, action) {
  const next = cell + moves[action];
  return cells[next] === '#' ? cell : next;
}

function bestAction(cell) {
  return values[cell].indexOf(Math.max(...values[cell]));
}

function trainEpisode() {
  let cell = start;
  for (let step = 0; step < 500 && cell !== goal; step++) {
    const action = Math.random() < 0.25 ? Math.floor(Math.random() * 4) : bestAction(cell);
    const next = move(cell, action);
    const reward = next === goal ? 30 : next === cell ? -4 : -1;
    const future = next === goal ? 0 : Math.max(...values[next]);
    values[cell][action] += 0.35 * (reward + 0.95 * future - values[cell][action]);
    cell = next;
  }
  episodes++;
}

function render() {
  let cell = start;
  const route = new Set();
  while (episodes && cell !== goal && !route.has(cell)) {
    route.add(cell);
    cell = move(cell, bestAction(cell));
  }
  for (let i = 0; i < cells.length; i++) {
    const x = (i % columns) * 40;
    const y = Math.floor(i / columns) * 40;
    context.fillStyle = cells[i] === '#' ? '#342e4f' : route.has(i) ? '#63d4d0' : '#131020';
    context.fillRect(x, y, 40, 40);
    if (i === start || i === goal) {
      context.fillStyle = i === start && route.has(i) ? '#101320' : '#fff';
      context.font = 'bold 22px sans-serif';
      context.fillText(cells[i], x + 11, y + 28);
    }
  }
  const outcome = cell === goal ? 'Learned route reaches the goal in ' + route.size + ' moves.' : 'Learned route has yet to reach the goal.';
  document.querySelector('#result').textContent = episodes + ' episodes trained. ' + outcome;
}

document.querySelector('#train').onclick = () => {
  for (let i = 0; i < 25; i++) trainEpisode();
  render();
};
document.querySelector('#reset').onclick = () => {
  for (const row of values) row.fill(0);
  episodes = 0;
  render();
};
render();
