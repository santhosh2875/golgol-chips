/* Golgol: what each part of the page does when demo mode is on. Uses demo.js. */
(() => {
  "use strict";
  if (!window.Demo) return;
  const $ = (id) => document.getElementById(id);
  const all = (sel) => [...document.querySelectorAll(sel)];
  const Z = () => window.__golgol;
  // A quick tap on a spot inside an element, the way a finger would do it.
  async function tap(d, el, x, y) {
    await d.move([x, y], 260);
    d.press(true); d.fire(el, "pointerdown", x, y);
    await d.wait(70);
    d.fire(el, "pointerup", x, y); d.press(false);
  }

  let autoWas = null;
  Demo.add("flavours", "Flavours: nine tubes on a turntable. The page takes the colour of the tube at the front.", async (d) => {
    const z = Z(), hero = $("flavours");
    if (autoWas === null) autoWas = z.S.auto;
    z.S.auto = false;
    d.say("Flavours: the arrows turn the table one tube at a time.");
    await d.click($("flavNext"), 1500);
    await d.click($("flavNext"), 1500);
    d.say("Flavours: or grab the table and spin it.");
    await d.drag(hero, [0.82, 0.5], [0.56, 0.52], 900);
    await d.wait(1500);
    d.say("Flavours: the dots jump straight to a flavour.");
    const dots = all("#flavDots button");
    await d.click(dots[(z.S.cur + 4) % dots.length], 1700);
    d.say("Flavours: tap the front tube and its lid pops.");
    const box = z.hero.boxes.find((b) => b.i === z.S.cur), r = hero.getBoundingClientRect();
    if (box) await tap(d, hero, r.left + box.x, r.top + box.y);
    await d.wait(1900);
    await d.click($("flavPrev"), 1400);
  }, { stop() { const z = Z(); z.hero.drag = null; $("flavours").classList.remove("is-drag"); if (autoWas !== null) { z.S.auto = autoWas; autoWas = null; } } });

  Demo.add("pop", "Pop the lid: keep scrolling. The lid comes off, the chips rise out and fan like a hand of cards, then you get the count.");

  Demo.add("stack", "Stack them: a chip slides over the pile. Tap to drop it. Off-centre chips make the tower lean until it falls.", async (d) => {
    const z = Z(), stage = $("stackStage"), G = z.game;
    d.say("Stack them: press Start.");
    await d.click($("stackStart"), 500);
    d.say("Stack them: tap when the sliding chip is over the pile.");
    const dropAt = async (aim) => {
      for (let n = 0; n < 900 && G.mode === "play"; n++) {
        const top = G.chips[G.chips.length - 1];
        if (!G.drop && Math.abs(z.sliderX() - (top.x + aim)) < 0.13) {
          const r = stage.getBoundingClientRect(), g = G.geo || { cx: r.width / 2, Rpx: 60 };
          const x = r.left + g.cx + z.sliderX() * g.Rpx, y = r.top + r.height * 0.5;
          d.press(true); d.fire(stage, "pointerdown", x, y); d.fire(stage, "pointerup", x, y);
          await d.move([x, y], 40);
          await d.wait(120); d.press(false);
          await d.wait(260);
          return;
        }
        await d.wait(16);
      }
    };
    for (let k = 0; k < 9 && G.mode === "play"; k++) await dropAt(k % 2 ? 0.1 : -0.08);
    d.say("Stack them: now badly. Watch the lean bar fill and the tower go.");
    for (let k = 0; k < 8 && G.mode === "play"; k++) await dropAt(0.62);
    await d.wait(1400);
    d.say("Stack them: your best tower is kept in this browser.");
    await d.wait(2400);
  }, { stop() { Z().gameReset(); } });

  Demo.add("cardsWrap", "Grab a tube: move over a card and the lid lifts. Tap the tube to spin it. + puts it in your pack.", async (d) => {
    const z = Z();
    while (z.S.box.length) z.removeAt(0);
    await d.wait(500);
    for (const i of [0, 4, 2]) {
      const c = z.shop.cards[i], card = c.card;
      d.say("Grab a tube: move over a card. The lid lifts and the chips come up.");
      await d.move({ el: card, fx: 0.3, fy: 0.4 });
      c.heat(true);
      await d.hover(card, [0.3, 0.4], [0.78, 0.55], 900);
      d.say("Grab a tube: tap the tube and it spins.");
      await d.click({ el: c.spot, fx: 0.5, fy: 0.5 }, 1100);
      d.say("Grab a tube: + puts it in your pack. Three makes a pack.");
      await d.click(c.add, 1100);
      c.heat(false);
    }
    d.say("Grab a tube: the pack is full. Build it just below.");
    await d.wait(1600);
  }, { stop() { Z().shop.cards.forEach((c) => c.heat(false)); } });

  Demo.add("build", "Build a pack: tap flavours to slide three tubes into the sleeve, take one out with ×, then add the pack to the basket.", async (d) => {
    const z = Z(), picks = all("#picks button");
    z.S.packs = 0;
    while (z.S.box.length) z.removeAt(0);
    z.boxChanged();
    await d.wait(700);
    d.say("Build a pack: tap a flavour and its tube slides into the sleeve.");
    for (const i of [1, 3, 6]) await d.click(picks[i], 850);
    d.say("Build a pack: × takes one out again.");
    await d.click(all("#removes button")[1], 1000);
    await d.click(picks[8], 1000);
    d.say("Build a pack: three tubes, one price. Add the pack to the basket.");
    await d.click($("checkout"), 2400);
  });

  Demo.add("range", "Roll the range: drag the shelf and the tubes roll along it. Tap one to stand it up.", async (d) => {
    const z = Z(), shelf = $("shelf");
    z.shelf.tubes.forEach((t) => { t.want = 0; });
    d.say("Roll the range: drag the shelf and the tubes roll.");
    await d.drag(shelf, [0.72, 0.45], [0.3, 0.47], 1200);
    await d.wait(1300);
    d.say("Roll the range: tap a tube and it stands up to show its label.");
    const r = shelf.getBoundingClientRect();
    const pick = () => z.shelf.boxes.slice().sort((a, b) => Math.abs(a.x - r.width / 2) - Math.abs(b.x - r.width / 2))[0];
    let b = pick();
    if (b) await tap(d, shelf, r.left + b.x, r.top + b.y);
    await d.wait(2200);
    b = z.shelf.boxes.find((q) => z.shelf.tubes[q.i].want) || pick();
    if (b) await tap(d, shelf, r.left + b.x, r.top + b.y);
    await d.wait(700);
    d.say("Roll the range: and back again.");
    await d.drag(shelf, [0.3, 0.45], [0.74, 0.47], 1200);
    await d.wait(1200);
  }, { stop() { const z = Z(); z.shelf.drag = null; $("shelf").classList.remove("is-drag"); z.shelf.tubes.forEach((t) => { t.want = 0; }); } });

  Demo.add("faq", "Round questions: tap one and its answer opens.", async (d) => {
    const qs = all("#qa .q button");
    for (let i = 0; i < qs.length; i++) await d.click(qs[i], 1700);
    await d.click(qs[qs.length - 1], 700);
  }, { stop() { all("#qa .q.is-open button").forEach((b) => b.click()); } });

  Demo.add("join", "Join: leave an email to hear about the tenth flavour. Nothing is sent anywhere.", async (d) => {
    const input = $("joinEmail");
    input.value = ""; $("joinMsg").textContent = "";
    await d.wait(900);
    await d.type(input, "asha@example.com");
    await d.click($("joinButton"), 2600);
  }, { stop() { $("joinEmail").value = ""; $("joinMsg").textContent = ""; } });
})();
