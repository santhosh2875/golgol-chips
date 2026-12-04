// Everything the site says lives here. Change the words, save, and reload the page.
// The company, the chips and the contact details are invented for the demo.
//
// Flavour pictures go in assets/bits (see guide.html). Until they are there,
// the site draws simple shapes by itself.
window.GOLGOL = {
  brand: "Golgol",
  sub: "Stacked chips",
  city: "Indore",
  email: "hello@golgol.example",

  // Prices in rupees. A pack holds "packSize" tubes.
  currency: "₹",
  price: 99,
  packSize: 3,
  packPrice: 249,
  weight: "110 g",
  chipsPerTube: 86,

  // The flavours, in the order they stand on the turntable.
  // "color" paints the whole page. "ink" is the text on that colour: "dark" or "light".
  // "dust" is the colour of the seasoning on the chip. "heat" is 0 to 3 chillies.
  // "file" is the name of its pictures. "shapes" are drawn until the pictures arrive:
  // potato, wheel (a slice), ball, leaf, chilli or cube, each with one or two colours.
  flavours: [
    { file: "namak", name: "Sendha Salt", color: "#2467e8", ink: "light", dust: "#fff6e0", heat: 0,
      tag: "Potato, oil, rock salt. That is the list.",
      note: "The plain one, and the hardest to get right. Pink rock salt from the hills, ground the same morning.",
      shapes: [["potato", "#c99a4b"], ["cube", "#ffe9ef"], ["leaf", "#2f9e44"]] },
    { file: "cheese", name: "Jalapeño Cheese", color: "#ffbe0b", ink: "dark", dust: "#ff8c1a", heat: 1,
      tag: "Melty first, then a green kick.",
      note: "Aged cheddar powder with pickled jalapeño. It tastes like the last corner of a plate of nachos.",
      shapes: [["cube", "#ffb21a"], ["chilli", "#3aa53a"], ["potato", "#c99a4b"]] },
    { file: "peri", name: "Laal Peri", color: "#e3122d", ink: "light", dust: "#c2140f", heat: 3,
      tag: "The red one. You were warned.",
      note: "Bird's eye chilli, garlic, lemon and smoked paprika. The heat builds for three chips, then stays.",
      shapes: [["chilli", "#e3132c"], ["wheel", "#f3d43a", "#fff6b0"], ["ball", "#f4ead2"]] },
    { file: "dahi", name: "Dahi Pudina", color: "#19a974", ink: "light", dust: "#2f8f3a", heat: 0,
      tag: "Cool curd, loud mint.",
      note: "Sour curd, fresh mint and a little roasted cumin. The one that empties first at a party.",
      shapes: [["leaf", "#2aa84a"], ["ball", "#fbfaf2"], ["wheel", "#74c020", "#f1fbb6"]] },
    { file: "tandoori", name: "Tandoori Tikka", color: "#ff6a00", ink: "dark", dust: "#b3320f", heat: 2,
      tag: "Smoke from a clay oven, on a chip.",
      note: "Kashmiri chilli, ginger, garlic and a real charcoal smoke note. No chicken was involved.",
      shapes: [["chilli", "#c21f1f"], ["ball", "#f4ead2"], ["wheel", "#f3d43a", "#fff6b0"]] },
    { file: "truffle", name: "Kali Mirch Truffle", color: "#1d1a22", ink: "light", dust: "#2b2520", heat: 1,
      tag: "The fancy one. Black pepper, black truffle.",
      note: "Cracked Malabar pepper and a whisper of truffle. Eat it slowly, with your little finger out.",
      shapes: [["ball", "#2b2622"], ["potato", "#c99a4b"], ["cube", "#f3ead8"]] },
    { file: "tomato", name: "Tomato Tulsi", color: "#ff3f7f", ink: "light", dust: "#d7263d", heat: 0,
      tag: "Sweet tomato, holy basil.",
      note: "Sun-dried tomato with tulsi and a pinch of sugar. Tastes like the top of a good pizza.",
      shapes: [["ball", "#e3262e"], ["leaf", "#2f9e44"], ["wheel", "#ee3b3b", "#ffb1a1"]] },
    { file: "wasabi", name: "Wasabi Nimbu", color: "#b8e62a", ink: "dark", dust: "#6fae1e", heat: 2,
      tag: "Up your nose, then a squeeze of lime.",
      note: "Real wasabi heat that climbs behind your eyes, cut with fresh lime. Over in four seconds.",
      shapes: [["wheel", "#5fae17", "#e6f59a"], ["leaf", "#3d9a2f"], ["ball", "#a8d44a"]] },
    { file: "imli", name: "Imli Barbecue", color: "#7a3418", ink: "light", dust: "#5a2410", heat: 1,
      tag: "Sticky, sour, smoky.",
      note: "Tamarind and jaggery cooked down like a barbecue glaze, with smoked chilli at the end.",
      shapes: [["potato", "#7b4a25"], ["chilli", "#b3261a"], ["cube", "#c8842c"]] },
  ],
  // Which flavour the page opens on (0 is the first).
  startFlavour: 1,

  intro: { note: "Counting the chips", skip: "Skip" },

  hero: {
    eyebrow: "Nine tubes · one turntable",
    hint: "Drag to spin the table, or tap a tube",
    autoplay: "Auto spin",
    heat: ["No heat", "A tickle", "Warm", "Hot"],
    price: "a tube",
  },

  // The story told while the lid pops. The last chapter is the flavour you picked.
  pop: {
    chapters: [
      { label: "The tube", title: "Round, tall, hard to squash", text: "A card tube with a steel base keeps every chip whole from the factory to your sofa. Nothing gets crushed at the bottom of a bag.",
        notes: ["Snap-on lid", "Steel base"] },
      { label: "The potato", title: "One potato, about thirty chips", text: "We cook real potato into a dough, roll it thin and cut every chip the same size. That is why they stack.",
        notes: ["Real potato", "Cut, not sliced"] },
      { label: "The stack", title: "Bent on purpose", text: "Each chip is pressed into a saddle. The curve makes it strong, makes it sit on the next one, and fits your tongue.",
        notes: ["Saddle shape", "86 in a tube"] },
      { label: "The flavour", title: null, text: null, notes: ["Dusted both sides", "No added colours"] },
    ],
    count: { label: "Chips in this tube", unit: "and they all fit" },
  },

  game: {
    label: "Play · stack them",
    title: "How high can you stack?",
    text: "A chip slides over the pile. Tap, click or press the space bar to drop it. Land it off-centre and the tower leans. Lean too far and it falls.",
    start: "Start stacking",
    again: "Stack again",
    drop: "Tap to drop",
    tap: "Tap here to start",
    height: "Chips",
    best: "Best",
    lean: "Lean",
    over: "It fell at",
    miss: "Missed the pile at",
    unit: "chips",
    grades: [[5, "A snack-sized tower."], [12, "Solid. You have steady hands."], [20, "Tall. People are watching."], [999, "A tube's worth. Go outside."]],
  },

  shop: {
    title: "Grab a tube",
    hint: "Move over a card and the lid lifts. Poke the tube to spin it. Hit + to put it in your pack.",
    add: "Add to pack",
  },

  build: {
    label: "Build a pack · concept store",
    title: ["Any three", "in one sleeve.", "Save ₹48."],
    hint: "Tap a flavour to slide it in. Tap × to take it out.",
    button: "Add pack to basket",
    fine: "Concept only. Nothing is charged.",
    drop: "Slide tubes in here",
    sleeve: "Party pack of three",
  },

  range: {
    title: "Roll the range",
    hint: "Drag the shelf and the tubes roll along it. Tap one to stand it up.",
    drag: "Drag the shelf",
  },

  faq: {
    title: "Round questions",
    text: "Asked with a mouth full, answered straight.",
    items: [
      { q: "Is Golgol a real brand?", a: "No. Golgol is an invented brand and this site is a design demo. Nothing here is for sale and nothing you type is sent anywhere." },
      { q: "Why a tube and not a bag?", a: "A bag is half air and the chips at the bottom are crumbs. A tube holds every chip whole, and it closes again." },
      { q: "Why are they all the same shape?", a: "They are cut from a sheet of potato dough and pressed into a curve, so each one sits on the next. That curve is called a saddle." },
      { q: "Which one is the hottest?", a: "Laal Peri, by a long way. Wasabi Nimbu is second, but it is over quickly. Sendha Salt has no heat at all." },
      { q: "Are the tubes drawn from photographs?", a: "No. Every tube, lid and chip is drawn live in your browser as real 3D. Only the flavour pieces around them are pictures." },
      { q: "Can the tube be recycled?", a: "In this story, yes: pull off the steel base and the card goes with paper. On a real tube, read what it says on the side." },
    ],
  },

  join: {
    title: "Hear about the tenth tube",
    text: "A tenth flavour is coming. One short email when it lands. That is all.",
    field: "Your email",
    placeholder: "you@email.com",
    button: "Tell me first",
    cta: "Tenth tube",
    done: "You are on the list. (Demo: nothing was sent.)",
    error: "Please type a full email address.",
    toast: "You are in. Keep it round.",
  },

  footer: {
    shout: "Keep it round",
    note: "Golgol is an invented brand, made for a design demo. It is not a real snack and nothing here is for sale.",
    follow: ["Instagram", "YouTube"],
  },
};
