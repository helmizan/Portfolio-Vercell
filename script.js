const still = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

/* ---------- Header: a reading travels from the sensor to the dashboard ---------- */
const hops = $$('.hops li');
const shot = $('.arrive');
const send = $('#send');
const dot = document.createElement('i');
dot.className = 'dot';
$('.hops ol').append(dot);

let sending = false;

async function sendReading() {
  if (sending) return;
  sending = true;
  shot.classList.remove('on');
  hops.forEach((hop) => hop.classList.remove('on'));
  for (let i = 0; i < hops.length; i++) {
    hops[i].classList.add('on');
    if (still.matches) continue;
    await wait(300);
    if (i < hops.length - 1) {
      const y = (hop) => `translateY(${hop.offsetTop}px)`;
      await dot.animate(
        [{ transform: y(hops[i]), opacity: 1 }, { transform: y(hops[i + 1]), opacity: 1 }],
        { duration: 450, easing: 'ease-in-out' },
      ).finished;
    }
  }
  shot.classList.add('on');
  await wait(900);
  shot.classList.remove('on');
  sending = false;
}
send.hidden = false;
send.addEventListener('click', sendReading);
if (!still.matches) setTimeout(sendReading, 700);

/* ---------- Lab topology: follow a packet through the switches and router ---------- */
const packet = $('.packet');
const log = $('.log');
const NAMES = { router: 'The router', dist: 'The distribution switch', sw10: 'SW10', sw20: 'SW20' };
const switchOf = (pc) => (pc === 'pc1' || pc === 'pc2' ? 'sw10' : 'sw20');
const vlanOf = (pc) => switchOf(pc).replace('sw', 'VLAN ');
const node = (id) => $(`[data-node="${id}"]`);
let from = 'pc1';
let to = 'pc3';
let run = 0; // goes up with every new run, so an older one knows to stop

function drawPicks() {
  $$('[data-from]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.from === from));
  $$('[data-to]').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.to === to);
    b.disabled = b.dataset.to === from;
  });
}

function clearTrace() {
  run++;
  $$('.trace .on, .trace .down').forEach((el) => el.classList.remove('on', 'down'));
  packet.getAnimations().forEach((a) => a.cancel());
  log.replaceChildren();
  return run;
}

function say(text) {
  const li = document.createElement('li');
  li.textContent = text;
  log.append(li);
}

// Moves the packet along one cable, in either direction.
async function travel(a, b) {
  const forward = $(`[data-link="${a}-${b}"]`);
  const cable = forward || $(`[data-link="${b}-${a}"]`);
  cable.classList.add('on');
  if (still.matches) return;
  const length = cable.getTotalLength();
  const points = [0, length].map((at) => cable.getPointAtLength(at));
  if (!forward) points.reverse();
  await packet.animate(
    points.map((p) => ({ cx: `${p.x}px`, cy: `${p.y}px` })),
    { duration: 600, easing: 'ease-in-out', fill: 'forwards' },
  ).finished.catch(() => {});
}

async function tracePacket() {
  const id = clearTrace();
  const [a, b] = [switchOf(from), switchOf(to)];
  const [A, B] = [from.toUpperCase(), to.toUpperCase()];
  const steps = a === b
    ? [[a, `${A} sends to ${a.toUpperCase()}.`],
      [to, `${a.toUpperCase()} passes it straight to ${B}. Both are in ${vlanOf(from)}, so it never reaches the router.`]]
    : [[a, `${A} is in ${vlanOf(from)} and ${B} is in ${vlanOf(to)}, so the packet has to go through the router.`],
      ['dist', `${a.toUpperCase()} passes it up to the distribution switch.`],
      ['router', `The trunk link carries it to the router, which moves it from ${vlanOf(from)} to ${vlanOf(to)}. This is router-on-a-stick.`],
      ['dist', `It goes back down through the distribution switch to ${b.toUpperCase()}.`],
      [b, ''],
      [to, `${b.toUpperCase()} delivers it to ${B}.`]];
  let at = from;
  node(from).classList.add('on');
  for (const [next, text] of steps) {
    if (text) say(text);
    await travel(at, next);
    if (id !== run) return;
    node(next).classList.add('on');
    at = next;
    if (!still.matches) await wait(250);
    if (id !== run) return;
  }
}

// Sends a check from the PRTG laptop along a path. Returns false if a newer run has started.
async function poll(path, id) {
  let at = 'prtg';
  for (const next of path) {
    await travel(at, next);
    if (id !== run) return false;
    at = next;
  }
  return true;
}

async function pause(id, ms = 250) {
  if (!still.matches) await wait(ms);
  return id === run;
}

const routeTo = (pc) => ['dist', switchOf(pc), pc];

function markDown(...els) {
  els.forEach((el) => {
    el.classList.remove('on');
    el.classList.add('down');
  });
}

async function configCheck() {
  const id = clearTrace();
  node('prtg').classList.add('on');
  say('A custom PRTG sensor starts the Python script on the laptop.');
  for (const path of [['dist'], ['dist', 'router'], ['dist', 'sw10'], ['dist', 'sw20']]) {
    if (!await poll(path, id)) return;
    const device = path.at(-1);
    node(device).classList.add('on');
    say(`${NAMES[device]}: log in over SSH and read the configuration.`);
    if (!await pause(id)) return;
  }
  say('Any change shows up in PRTG and is saved on the PRTG server, which is the laptop.');
}

async function loginRefused() {
  const id = clearTrace();
  node('pc1').classList.add('on');
  say('Someone on PC1 tries to log in to SW10 and the router.');
  await travel('pc1', 'sw10');
  if (id !== run) return;
  node('sw10').classList.add('on');
  say('SW10 asks for a password and keeps them out.');
  if (!await pause(id, 500)) return;
  await travel('sw10', 'dist');
  if (id !== run) return;
  await travel('dist', 'router');
  if (id !== run) return;
  node('router').classList.add('on');
  say('The router does the same.');
  if (!await pause(id, 500)) return;
  node('prtg').classList.add('on');
  say('In PRTG, other users have their own accounts without admin rights.');
}

async function healthCheck() {
  const id = clearTrace();
  node('prtg').classList.add('on');
  say('PRTG asks each PC for its status over SNMP.');
  for (const pc of ['pc1', 'pc2', 'pc3', 'pc4']) {
    if (!await poll(routeTo(pc), id)) return;
    node(pc).classList.add('on');
    say(pc === 'pc1' ? 'PC1 replies with its uptime, CPU load, memory, disk and traffic.' : `${pc.toUpperCase()} replies with the same.`);
    if (!await pause(id)) return;
  }
  say('A PC that is overloaded or running out of space shows up here.');
}

async function cableFault() {
  const id = clearTrace();
  node('prtg').classList.add('on');
  markDown($('[data-link="dist-sw20"]'));
  say('The cable between the distribution switch and SW20 is unplugged.');
  if (!await pause(id, 700) || !await poll(['dist'], id)) return;
  markDown(node('sw20'), node('pc3'), node('pc4'));
  say('PRTG gets no answer from anything past that cable, so those sensors turn red.');
  if (!await pause(id, 500) || !await poll(routeTo('pc1'), id)) return;
  node('pc1').classList.add('on');
  say('PC1 still answers. Only the VLAN 20 side is down, which points to the link to SW20.');
}

async function deviceOffline() {
  const id = clearTrace();
  node('prtg').classList.add('on');
  markDown(node('pc2'));
  say('PC2 is turned off.');
  if (!await pause(id, 700) || !await poll(['dist', 'sw10'], id)) return;
  say('PRTG gets no answer from PC2, so its sensors turn red.');
  if (!await pause(id, 500) || !await poll(routeTo('pc1'), id)) return;
  node('pc1').classList.add('on');
  say('PC1 is on the same switch and still answers, so the problem is PC2 and not the network.');
}

$('.panel').hidden = false;
$$('[data-from]').forEach((b) => b.addEventListener('click', () => {
  from = b.dataset.from;
  if (to === from) to = { pc1: 'pc3', pc2: 'pc4', pc3: 'pc1', pc4: 'pc2' }[from];
  drawPicks();
  tracePacket();
}));
$$('[data-to]').forEach((b) => b.addEventListener('click', () => {
  to = b.dataset.to;
  drawPicks();
  tracePacket();
}));
$('#trace').addEventListener('click', tracePacket);
$('#cable').addEventListener('click', cableFault);
$('#offline').addEventListener('click', deviceOffline);
$('#health').addEventListener('click', healthCheck);
$('#check').addEventListener('click', configCheck);
$('#login').addEventListener('click', loginRefused);
drawPicks();

// Play once when the topology first comes into view.
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  if (run === 0) tracePacket();
}, { threshold: 0.6 }).observe($('.trace svg'));

/* ---------- Photos open larger when clicked ---------- */
const viewer = $('#viewer');
$$('main .photos img, main .duo img, .shot').forEach((img) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'zoom';
  button.setAttribute('aria-label', `Enlarge photo: ${img.alt}`);
  img.replaceWith(button);
  button.append(img);
  button.addEventListener('click', () => {
    const large = viewer.querySelector('img');
    large.src = img.getAttribute('src');
    large.alt = img.alt;
    viewer.showModal();
  });
});
viewer.addEventListener('click', (event) => {
  if (event.target.tagName !== 'IMG') viewer.close();
});
