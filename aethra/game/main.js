// The game: title, player, camera, controls, HUD, worlds and saving.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, angDiff, rand, isTouch, Q, setQuality, scene, camera, renderer, look, buildPipeline, watchSpeed, progress, followSun, bakeShadows, draw, lens } from './engine.js';
import { CAST, Person, loadClips, loadPerson } from './people.js';
import { windTime, joinLoose } from './kit.js';
import { buildCore, GATES } from './core.js';
import { buildVeladara } from './veladara.js';
import { buildVelocity } from './velocity.js';
import { buildOblivion } from './oblivion.js';
import { Sound } from './sound.js';

const $ = s => document.querySelector(s), BUILD = { core: buildCore, veladara: buildVeladara, velocity: buildVelocity, oblivion: buildOblivion };
const KEY = 'vu-game-v1', RANKS = { fire: ['Fire', 'Larger blast, more damage'], ice: ['Ice', 'Wider freeze, more damage'], bolt: ['Lightning', 'Jumps to one more target'], car: ['Car', 'Higher top speed and pull'] };
const fresh = () => ({ who: 0, shards: 0, xp: 0, done: {}, ranks: { fire: 0, ice: 0, bolt: 0, car: 0 }, quality: null, sound: true });
const save = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { const f = fresh(); return { ...f, ...s, ranks: { ...f.ranks, ...s.ranks }, who: clamp(s.who | 0, 0, CAST.length - 1) }; } } catch { /* storage is off or the save is unreadable: start fresh */ } return fresh(); })();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window: progress lasts for this visit */ } };
const level = () => 1 + Math.floor(Math.sqrt(save.xp / 60));
setQuality(save.quality || (isTouch ? 'low' : 'high')); buildPipeline();

/* ---------- state ---------- */
let world = null, me = null, mode = 'load', busy = false, t = 0, last = 0;
const pos = new THREE.Vector3(), vel = new THREE.Vector3(), cam = { yaw: Math.PI, pitch: 0.12, dist: 4, shake: 0 }, body = { hp: 100, en: 100, hit: -9, vy: 0, air: false, cool: 0, dash: 0, dashX: 0, dashZ: 0, down: false, foot: 0, sp: 0, dir: 0, prep: 0, block: 0, v0: 4.5 };
const POWERS = [{ id: 'fire', name: 'Fire', cost: 14, cool: 0.42 }, { id: 'ice', name: 'Ice', cost: 18, cool: 0.7 }, { id: 'bolt', name: 'Lightning', cost: 24, cool: 0.85 }]; let power = 0, goal = null;
const keys = new Set(), input = { mx: 0, mz: 0, run: false, fire: false, jump: false, dash: false, use: false, gas: 0, steer: 0, brake: false, boost: false }, touch = { x: 0, y: 0, on: false, fire: false, gas: 0, brake: false, boost: false };

/* ---------- what the worlds can call ---------- */
export const G = {
  save, sound: (n, k) => Sound.play(n, k), alive: () => !body.down && mode === 'play', shake: k => { cam.shake = Math.max(cam.shake, k); }, gate: id => { if (!busy) travel(id); },
  goal(title, fn) { goal = { title, fn }; }, xp(n) { const a = level(); save.xp += n; if (level() > a) G.toast(`Level ${level()}`); store(); }, upgrades: () => upgrades(), guide: p => guide(p),
  toast(s) { const e = document.createElement('div'); e.textContent = s; $('#toasts').append(e); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); setTimeout(() => e.classList.add('out'), 2800); setTimeout(() => e.remove(), 3300); },
  finish(id, prize) { const first = !save.done[id]; save.done[id] = true; if (first) { save.shards += prize; G.xp(120); G.sound('win'); } store(); },
  chat(p, line) { talk(p, line, [['Goodbye', closeTalk]]); }, count(n) { const c = $('#count'); if (c.textContent === String(n ?? '')) return; c.textContent = n ?? ''; c.classList.remove('pop'); void c.offsetWidth; if (n) c.classList.add('pop'); },
  hitMark(kill) { const h = $('#cross'); h.classList.remove('hit', 'kill'); void h.offsetWidth; h.classList.add(kill ? 'kill' : 'hit'); G.sound('hit'); },
  hurt(n, quiet) { if (body.down || body.dash > 0.05) return; body.hp -= n; body.hit = t; look.hurt.value = Math.min(1, look.hurt.value + n * 0.04); if (!quiet) { G.shake(0.25); G.sound('hurt'); } if (body.hp <= 0) fall(); },
  raceOver({ place, time, stake }) { const prize = [120, 60, 30, 10][place - 1], back = place === 1 ? stake * 3 : place === 2 ? stake : 0; const bonus = place === 1 && !save.done.velocity; save.shards += prize + back; if (place === 1) G.finish('velocity', 150); store(); G.sound(place === 1 ? 'win' : 'chime', 2); setTimeout(() => { if (world?.id !== 'velocity' || busy) return; panel(['You won the race', 'Second place', 'Third place', 'Fourth place'][place - 1], `<dl><dt>Time</dt><dd>${clock(time)}</dd><dt>Prize</dt><dd>${prize} Shards</dd>${bonus ? '<dt>First win</dt><dd>150 Shards</dd>' : ''}${stake ? `<dt>Stake returned</dt><dd>${back} Shards</dd>` : ''}</dl>`, [['Race again', () => { world.restart(); grid(); }], ['Return to The Core', () => travel('core')]]); }, 1600); }
};
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
function fall() { body.down = true; body.up = t + 1.7; G.toast('You were knocked down'); }
function getUp() { body.down = false; body.hp = body.en = 100; if (!world.fight) return; pos.set(...world.spawn); vel.set(0, 0, 0); body.sp = 0; me.pos.copy(pos); world.retry(); }

/* ---------- panels and talk ---------- */
let onClose = null;
function panel(title, html, buttons, close) {
  freeMouse(); const p = $('#panel'); $('#panel h2').textContent = title; $('#panel .body').innerHTML = html; const b = $('#panel .acts'); b.replaceChildren(); buttons.forEach(([label, fn], i) => { const e = document.createElement('button'); e.textContent = label; if (!i) e.className = 'main'; e.onclick = () => { closePanel(true); fn && fn(); }; b.append(e); });
  onClose = close || null; p.hidden = false; $('#panel button')?.focus(); keys.clear(); touch.gas = 0; return p;
}
function closePanel(chosen) { if ($('#panel').hidden) return; $('#panel').hidden = true; const f = onClose; onClose = null; if (!chosen && f) f(); }
const paused = () => !$('#panel').hidden;
let talking = null;
function talk(p, line, opts) { freeMouse(); if (talking && talking !== p) closeTalk(); talking = p; p.busy = true; p.was ??= p.act; if (!p.o.path) p.play('gestic_talk_relaxed_01'); $('#talk b').textContent = p.name; $('#talk p').textContent = line; p.talk = clamp(line.length * 0.055, 1.5, 9); const b = $('#talk .acts'); b.replaceChildren(); for (const [l, f] of opts) { const e = document.createElement('button'); e.textContent = l; e.onclick = f; b.append(e); } $('#talk').hidden = false; b.firstChild.focus({ preventScroll: true }); }
function closeTalk() { if (!talking) return; talking.busy = false; talking.look = null; if (!talking.o.path) talking.play(talking.o.act || null); talking = null; $('#talk').hidden = true; }
function guide(p) {
  const n = Object.keys(save.done).length, next = Object.keys(GATES).find(k => !save.done[k]);
  const home = () => talk(p, n === 0 ? 'Welcome to The Core. Everyone arrives here first. Three worlds are open today: Veladara, Velocity and Oblivion.' : next ? `Good to see you back. ${GATES[next].name} is still waiting for you.` : 'You have finished all three worlds. The whole plaza is talking about it.', [
    ['Where do I go?', () => talk(p, `Turn to your right and look for the ${GATES[next || 'veladara'].name} gate. The task there: ${GATES[next || 'veladara'].sub.toLowerCase()}.`, [['Back', home], ['Goodbye', closeTalk]])],
    ['What are Shards?', () => talk(p, 'You earn Shards by finishing tasks and winning. Spend them on stronger powers and a faster car, at the station behind you. They cannot be bought or cashed out.', [['Back', home], ['Goodbye', closeTalk]])],
    ['Are these people real?', () => talk(p, 'Not yet. I am a computer character and so is everyone here. Playing with other real people comes later.', [['Back', home], ['Goodbye', closeTalk]])], ['Goodbye', closeTalk]]); home();
}
const price = k => 60 * (save.ranks[k] + 1);
function upgrades() {
  const draw = () => { $('#panel .body').innerHTML = `<p>You have <b>${save.shards}</b> Shards.</p><ul class="ranks">${Object.entries(RANKS).map(([k, [n, d]]) => `<li><div><b>${n}</b><span>${d}</span></div><i>${'●'.repeat(save.ranks[k])}${'○'.repeat(5 - save.ranks[k])}</i><button data-k="${k}" ${save.ranks[k] >= 5 || save.shards < price(k) ? 'disabled' : ''}>${save.ranks[k] >= 5 ? 'Full' : price(k) + ' Shards'}</button></li>`).join('')}</ul>`; $('#panel .body').querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { const k = b.dataset.k, c = price(k); if (save.shards < c || save.ranks[k] >= 5) return; save.shards -= c; save.ranks[k]++; store(); G.sound('chime', 3); draw(); }; }); };
  panel('Upgrades', '', [['Close']]); draw();
}
function menu() {
  if (mode !== 'play' || busy) return; const cur = save.quality || Q.name;
  panel('Paused', `<label>Picture quality <select id="q">${['high', 'medium', 'low'].map(q => `<option value="${q}" ${cur === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label><label>Sound <input type="checkbox" id="snd" ${save.sound ? 'checked' : ''}></label>
    <table>${(isTouch ? [['Left thumb', 'Move, or steer'], ['Right side, drag', 'Look'], ['Buttons', 'Everything else']] : [['W A S D', 'Move, or drive'], ['Mouse', 'Look'], ['Shift', 'Sprint, or boost'], ['X', 'Hold to walk'], ['Space', 'Jump, or brake'], ['E', 'Use, talk'], ['1 2 3, click', 'Choose and use a power'], ['Q', 'Dash'], ['G, H, C', 'Dance, wave, cheer'], ['M', 'Show speed (FPS)']]).map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>
    <details><summary>Credits</summary><p>People: Microsoft Rocketbox, © Microsoft, MIT licence. Running jumps and other motion: CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, created with funding from NSF EIA-0196217. Race car: CarConcept © 2024 Darmstadt Graphics Group GmbH, by Eric Chadwick, CC BY 4.0, changed. Scans, street furniture and skies: Poly Haven, CC0. Globe map: Solar System Scope, CC BY 4.0. Built with three.js.</p></details>`,
    [['Continue'], ...(world.id === 'core' ? [['Change person', () => title()]] : [['Return to The Core', () => travel('core')]])]);
  $('#q').onchange = e => { save.quality = e.target.value; store(); setQuality(save.quality); buildPipeline(); }; $('#snd').onchange = e => { save.sound = e.target.checked; Sound.mute(!save.sound); store(); };
}
function grid() { const opt = [0, 20, 50, 100].filter(s => s <= save.shards); panel('Velocity circuit', `<p>Two laps, three rivals. First place pays 120 Shards.</p><fieldset><legend>Put Shards on yourself. First pays three times your stake, second returns it.</legend>${opt.map(s => `<label class="chip"><input type="radio" name="st" value="${s}" ${s ? '' : 'checked'}><span>${s || 'None'}</span></label>`).join('')}</fieldset><small>Shards are earned in the game. They have no money value.</small>`, [['Start race', () => { save.shards -= stake; store(); world.start(stake); Sound.engine(true); lockMouse(); }], ['Return to The Core', () => travel('core')]], () => grid()); let stake = 0; $('#panel').querySelectorAll('[name=st]').forEach(r => { r.onchange = () => { stake = +r.value; }; }); }

/* ---------- moving between worlds ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
function status(name, text) { $('#load').hidden = false; $('#load b').textContent = name; $('#load span').textContent = text; }
async function travel(id, first) {
  busy = true; closePanel(true); closeTalk(); Sound.engine(false); document.body.dataset.world = '';
  const name = id === 'core' ? 'The Core' : GATES[id].name; if (!first) { G.sound('gate'); fadeTo = 1; await wait(420); }
  status(name, 'Loading'); progress.done = progress.total = 0; progress.on = k => { $('#load i').style.transform = `scaleX(${clamp(k, 0, 1)})`; $('#load span').textContent = `Loading, ${Math.round(k * 100)}%`; }; $('#load i').style.transform = 'scaleX(0)'; await wait(30);
  try {
    if (world) { world.root.removeFromParent(); world.dispose(); world = null; } goal = null;
    const w = await BUILD[id](G); joinLoose(); scene.add(w.root); world = w; scene.updateMatrixWorld(true); bakeShadows(w.root);
  } catch (e) { console.error(e); $('#load span').textContent = 'This world did not load. Check your connection.'; const b = $('#load button'); b.hidden = false; b.onclick = () => { b.hidden = true; travel(id, first); }; return; }
  progress.on = null; pos.set(...world.spawn); vel.set(0, 0, 0); body.vy = body.sp = body.prep = body.block = 0; body.dir = world.yaw; body.hp = body.en = 100; body.air = false; body.down = false; cam.yaw = world.yaw; cam.pitch = 0.1; look.hurt.value = 0; look.speed.value = 0; if (me) { scene.add(me.root); me.root.visible = !world.car; me.yaw = world.yaw; me.pos.copy(pos); me.setSpeed(0); me.act = null; me.air = false; me.body.position.y = 0; }
  $('#load span').textContent = 'Getting the picture ready'; await wait(30); followSun(pos, world.shadow); step(0.016); draw(t); await wait(30);
  $('#load').hidden = true; fadeTo = 0; busy = false; Sound.place(id); if (first) return; document.body.dataset.world = id; $('#place b').textContent = world.name; $('#place span').textContent = world.sub; $('#place').classList.remove('show'); void $('#place').offsetWidth; $('#place').classList.add('show');
  if (id === 'core') { goal = coreGoal; if (Object.keys(GATES).every(k => save.done[k]) && !save.party) { save.party = true; store(); celebrate(); } } if (world.car) grid();
}
const coreGoal = { title: 'Finish the three worlds', fn: () => { const n = Object.keys(GATES).filter(k => save.done[k]).length; return n === 3 ? 'All finished. Explore freely.' : `${n} of 3 · Walk into a gate`; } };
let party = 0; function celebrate() { party = 14; G.sound('win'); for (const p of world.crowd.list) if (!p.o.path) { p.play('cheer_03'); p.o.act = 'cheer_03'; } G.toast('The plaza is celebrating you'); }
let fadeTo = 1; look.fade.value = 1;

/* ---------- title ---------- */
async function setPerson(i) { const n = (i + CAST.length) % CAST.length, g = await loadPerson(n, true), old = me; save.who = n; me = new Person(g, n); me.idle = 'idle_breathe_01'; if (old) { me.yaw = old.yaw; old.root.removeFromParent(); } me.pos.copy(pos); scene.add(me.root); $('#who').textContent = me.name; $('#num').textContent = `${n + 1} of ${CAST.length}`; }
let swapping = false; async function swap(d) { if (swapping) return; swapping = true; $('#title').classList.add('wait'); try { await setPerson(save.who + d); store(); } catch { G.toast('That person did not load. Try again.'); } $('#title').classList.remove('wait'); swapping = false; }
function title() { mode = 'title'; freeMouse(); document.body.dataset.world = ''; pos.set(0, 0, 37); vel.set(0, 0, 0); me.yaw = 0.0; me.act = null; me.setSpeed(0); $('#title').hidden = false; }
$('#prev').onclick = () => swap(-1); $('#next').onclick = () => swap(1);
$('#go').onclick = () => { Sound.start(); Sound.mute(!save.sound); Sound.place('core'); $('#title').hidden = true; mode = 'play'; me.yaw = cam.yaw = Math.PI; document.body.dataset.world = 'core'; goal = coreGoal; store(); lockMouse(); if (!save.xp && !Object.keys(save.done).length) G.toast(isTouch ? 'Left thumb moves, right side looks' : 'Move with W A S D, look with the mouse'); };

/* ---------- controls ---------- */
const cv = document.querySelector('#view'); import('./engine.js').then(m => cv.append(m.renderer.domElement));
let drag = null; const locked = () => !!document.pointerLockElement;
function lockMouse() { if (isTouch || paused() || talking) return; try { const p = cv.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch { /* refused: dragging still turns the camera */ } }
function freeMouse() { input.fire = false; if (locked()) document.exitPointerLock(); }
const turn = (dx, dy, k) => { cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch + dy * k, -0.75, 1.1); };
cv.addEventListener('mousedown', e => { if (mode !== 'play' || paused() || isTouch) return; if (locked()) { if (e.button === 0) input.fire = true; } else { drag = [e.clientX, e.clientY]; if (talking) return; lockMouse(); } });
addEventListener('mouseup', () => { input.fire = false; drag = null; });
addEventListener('mousemove', e => { if (mode !== 'play' || paused()) return; if (locked()) turn(e.movementX, e.movementY, 0.0023); else if (drag) { turn(e.clientX - drag[0], e.clientY - drag[1], 0.004); drag = [e.clientX, e.clientY]; } });
addEventListener('wheel', e => { if (mode === 'play' && !paused()) cam.dist = clamp(cam.dist + e.deltaY * 0.003, 2.2, 7); }, { passive: true });
const typing = e => e.target.closest?.('select, input, textarea');
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (talking) closeTalk(); else if (paused()) { if (!onClose) closePanel(); } else menu(); return; }
  if (mode === 'title') { if (e.code === 'ArrowLeft') swap(-1); if (e.code === 'ArrowRight') swap(1); return; } if (typing(e) || mode !== 'play' || paused()) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !talking) e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  if (e.code === 'KeyE') use(); if (/^Digit[123]$/.test(e.code)) choose(+e.code[5] - 1); if (e.code === 'KeyQ') input.dash = true; if (e.code === 'Space') input.jump = true; if (e.code === 'KeyF') input.fire = true; if (e.code === 'KeyG') emote('dancing_cool'); if (e.code === 'KeyH') emote('wave_01', true); if (e.code === 'KeyC') emote('cheer_03', true);
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyF') input.fire = false; }); addEventListener('blur', () => { keys.clear(); input.fire = false; });
document.addEventListener('pointerlockchange', () => { if (!locked()) input.fire = false; });
function choose(i) { power = i; hudPower(); } function emote(n, once) { if (!me || world.car || body.air || me.speed > 0.3 || busy) return; if (me.act === n) me.play(null); else me.play(n, { once }); }
let near = null; function use() { if (talking) return closeTalk(); if (near) near.fn(); }
$('#pause').onclick = menu; $('#use').onclick = use; $('#talk').addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); });
{ // touch
  const st = $('#stick'), nub = $('#stick i'); let id = null, ox = 0, oy = 0, lid = null, lx = 0, ly = 0;
  st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); const r = st.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; mv(e); }); const mv = e => { if (e.pointerId !== id) return; let x = (e.clientX - ox) / 52, y = (e.clientY - oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.x = x; touch.y = y; nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; }; st.addEventListener('pointermove', mv); const up = e => { if (e.pointerId !== id) return; id = null; touch.x = touch.y = 0; nub.style.transform = ''; }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || mode !== 'play') return; lid = e.pointerId; lx = e.clientX; ly = e.clientY; }); cv.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; turn(e.clientX - lx, e.clientY - ly, 0.0062); lx = e.clientX; ly = e.clientY; }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId === lid) lid = null; });
  const hold = (s, on, off) => { const b = $(s); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); on(); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => off && off()); };
  hold('#bFire', () => { touch.fire = true; }, () => { touch.fire = false; }); hold('#bJump', () => { input.jump = true; }); hold('#bDash', () => { input.dash = true; }); hold('#bDance', () => emote('dancing_cool')); hold('#bGas', () => { touch.gas = 1; }, () => { touch.gas = 0; }); hold('#bBrake', () => { touch.brake = true; }, () => { touch.brake = false; }); hold('#bBoost', () => { touch.boost = true; }, () => { touch.boost = false; });
}
document.querySelectorAll('#powers button').forEach((b, i) => { b.onclick = () => choose(i); }); const hudPower = () => document.querySelectorAll('#powers button').forEach((b, i) => b.setAttribute('aria-pressed', i === power));
const padWas = {}; function readInput(dt) {
  const k = c => keys.has(c); let x = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0), y = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0), run = k('ShiftLeft') || k('ShiftRight'), gas = y, brake = k('Space'), boost = run, fire = input.fire || touch.fire;
  if (touch.x || touch.y) { x = touch.x; y = -touch.y; run = Math.hypot(x, y) > 0.92; } if (touch.gas) gas = 1; if (touch.brake) { brake = true; if (world?.car && world.car.v < 1) { gas = -1; brake = false; } } boost ||= touch.boost;
  let pad = null; try { pad = [...navigator.getGamepads()].find(p => p && p.connected); } catch { /* gamepads are not allowed here */ }
  if (pad) { const dz = v => Math.abs(v) < 0.16 ? 0 : v, b = i => pad.buttons[i]?.pressed, edge = (i, f) => { if (b(i) && !padWas[i]) f(); padWas[i] = b(i); }, ax = dz(pad.axes[0]), ay = dz(pad.axes[1]); if (ax || ay) { x = ax; y = -ay; run = b(10) || run; } turn(dz(pad.axes[2] || 0) * dt * 1000, dz(pad.axes[3] || 0) * dt * 700, 0.0026); const rt = pad.buttons[7]?.value || 0, lt = pad.buttons[6]?.value || 0; if (rt || lt) gas = rt - lt; if (b(5) || (rt > 0.4 && !world?.car)) fire = true; if (b(0)) { boost = boost || world?.car; } if (b(1)) brake = true; edge(0, () => { input.jump = true; }); edge(1, () => { input.dash = true; }); edge(2, use); edge(3, () => choose((power + 1) % 3)); edge(9, () => paused() ? closePanel() : menu()); }
  const frozen = paused() || talking || busy || mode !== 'play' || body.down; if (frozen) { x = y = gas = 0; run = fire = brake = boost = false; input.jump = input.dash = false; }
  input.mx = x; input.mz = y; input.run = run; input.walk = k('KeyX'); input.gas = gas; input.steer = -x; input.brake = brake; input.boost = boost; input.shoot = fire;
}

/* ---------- player ---------- */
const F = new THREE.Vector3(), D = new THREE.Vector3(), H = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3();
const floorAt = (x, z) => world.solids.top(x, z, pos.y, world.ground(x, z));
const WALK = 1.45, JOG = 3, SPRINT = 5.6;
function movePlayer(dt) { // the body has weight: it gathers speed, leans into bends, brakes before turning back, and comes to rest over real steps
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); let wx = s * input.mz - c * input.mx, wz = c * input.mz + s * input.mx; const l = Math.hypot(wx, wz), amt = Math.min(1, l), aiming = me.aimW > 0.35;
  if (amt > 0.1 && me.act) me.play(null); const analog = amt < 0.98 && amt > 0.1, want = amt < 0.1 ? 0 : aiming ? 3.7 : input.run ? SPRINT + (world.fight ? 0.6 : 0) : input.walk || (analog && amt < 0.55) ? WALK : JOG, dir = l > 0 ? Math.atan2(wx, wz) : body.dir;
  if (input.dash && body.dash <= -0.5 && !body.air) { body.dash = 0.32; body.dir = l ? dir : me.yaw; me.state = null; me.settle(0.15); G.sound('dash'); } input.dash = false; body.dash -= dt;
  let sp = body.sp; const landing = me.state === 'jump_stand' && !body.air && body.prep <= 0;
  if (body.dash > 0) sp = 11; else if (body.dash > -0.25 && sp > SPRINT) sp = Math.max(SPRINT, sp - 30 * dt);
  else if (body.air || body.prep > 0) { if (want) { sp = Math.min(Math.max(sp, 1.6), sp + 2 * dt) || 1.6; body.dir += clamp(angDiff(body.dir, dir), -1.6 * dt, 1.6 * dt); } }
  else if (want) {
    if (/stop$/.test(me.state || '')) { me.state = null; me.settle(0.2); }
    const a = angDiff(body.dir, dir), back = Math.abs(a) > 2 && sp > 1.8; // running the other way: brake first
    if (sp < 0.5) { if (Math.abs(angDiff(me.yaw, dir)) < 1.2 && want >= JOG && !aiming && sp < 0.2) me.start(); body.dir = dir; } else body.dir += clamp(a, -1, 1) * Math.min(Math.abs(a), lerp(12, 4.6, clamp(sp / SPRINT, 0, 1)) * dt) / Math.max(1e-6, Math.min(1, Math.abs(a)));
    const goal = back ? 0.4 : want * (1 - clamp(Math.abs(a) - 0.5, 0, 1) * 0.35) * (landing ? 0.6 : 1); sp += clamp(goal - sp, -(back ? 13 : 7) * dt, (sp < 1.2 ? 6.5 : 4.6) * dt);
  } else { if (sp > 1 && !/stop$/.test(me.state || '') && !landing && !aiming) me.stop(); const v = me.stopping(dt); sp = v == null ? Math.max(0, sp - 9 * dt) : Math.min(v, sp + 1.5 * dt); }
  vel.x = Math.sin(body.dir) * sp; vel.z = Math.cos(body.dir) * sp;
  const ox = pos.x, oz = pos.z, n = Math.ceil(sp * dt / 0.2) || 1; for (let i = 0; i < n; i++) { pos.x += vel.x * dt / n; pos.z += vel.z * dt / n; world.solids.collide(pos, 0.34); }
  let g = floorAt(pos.x, pos.z); const run = Math.hypot(pos.x - ox, pos.z - oz); if (!body.air && run > 1e-4 && (g - pos.y) / run > 1.5 && g - pos.y > 0.06 && world.ground(pos.x, pos.z) >= g - 0.01) { pos.x = ox; pos.z = oz; g = floorAt(ox, oz); sp *= 0.5; } // too steep to walk up
  const moved = Math.hypot(pos.x - ox, pos.z - oz) / Math.max(dt, 1e-3); if (dt) body.block = damp(body.block, moved < sp * 0.6 ? 1 : 0, 9, dt); body.sp = sp; me.setSpeed(body.block > 0.5 ? Math.min(sp, moved + 0.05) : sp); if (body.block > 0.9 && moved < 0.3) body.sp = Math.min(body.sp, 1.2);
  if (input.jump && !body.air && body.prep <= 0) { me.play(null); me.leap(sp > 2); body.prep = sp > 2 ? 0.1 : 0.14; } input.jump = false; // knees bend, then the push
  if (body.prep > 0) { body.prep -= dt; if (body.prep <= 0) { body.vy = body.v0 = 4.5; body.air = true; G.sound('jump'); } }
  if (body.air) { body.vy -= 13 * dt; pos.y += body.vy * dt; me.airK = (body.v0 - body.vy) / (2 * body.v0); if (pos.y <= g && body.vy <= 0) { pos.y = g; body.air = false; me.air = false; me.land(amt > 0.1 && sp > 1.5); if (sp < 1.5) body.sp *= 0.3; cam.dip = Math.min(0.12, -body.vy * 0.016); G.sound('land'); } }
  else if (pos.y - g > 0.55) { body.air = true; body.vy = 0; body.v0 = 4.5; me.air = true; me.to('jump_run', me.c('jump_run').up, 0.3); me.airK = 0.5; } else pos.y = damp(pos.y, g, 16, dt);
  me.air = body.air; if (body.sp < 0.03) body.sp = 0;
  if (aiming) { const fc = angDiff(cam.yaw, body.dir); me.back = sp > 0.3 && Math.abs(fc) > 1.75; const face = sp > 0.3 ? (me.back ? body.dir + Math.PI : body.dir) : cam.yaw; me.yaw += angDiff(me.yaw, face) * (1 - Math.exp(-11 * dt)); } // legs follow the run while the chest follows the aim
  else { me.back = false; if (sp > 0.1 || want) me.yaw += clamp(angDiff(me.yaw, body.dir) * (1 - Math.exp(-(sp < 1.5 ? 9 : 15) * dt)), -9.5 * dt, 9.5 * dt); }
  me.down = body.down; if (body.down) me.speed = body.sp = 0; me.pos.copy(pos); const f = Math.floor(me.phase * 2); if (f !== body.foot && me.speed > 0.6 && !body.air && !me.state) G.sound('step', world.grassy ? 1 : 0); body.foot = f;
  if (world.fight) shoot(dt); if (t - body.hit > 4) body.hp = Math.min(100, body.hp + 14 * dt); body.en = Math.min(100, body.en + 21 * dt);
}
function shoot(dt) {
  body.cool -= dt; const p = POWERS[power]; if (!input.shoot || body.cool > 0 || body.en < p.cost) return; body.cool = p.cool; body.en -= p.cost;
  camera.getWorldDirection(F); C.setFromMatrixPosition(camera.matrixWorld); let far = 45, best = isTouch ? 0.955 : 0.992, aim = null; for (const f of world.foes) { D.copy(f.g.position).sub(C); const d = D.length(), c = D.dot(F) / d; if (c > best) { best = c; far = d; aim = f; } } // a small aim assist, larger on touch
  if (aim) O.copy(aim.g.position); else O.copy(C).addScaledVector(F, far); me.hand(H); D.copy(O).sub(H).normalize(); me.aimAt(D); H.copy(pos); H.y += 1.38; H.addScaledVector(D, 0.75); world.cast(p.id, H, D, save.ranks[p.id]); G.sound(p.id); G.shake(0.06);
}
function drive(dt) { world.drive(dt, input, 1 + save.ranks.car * 0.025); const c = world.car; pos.copy(c.pos); Sound.rev(Math.abs(c.v), input.gas > 0, c.bo); look.speed.value = damp(look.speed.value, clamp((c.v - 38) / 34, 0, 1) * (c.bo ? 1.5 : 0.8), 4, dt); }

/* ---------- camera ---------- */
const eye = new THREE.Vector3(), tgt = new THREE.Vector3(); let fov = 55, reach = 4;
function moveCamera(dt) {
  let want = 55; const tall = innerWidth < innerHeight;
  if (mode === 'title' || mode === 'load') { const wide = innerWidth / innerHeight > 1.15; eye.set(Math.sin(t * 0.13) * 0.18 + (wide ? -0.8 : 0), 1.42, 40.35 + (tall ? 0.9 : 0)); tgt.set(wide ? -0.8 : 0, tall ? 0.95 : 1.12, 37); camera.position.copy(eye); camera.lookAt(tgt); want = 44; }
  else if (world.car) { const c = world.car, back = c.yaw + (cam.free || 0), d = 6.3 + Math.min(1.6, Math.abs(c.v) * 0.02) + (tall ? 2.4 : 0), k = dt ? 1 - Math.exp(-9 * dt) : 1; cam.cy = cam.cy == null || !dt ? back : cam.cy + angDiff(cam.cy, back) * k; eye.set(c.pos.x - Math.sin(cam.cy) * d, 2.15 + (tall ? 0.7 : 0), c.pos.z - Math.cos(cam.cy) * d); tgt.set(c.pos.x + Math.sin(c.yaw) * 5, 0.95, c.pos.z + Math.cos(c.yaw) * 5); camera.position.copy(eye); want = 58 + clamp(c.v / 62, 0, 1.2) * 16; cam.yaw = c.yaw; }
  else if (talking) { // frame the face of the person you are talking to
    const p = talking.pos, dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d; tgt.set(p.x, pos.y + (tall ? 1.2 : 1.36), p.z); eye.set(p.x - fx * 1.75 - fz * 0.95, pos.y + 1.6, p.z - fz * 1.75 + fx * 0.95); const k = dt ? 1 - Math.exp(-6 * dt) : 1; camera.position.lerp(eye, k); (cam.t ||= tgt.clone()).lerp(tgt, k); tgt.copy(cam.t); want = 42; me.root.visible = true;
  } else {
    cam.t = null; const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), fight = world.fight, side = tall ? 0.25 : fight ? 0.62 : 0.4, dist = (fight ? 3.5 : cam.dist) + (tall ? 0.8 : 0); const jumpCut = !dt || Math.hypot((cam.px ?? 1e9) - pos.x, (cam.pz ?? 1e9) - pos.z) > 3; cam.px = jumpCut ? pos.x : damp(cam.px, pos.x, 13, dt); cam.pz = jumpCut ? pos.z : damp(cam.pz, pos.z, 13, dt); cam.dip = damp(cam.dip || 0, 0, 7, dt); const wob = Math.min(me.speed, 6) * 0.0022; O.set(cam.px, (cam.y = !dt ? pos.y : damp(cam.y ?? pos.y, pos.y, 10, dt)) + 1.52 - cam.dip + Math.sin(me.phase * TAU * 2) * wob * (me.state ? 0 : 1) + Math.sin(t * 1.1) * 0.004, cam.pz); F.set(s * cp, -sp, c * cp); D.set(-c * side, 0.12, s * side); let ok = dist;
    for (let d = 0.3; d <= dist; d += 0.15) { eye.copy(O).addScaledVector(D, Math.min(1, d)).addScaledVector(F, -d); if (world.solids.blocked(eye, 0.24) || eye.y < world.ground(eye.x, eye.z) + 0.25) { ok = Math.max(0.35, d - 0.2); break; } }
    reach = !dt ? ok : ok < reach ? ok : damp(reach, ok, 4, dt); eye.copy(O).addScaledVector(D, Math.min(1, reach)).addScaledVector(F, -reach); eye.y = Math.max(eye.y, world.ground(eye.x, eye.z) + 0.2); camera.position.copy(eye); tgt.copy(eye).add(F); me.root.visible = reach > 0.75; want = me.speed > 4 ? 60 : 52;
  }
  const talkD = talking ? Math.hypot(eye.x - talking.pos.x, eye.z - talking.pos.z) : 0, title = mode === 'title' || mode === 'load'; lens.dist = title ? 3.4 : talking ? talkD : lens.dist; lens.focus = !dt ? 0 : damp(lens.focus, title ? 0.011 : talking ? 0.015 : 0, 5, dt);
  cam.shake = Math.max(0, cam.shake - dt * 1.8); const q = Math.min(cam.shake, 1.2) ** 1.5 * 0.16; if (q > 0) { camera.position.x += rand(-q, q); camera.position.y += rand(-q, q); } camera.lookAt(tgt); fov = !dt ? want : damp(fov, want, 5, dt); if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

/* ---------- HUD ---------- */
const map = $('#map'), mg = map.getContext('2d'), txt = (s, v) => { const e = $(s); if (e.textContent !== v) e.textContent = v; }; let hudT = 0;
function hud(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.06; const S = map.width, m = world.map, car = world.car, z = S / 2 / (car ? 130 : world.id === 'veladara' ? 95 : 60), yaw = car ? car.yaw : cam.yaw, s = Math.sin(yaw), c = Math.cos(yaw), put = (x, w) => { const dx = x - pos.x, dz = w - pos.z; return [S / 2 + (-c * dx + s * dz) * z, S / 2 - (s * dx + c * dz) * z]; };
  mg.clearRect(0, 0, S, S); mg.save(); mg.beginPath(); mg.arc(S / 2, S / 2, S / 2 - 3, 0, TAU); mg.clip(); mg.fillStyle = 'rgba(8,16,38,.78)'; mg.fillRect(0, 0, S, S); mg.strokeStyle = 'rgba(120,180,255,.3)'; mg.lineWidth = 2; if (m.line) { mg.strokeStyle = 'rgba(190,215,255,.75)'; mg.lineWidth = 9; mg.beginPath(); m.line.forEach((p, i) => { const q = put(...p); mg[i ? 'lineTo' : 'moveTo'](...q); }); mg.closePath(); mg.stroke(); } else { const [a, b] = put(0, 0); for (const r of [m.r, m.r * 0.55, m.r * 0.2]) { mg.beginPath(); mg.arc(a, b, r * z, 0, TAU); mg.stroke(); } }
  for (const [x, w, col] of m.marks()) { let [a, b] = put(x, w); const d = Math.hypot(a - S / 2, b - S / 2), L = S / 2 - 14; if (d > L) { a = S / 2 + (a - S / 2) * L / d; b = S / 2 + (b - S / 2) * L / d; } mg.fillStyle = '#' + col.toString(16).padStart(6, '0'); mg.beginPath(); mg.arc(a, b, 8, 0, TAU); mg.fill(); } mg.restore();
  mg.save(); mg.translate(S / 2, S / 2); if (!car) mg.rotate(angDiff(me.yaw, cam.yaw)); mg.fillStyle = '#fff'; mg.beginPath(); mg.moveTo(0, -13); mg.lineTo(9, 10); mg.lineTo(0, 5); mg.lineTo(-9, 10); mg.closePath(); mg.fill(); mg.restore();
  txt('#shards', String(save.shards)); txt('#lvl', String(level())); if (goal) { txt('#goal b', goal.title); txt('#goal span', goal.fn()); } $('#goal').hidden = !goal; $('#hp i').style.transform = `scaleX(${clamp(body.hp / 100, 0, 1)})`; $('#en i').style.transform = `scaleX(${body.en / 100})`;
  if (car) { txt('#speed b', String(Math.round(Math.abs(car.v) * 3.6))); $('#speed i').style.transform = `scaleX(${car.boost})`; txt('#time', clock(world.race.time)); } const b = world.boss && world.boss(); $('#boss').hidden = !b; if (b) $('#boss i').style.transform = `scaleX(${clamp(b.hp / b.max, 0, 1)})`;
  near = null; let bd = 1e9; if (!talking && !paused()) for (const th of world.things) { const x = th.who ? th.who.pos.x : th.x, w = th.who ? th.who.pos.z : th.z, d = Math.hypot(pos.x - x, pos.z - w); if (d < th.r && d < bd) { bd = d; near = th; } } $('#use').hidden = !near; if (near) txt('#use span', near.label);
}

/* ---------- frame ---------- */
function step(dt) {
  t += dt; windTime.value = t; readInput(dt); if (!world) return; const live = !paused();
  if (mode === 'play' && !busy && live) { if (world.car) drive(dt); else movePlayer(dt); }
  if (body.down && live && t > body.up) getUp();
  if (live || mode === 'title') { world.update(dt, t, mode === 'play' ? pos : tgt.set(999, 0, 999), camera.position); if (!world) return; world.sparks?.update(dt, innerHeight * 1, camera.fov); }
  if (me && !world.car) { if (mode !== 'play') { me.pos.set(0, 0, 37); me.yaw = 0.12; me.setSpeed(0); } if (live) me.update(dt, floorAt); }
  if (talking) { const d = Math.hypot(pos.x - talking.pos.x, pos.z - talking.pos.z); talking.look = me.hand(O).set(pos.x, pos.y + 1.6, pos.z).clone(); (me.look ||= new THREE.Vector3()).set(talking.pos.x, talking.pos.y + 1.6, talking.pos.z); if (d > 4) closeTalk(); }
  else if (me) { if (mode !== 'play') (me.look ||= new THREE.Vector3()).copy(camera.position); else if (!world.car && !body.air && me.speed < 4 && me.aimW <= 0) { camera.getWorldDirection(F); (me.look ||= new THREE.Vector3()).copy(pos).setY(pos.y + 1.6).addScaledVector(F, 12); } else me.look = null; }
  if (party > 0) { party -= dt; if (Math.random() < dt * 3) { const x = rand(-34, 34), z = rand(-40, 20), y = rand(22, 40); O.set(x, y, z); world.sparks?.burst(O, 90, 11, { color: [0xffc24a, 0x5fb0ff, 0xff5a9a, 0x9a6cff][Math.random() * 4 | 0], power: 3, size: 0.42, life: 1.9, grav: 3 }); G.sound('boom', 0.15); } }
  if (world.party) Sound.beat(clamp(1 - (Math.hypot(pos.x - world.party[0], pos.z - world.party[1]) - 6) / 34, 0, 1) * (mode === 'play' ? 1 : 0.25));
  look.hurt.value = damp(look.hurt.value, body.hp < 30 && world.fight ? 0.35 : 0, 2.5, dt); look.fade.value = damp(look.fade.value, fadeTo, 9, dt); if (!world.car) look.speed.value = body.dash > 0 ? 0.7 : damp(look.speed.value, 0, 8, dt);
  moveCamera(dt); followSun(mode === 'play' ? pos : tgt.set(0, 0, 30), world.shadow); if (mode === 'play' && !busy) hud(dt);
}
let meter = null, frames = 0, since = 0; // M shows frames a second, draw calls and triangles
function measure(ms) { frames++; if (ms - since < 1000) return; const i = renderer.info.render; meter.textContent = `${Math.round(frames * 1000 / (ms - since))} FPS · ${i.calls} draw calls · ${(i.triangles / 1e6).toFixed(2)}M triangles · ${Q.name} quality`; frames = 0; since = ms; }
addEventListener('keydown', e => { if (e.code !== 'KeyM' || e.repeat || typing(e)) return; if (meter) { meter.remove(); meter = null; return; } meter = document.createElement('div'); meter.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:50;padding:4px 10px;border-radius:6px;background:#000a;color:#fff;font:13px/1.4 monospace;pointer-events:none'; meter.textContent = 'Measuring'; document.body.append(meter); frames = 0; since = performance.now(); });
function frame(ms) { requestAnimationFrame(frame); if (debug.hold) return; const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); if (world && !busy) watchSpeed((ms - last) / 1000); if (meter) measure(ms); last = ms; if (!world || (busy && fadeTo === 0)) return; if (busy && look.fade.value > 0.98) return; step(dt); if (world) draw(t); }
addEventListener('resize', () => { hudT = 0; });

(async function begin() {
  if (isTouch) document.body.classList.add('touch'); hudPower(); status('The Virtual Universe', 'Loading');
  try { await Promise.all([document.fonts?.load('600 40px "Exo 2"').catch(() => {}), loadClips()]); await setPerson(save.who); } catch (e) { console.error(e); $('#load span').textContent = 'The game did not load. Check your connection.'; const b = $('#load button'); b.hidden = false; b.onclick = () => location.reload(); return; }
  await travel('core', true); if (!world) return; title(); requestAnimationFrame(ms => { last = ms; frame(ms); });
})();
export const debug = { hold: false, get world() { return world; }, get me() { return me; }, pos, vel, cam, body, input, keys, step, draw: () => draw(t), travel, camera, scene, get busy() { return busy; }, get mode() { return mode; } }; window.VU = debug;
