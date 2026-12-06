// Group 1 PP-259 deck. Style matched to the group's Zara deck: Cambria heads, Arial body,
// black/stone palette, letter-spaced section kickers, drawn diagrams, key-takeaway boxes.
const pptxgen = require("pptxgenjs");
const OUT = process.argv[2] || "deck.pptx";

const INK = "111111", CHAR = "2B2B2B", STONE = "EAE5DF", TAUPE = "8E857B", SAND = "C9C2B9",
  GREY = "7A7A7A", RULE = "DADADA", MID = "555555", WHITE = "FFFFFF", GHEE = "B8862B";
const H = "Cambria", B = "Arial";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.author = "PP-259 Group 1";
pres.title = "Too Rich to Be Poor, Too Poor to Be Rich";
pres.theme = { headFontFace: H, bodyFontFace: B };

pres.defineSlideMaster({ title: "LIGHT", background: { color: WHITE },
  slideNumber: { x: 12.3, y: 7.0, w: 0.5, h: 0.3, fontFace: B, fontSize: 10, color: GREY, align: "right" } });
pres.defineSlideMaster({ title: "DARK", background: { color: INK } });

["01","02","03","04","05","06","07","08","09","10"].forEach(t => pres.addSection({ title: t }));
const RUN = "TOO RICH TO BE POOR  ·  PP-259 GROUP 1";

// ---------- helpers ----------
function tx(s, text, o) { s.addText(text, Object.assign({ isTextBox: true, margin: 0, fontFace: B, color: CHAR, valign: "top" }, o)); }
function kicker(s, sec, presenter, dark) {
  s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 0.43, w: 0.09, h: 0.09, fill: { color: GHEE }, line: { color: GHEE } });
  tx(s, `${sec}   ·   PRESENTER ${presenter}`, { x: 0.8, y: 0.36, w: 8.0, h: 0.25, fontSize: 10, charSpacing: 2, color: dark ? SAND : GREY });
  tx(s, RUN, { x: 8.7, y: 0.36, w: 4.0, h: 0.25, fontSize: 10, charSpacing: 2, color: dark ? SAND : GREY, align: "right" });
}
function title(s, text, o) { tx(s, text, Object.assign({ x: 0.6, y: 0.72, w: 12.1, h: 0.95, fontFace: H, fontSize: 28, color: INK, valign: "middle" }, o)); }
function source(s, text, dark) { tx(s, text, { x: 0.6, y: 7.02, w: 11.3, h: 0.3, fontSize: 10, color: dark ? SAND : GREY }); }
function label(s, text, x, y, w, color) { tx(s, text.toUpperCase(), { x, y, w, h: 0.25, fontSize: 10, charSpacing: 2, color: color || GREY }); }
function line(s, x, y, w, h, color, wt) { s.addShape(pres.shapes.LINE, { x, y, w, h, line: { color: color || RULE, width: wt || 1 } }); }
function box(s, x, y, w, h, fill, lineColor) { s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: lineColor || fill, width: 1 } }); }
function takeaway(s, x, y, w, h, text, o = {}) {
  box(s, x, y, w, h, o.fill || STONE);
  label(s, o.label || "Key takeaway", x + 0.25, y + 0.15, w - 0.5, o.labelColor || TAUPE);
  tx(s, text, { x: x + 0.25, y: y + 0.45, w: w - 0.5, h: h - 0.55, fontFace: H, fontSize: o.size || 17, color: o.color || INK });
}
function arrow(s, x, y, w, color) { s.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color: color || TAUPE, width: 1.25, endArrowType: "triangle" } }); }

// ---------- 1. Cover ----------
{
  const s = pres.addSlide({ masterName: "LIGHT" });
  tx(s, "PP-259 CONSUMPTION CULTURE AND MARKETS   ·   GROUP 1", { x: 0.8, y: 0.7, w: 7.3, h: 0.3, fontSize: 11, charSpacing: 2, color: GREY });
  tx(s, "Too Rich to Be Poor,", { x: 0.75, y: 1.35, w: 7.4, h: 0.9, fontFace: H, fontSize: 46, color: INK });
  tx(s, "Too Poor to Be Rich", { x: 0.75, y: 2.15, w: 7.4, h: 0.9, fontFace: H, fontSize: 46, color: INK });
  tx(s, "The identity crisis of India's new middle class", { x: 0.8, y: 3.25, w: 7.0, h: 0.6, fontFace: H, fontSize: 24, italic: true, color: TAUPE });
  tx(s, "What our own households tell us about status, taste, credit and the gap between generations", { x: 0.8, y: 4.0, w: 6.8, h: 0.8, fontSize: 16, color: MID });
  line(s, 0.8, 5.3, 6.8, 0);
  label(s, "Group members", 0.8, 5.45, 6.8);
  tx(s, ["Group member","Group member","Group member","Group member","Group member","Group member","Group member","Ishu Chaudhary","Group member","Group member"].map(n => n.replace(/ /g, "\u00A0")).join("  ·  "),
    { x: 0.8, y: 5.75, w: 6.9, h: 0.65, fontSize: 11, color: CHAR, lineSpacingMultiple: 1.2 });
  label(s, "Course", 0.8, 6.5, 3);
  tx(s, "Prof. Manish Thakur  ·  IIM Calcutta  ·  9 November 2026", { x: 0.8, y: 6.78, w: 6.8, h: 0.3, fontSize: 11 });
  box(s, 8.35, 0, 4.98, 7.5, INK);
  label(s, "The central question", 8.9, 1.4, 3.9, SAND);
  line(s, 8.9, 1.85, 1.0, 0, GHEE, 1.5);
  tx(s, "Who does the new middle class measure itself against, and what is consumption doing to close the gap?",
    { x: 8.9, y: 2.1, w: 3.9, h: 2.8, fontFace: H, fontSize: 27, color: WHITE });
  tx(s, "Course readings, plus accounts from members of the group whose families made the move from tier 2 towns to bigger cities.",
    { x: 8.9, y: 5.9, w: 3.9, h: 0.9, fontSize: 11, color: SAND });
}

// ---------- 2. Argument ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "01" });
  kicker(s, "01  THE ARGUMENT", 1);
  title(s, "The middle class measures itself against two moving points");
  // axis
  line(s, 1.0, 3.2, 11.3, 0, SAND, 2);
  const pts = [[1.0, "Where the family came from", "Rented homes, transfers, waiting for things", TAUPE], [6.65, "Us, now", "Campus, Zepto, no-cost EMI, Instagram", GHEE], [12.3, "Where we want to be", "A position that keeps moving up", INK]];
  pts.forEach(([x, h1, h2, c], i) => {
    s.addShape(pres.shapes.OVAL, { x: x - 0.17, y: 3.03, w: 0.34, h: 0.34, fill: { color: c }, line: { color: c } });
    const al = i === 0 ? "left" : i === 2 ? "right" : "center";
    const bx = i === 0 ? 0.8 : i === 2 ? 8.8 : 4.9;
    tx(s, h1, { x: bx, y: 2.05, w: 3.7, h: 0.5, fontFace: H, fontSize: 20, color: INK, align: al });
    tx(s, h2, { x: bx, y: 3.6, w: 3.7, h: 0.6, fontSize: 13, color: MID, align: al });
  });
  tx(s, "too rich compared to this", { x: 2.2, y: 2.75, w: 3.5, h: 0.3, fontSize: 12, italic: true, color: TAUPE, align: "center" });
  tx(s, "too poor compared to this", { x: 7.6, y: 2.75, w: 3.5, h: 0.3, fontSize: 12, italic: true, color: TAUPE, align: "center" });
  const cols = [
    ["01", "Relative, not fixed", "Middle class here is a position between the family's past and its aspiration. Income alone does not place it."],
    ["02", "Two speeds", "Since 1991 access to goods, credit and information has grown fast. Taste, habits and family values move much slower."],
    ["03", "Consumption fills the gap", "Buying, posting and paying in EMIs are how households try to close that distance. The lag between the two speeds is the identity crisis."],
  ];
  cols.forEach(([n, h1, b], i) => {
    const x = 0.6 + i * 4.1;
    line(s, x, 4.75, 3.8, 0);
    tx(s, n, { x, y: 4.88, w: 1, h: 0.3, fontSize: 11, color: GHEE, bold: true });
    tx(s, h1, { x, y: 5.15, w: 3.8, h: 0.45, fontFace: H, fontSize: 20, color: INK });
    tx(s, b, { x, y: 5.62, w: 3.75, h: 1.25, fontSize: 14, color: CHAR });
  });
  source(s, "Method: course readings and session slides, plus accounts from Group 1 members (interviews, 9 Nov 2026). Most of us grew up in versions of the same household.");
  s.addNotes("Start with the line in the title. We are not defining middle class by income bands. We define it by two reference points, the past and the aspiration, and both keep moving. The three points below are the whole talk in short. Point 3 is our thesis: the identity crisis is the lag between what we can buy and how we think.");
}

// ---------- 3. Frame ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "01" });
  kicker(s, "01  THE ARGUMENT", 1);
  title(s, "Nine ideas from class we use to read our own homes");
  const t = [
    ["Veblen", "Conspicuous consumption and emulation", "Slides 5, 6, 11"],
    ["Bourdieu", "Taste, habitus, cultural capital", "Slides 7, 13, 15"],
    ["Douglas & Isherwood", "Goods as markers that communicate", "Slide 5"],
    ["McCracken", "Patina vs fashion; rituals move meaning", "Slides 5, 8"],
    ["Belk", "Possessions as the extended self", "Slide 8"],
    ["Campbell", "Romantic ethic: longing, then disillusion", "Slides 9, 14"],
    ["Baudrillard", "Sign value over use value", "Slides 11, 12"],
    ["Bauman  ·  Ritzer", "Society of consumers; McDonaldization", "Slides 9, 10, 12"],
    ["M.N. Srinivas", "Sanskritisation as Indian emulation", "Slide 6"],
  ];
  t.forEach(([who, idea, where], i) => {
    const c = i % 3, r = Math.floor(i / 3);
    const x = 0.6 + c * 4.1, y = 1.95 + r * 1.6;
    box(s, x, y, 3.85, 1.4, r === 1 && c === 1 ? STONE : "F7F5F2");
    tx(s, String(i + 1).padStart(2, "0"), { x: x + 0.25, y: y + 0.18, w: 0.6, h: 0.3, fontSize: 11, color: GHEE, bold: true });
    tx(s, who, { x: x + 0.25, y: y + 0.42, w: 3.4, h: 0.4, fontFace: H, fontSize: 19, color: INK });
    tx(s, idea, { x: x + 0.25, y: y + 0.82, w: 3.4, h: 0.3, fontSize: 13, color: CHAR });
    tx(s, where, { x: x + 0.25, y: y + 1.1, w: 3.4, h: 0.25, fontSize: 10, color: GREY });
  });
  source(s, "Source: PP-259 session slides S02 to S10; Belk (1988), McCracken (1988), Corrigan (1997) course readings.");
  s.addNotes("Quick slide, under a minute. Say we will use these as lenses on real examples, and point to where each shows up. The prof wants analysis tied to course concepts, so naming them early helps.");
}

// ---------- 4. History timeline ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "02" });
  kicker(s, "02  HOW WE GOT HERE", 2);
  title(s, "India's middle class went from a small colonial elite to a mass market");
  line(s, 0.9, 3.35, 11.5, 0, INK, 1.5);
  const ev = [
    [0.9, "After 1857", "Colonial cities on Birmingham and Manchester lines. A small middle class copies colonial lifestyles."],
    [3.75, "Before 1991", "Consumerism has a bad name. Spending goes to weddings, festivals and the family, rarely the self."],
    [6.6, "1991 to 2005", "Liberalisation. \"The great Indian middle class\". India becomes the fifth largest consumer market."],
    [9.45, "2014 to now", "Our families: first smartphone, first car, a home on loan. Then quick commerce, no-cost EMI, Instagram."],
  ];
  ev.forEach(([x, yr, d], i) => {
    const c = i === 3 ? GHEE : INK;
    s.addShape(pres.shapes.OVAL, { x: x - 0.12, y: 3.23, w: 0.24, h: 0.24, fill: { color: c }, line: { color: c } });
    tx(s, yr, { x, y: 2.45, w: 2.7, h: 0.6, fontFace: H, fontSize: 24, color: c });
    tx(s, d, { x, y: 3.7, w: 2.6, h: 1.6, fontSize: 14, color: CHAR });
  });
  takeaway(s, 0.6, 5.55, 12.1, 1.2, "The households in our accounts are the children of the post-1991 shift. Our parents grew up with the older suspicion of spending on yourself, and we grew up with the market.");
  source(s, "Source: Prof. Thakur, PP-259 Session 2 slides (The Advent of Consumer Society) and Session 5 (Veblen, Indian examples).");
  s.addNotes("Keep this to about a minute. The point is the change in attitude: spending on yourself used to be suspect, it was weddings and family. Post 1991 that flips. Our parents carry the older attitude, which sets up the gap we talk about later.");
}

// ---------- 5. Arrival in objects ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "02" });
  kicker(s, "02  HOW WE GOT HERE", 2);
  title(s, "Arrival was measured in objects, one big purchase at a time");
  label(s, "One of our households, 2000s to 2022", 0.6, 1.85, 8);
  // years axis 2000..2024
  const x0 = 0.9, x1 = 12.4, y = 3.55, Y0 = 2006, Y1 = 2024;
  const X = (yr) => x0 + (yr - Y0) / (Y1 - Y0) * (x1 - x0);
  line(s, x0, y, x1 - x0, 0, SAND, 1.5);
  [2006, 2010, 2014, 2018, 2022].forEach(yr => { line(s, X(yr), y, 0, 0.1, SAND); tx(s, String(yr), { x: X(yr) - 0.4, y: y + 0.15, w: 0.8, h: 0.25, fontSize: 10, color: GREY, align: "center" }); });
  box(s, X(2006), 2.35, X(2017) - X(2006), 0.42, STONE);
  tx(s, "\u2190 16 years renting until 2017, moving with father's job transfers", { x: X(2006) + 0.15, y: 2.4, w: X(2017) - X(2006) - 0.3, h: 0.35, fontSize: 13, color: CHAR, valign: "middle" });
  const ms = [[2014, "First smartphone"], [2016, "First car"], [2018, "First home, on a loan"], [2022, "Loan closed"]];
  ms.forEach(([yr, t], i) => {
    s.addShape(pres.shapes.OVAL, { x: X(yr) - 0.11, y: y - 0.11, w: 0.22, h: 0.22, fill: { color: i === 2 ? GHEE : INK }, line: { color: i === 2 ? GHEE : INK } });
    tx(s, String(yr), { x: X(yr) - 0.6, y: y + 0.45, w: 1.2, h: 0.45, fontFace: H, fontSize: 22, color: INK, align: "center" });
    tx(s, t, { x: X(yr) - 0.6, y: y + 0.9, w: 1.2, h: 0.55, fontSize: 11, color: MID, align: "center" });
  });
  const c3 = [
    ["Markers", "Each object told neighbours and relatives that the family had moved up. Goods work as a public language (Douglas & Isherwood)."],
    ["Ritual", "The home loan was discussed with the joint family and father's friends; parents made the final call. Buying was a family event (McCracken)."],
    ["Display", "No first-hand car until Class 10. When it came, it was parked where people could see it (Veblen)."],
  ];
  c3.forEach(([h1, b], i) => {
    const x = 0.6 + i * 4.1;
    line(s, x, 5.25, 3.8, 0);
    tx(s, h1, { x, y: 5.35, w: 3.8, h: 0.4, fontFace: H, fontSize: 19, color: INK });
    tx(s, b, { x, y: 5.75, w: 3.75, h: 1.15, fontSize: 13, color: CHAR });
  });
  source(s, "Source: Group 1 member accounts (9 Nov 2026); Douglas & Isherwood, The World of Goods; McCracken (1988); Veblen (1899).");
  s.addNotes("This timeline is one of our households but most of us can swap in our own years. Ask the room: how many remember the day the first car came home. The three points below map it to the readings: marker, ritual, display.");
}

// ---------- 6. Relative status ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "03" });
  kicker(s, "03  STATUS AND TASTE", 3);
  title(s, "Look down and we are rich, look up and we are poor");
  // ladder
  const lx = 0.9, lw = 5.4;
  box(s, lx, 1.95, lw, 1.15, "F7F5F2");
  label(s, "Above us", lx + 0.25, 2.05, 3);
  tx(s, "Richer relatives, batchmates from metro schools, the families on Instagram. Next to them we feel poor.", { x: lx + 0.25, y: 2.35, w: lw - 0.5, h: 0.7, fontSize: 13 });
  box(s, lx, 3.3, lw, 1.15, INK);
  label(s, "Us", lx + 0.25, 3.4, 3, SAND);
  tx(s, "Essentials covered, eating out once a month, luxury only now and then.", { x: lx + 0.25, y: 3.7, w: lw - 0.5, h: 0.7, fontSize: 14, color: WHITE });
  box(s, lx, 4.65, lw, 1.15, "F7F5F2");
  label(s, "Below us", lx + 0.25, 4.75, 3);
  tx(s, "Some neighbours and parts of the extended family. Next to them we look rich, and they watch what we buy.", { x: lx + 0.25, y: 5.05, w: lw - 0.5, h: 0.7, fontSize: 13 });
  tx(s, "▲ we watch", { x: 6.45, y: 3.1, w: 1.5, h: 0.3, fontSize: 11, color: TAUPE });
  tx(s, "▼ we are watched", { x: 6.45, y: 4.5, w: 1.8, h: 0.3, fontSize: 11, color: TAUPE });
  tx(s, "“Rich enough to buy essentials and dine out once a month, too poor to afford a first-hand car till I was in Class 10.”",
    { x: 8.2, y: 1.95, w: 4.5, h: 1.9, fontFace: H, fontSize: 22, color: INK });
  tx(s, "Group 1 member", { x: 8.2, y: 3.9, w: 4.5, h: 0.3, fontSize: 11, color: GREY });
  takeaway(s, 8.2, 4.45, 4.5, 2.35, "Veblen's emulation runs in both directions at once. Srinivas saw the same pull in Sanskritisation. The middle class has no fixed reference group, so its status is always under review.", { size: 15 });
  source(s, "Source: Veblen (1899), emulation and trickle-down; M.N. Srinivas on Sanskritisation (Session 5 slides); Group 1 accounts.");
  s.addNotes("Being rich or poor depends on who you compare with. Same family, two answers. Veblen says lower classes emulate the ones above. For the middle class it happens both ways at once, and that is tiring. Tie Sanskritisation in quickly because sir linked it to Veblen.");
}

// ---------- 7. Taste and the body ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "03" });
  kicker(s, "03  STATUS AND TASTE", 3);
  title(s, "Income rose in a decade, taste takes a generation");
  const rows = [
    ["Eating", "On the floor, or on a table meant for something else", "At a dining table"],
    ["Language", "Parents are graduates, not fluent in English", "English at home"],
    ["Ideal body", "Well-fed: milk, ghee, a heavier man. Plenty was the luxury", "Lean, gym-trained, protein"],
    ["Festivals", "Home-cooked food, even on holidays", "Eating out as the treat"],
  ];
  label(s, "", 0.6, 1.9, 2);
  tx(s, "IN MANY OF OUR HOMES", { x: 2.9, y: 1.95, w: 4.7, h: 0.3, fontSize: 10, charSpacing: 2, color: GREY });
  tx(s, "IN RICHER HOMES", { x: 7.85, y: 1.95, w: 4.5, h: 0.3, fontSize: 10, charSpacing: 2, color: GREY });
  rows.forEach(([k, a, b], i) => {
    const y = 2.35 + i * 0.82;
    line(s, 0.6, y, 12.1, 0);
    tx(s, k, { x: 0.6, y: y + 0.13, w: 2.2, h: 0.5, fontFace: H, fontSize: 19, color: INK });
    tx(s, a, { x: 2.9, y: y + 0.15, w: 4.7, h: 0.6, fontSize: 14, color: CHAR });
    tx(s, b, { x: 7.85, y: y + 0.15, w: 4.6, h: 0.6, fontSize: 14, color: MID });
  });
  line(s, 0.6, 2.35 + 4 * 0.82, 12.1, 0);
  takeaway(s, 0.6, 5.85, 12.1, 1.0, "Bourdieu: taste is class carried in the body. Money can change in ten years. Habitus (how we eat, speak and sit) lags behind, and the embarrassment marks the boundary.", { size: 16 });
  source(s, "Source: Bourdieu, Distinction (Session 6 slides: taste, habitus, cultural capital); Group 1 accounts.");
  s.addNotes("These are things most of us lived. Eating on the floor felt normal until you visited a richer relative. The heavier body as ideal comes from a time when food was scarce. Bourdieu calls this habitus. Income moved fast, these habits did not.");
}

// ---------- 8. Patina ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "04" });
  box(s, 0, 0, 5.3, 7.5, INK);
  s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 0.43, w: 0.09, h: 0.09, fill: { color: GHEE }, line: { color: GHEE } });
  tx(s, "04  POSSESSIONS AND TIME", { x: 0.8, y: 0.36, w: 4.3, h: 0.25, fontSize: 10, charSpacing: 2, color: SAND });
  tx(s, "PRESENTER 4", { x: 0.8, y: 0.62, w: 4.3, h: 0.25, fontSize: 10, charSpacing: 2, color: SAND });
  tx(s, "“", { x: 0.5, y: 1.2, w: 1.5, h: 1.3, fontFace: H, fontSize: 110, color: GHEE });
  tx(s, "Mom still holds every cloth I wore, from when I was one year old to now.", { x: 0.6, y: 2.4, w: 4.2, h: 2.2, fontFace: H, fontSize: 26, color: WHITE });
  tx(s, "Old clothes become cleaning cloths, or get sewn into something new. It feels awkward when outsiders see them drying on the terrace.", { x: 0.6, y: 4.8, w: 4.2, h: 1.4, fontSize: 14, color: SAND });
  tx(s, "Group 1 member", { x: 0.6, y: 6.4, w: 4.2, h: 0.3, fontSize: 11, color: GREY });
  tx(s, "Our mothers keep things, the market sells newness", { x: 5.9, y: 0.72, w: 6.8, h: 0.95, fontFace: H, fontSize: 28, color: INK, valign: "middle" });
  // patina vs fashion
  const col = (x, head, sub, items, fill, fc) => {
    box(s, x, 1.95, 3.25, 3.1, fill);
    tx(s, head, { x: x + 0.25, y: 2.1, w: 2.8, h: 0.45, fontFace: H, fontSize: 22, color: fc });
    tx(s, sub, { x: x + 0.25, y: 2.55, w: 2.8, h: 0.3, fontSize: 11, color: fc === WHITE ? SAND : GREY });
    tx(s, items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })), { x: x + 0.25, y: 2.95, w: 2.85, h: 2.0, fontSize: 13, color: fc === WHITE ? WHITE : CHAR, paraSpaceAfter: 6 });
  };
  col(5.9, "Patina", "value from age and family history", ["Clothes kept for decades", "Reused, repaired, re-sewn", "Status from continuity"], STONE, INK);
  col(9.45, "Fashion", "value from being new", ["Quick commerce, sales, drops", "Replaced, not repaired", "Status from novelty"], CHAR, WHITE);
  takeaway(s, 5.9, 5.3, 6.8, 1.5, "McCracken: patina once proved standing, fashion now does. Belk: those clothes hold the child's extended self. The awkwardness on the terrace shows which logic the outside world rewards today.", { size: 14 });
  tx(s, "Source: McCracken (1988), patina and fashion; Belk (1988); Group 1 accounts.", { x: 5.9, y: 7.02, w: 6.2, h: 0.3, fontSize: 10, color: GREY });
  s.addNotes("This is a story a lot of us share, mothers keeping everything. McCracken calls it patina, value that comes from age. The market runs on fashion, value from newness. We feel embarrassed by the terrace, which tells you the newness logic has won outside the home, even if inside the home the old one still holds.");
}

// ---------- 9. Waiting to instant (loop) ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "04" });
  kicker(s, "04  POSSESSIONS AND TIME", 4);
  title(s, "Waiting made small things feel big");
  // left: then vs now numbers
  label(s, "Then", 0.6, 1.95, 3);
  tx(s, "$3–4", { x: 0.6, y: 2.2, w: 3.0, h: 0.9, fontFace: H, fontSize: 54, color: INK });
  tx(s, "a water park ticket on a visit to cousins, and it felt like a dream come true", { x: 0.6, y: 3.1, w: 3.6, h: 0.8, fontSize: 14, color: CHAR });
  line(s, 0.6, 4.15, 3.6, 0);
  label(s, "Now", 0.6, 4.3, 3);
  tx(s, "10 min", { x: 0.6, y: 4.55, w: 3.4, h: 0.9, fontFace: H, fontSize: 54, color: GHEE });
  tx(s, "Zepto, Blinkit, Zomato, Amazon on campus, many times a week. The water park thrill is gone.", { x: 0.6, y: 5.45, w: 3.6, h: 0.9, fontSize: 14, color: CHAR });
  // Campbell loop
  const cx = 5.7, cy = 2.05;
  s.addShape(pres.shapes.OVAL, { x: cx, y: cy + 0.3, w: 3.9, h: 3.9, fill: { color: WHITE }, line: { color: SAND, width: 1.5, dashType: "dash" } });
  tx(s, "CAMPBELL'S LOOP", { x: cx + 1.17, y: cy + 1.85, w: 1.56, h: 0.3, fontSize: 9, charSpacing: 1, color: GREY, align: "center" });
  tx(s, "repeats, faster\neach time", { x: cx + 1.2, y: cy + 2.15, w: 1.5, h: 0.55, fontSize: 11, italic: true, color: TAUPE, align: "center" });
  const nodes = [[cx + 0.85, cy, "01  Longing", "imagine the thing"], [cx + 2.75, cy + 1.75, "02  Getting it", "now in 10 minutes"], [cx + 0.85, cy + 3.55, "03  Disillusion", "“no great feeling”"], [cx - 1.05, cy + 1.75, "04  New want", "the target moves"]];
  nodes.forEach(([x, y, h1, h2], i) => {
    box(s, x, y, 2.2, 0.85, i === 1 ? INK : STONE);
    tx(s, h1, { x: x + 0.15, y: y + 0.08, w: 1.95, h: 0.35, fontSize: 13, bold: true, color: i === 1 ? WHITE : INK });
    tx(s, h2, { x: x + 0.15, y: y + 0.45, w: 1.95, h: 0.3, fontSize: 12, color: i === 1 ? SAND : MID });
  });
  takeaway(s, 10.0, 4.95, 2.7, 1.9, "Campbell: the pleasure sits in the longing. Ritzer: ten-minute delivery removes the wait that made the reward.", { size: 13 });
  source(s, "Source: Campbell, The Romantic Ethic (Session 3); Ritzer, McDonaldization (Session 10); Group 1 accounts. Ticket price as remembered by a member.");
  s.addNotes("Then: a small ticket felt huge because we waited for it. Now: delivery in ten minutes, and many first-time experiences give no great feeling after. Campbell explains it, the pleasure is in wanting, getting it ends it. Walk the loop clockwise.");
}

// ---------- 10. Credit ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "05" });
  kicker(s, "05  CREDIT", 5);
  title(s, "Credit lets us rent the lifestyle before we hold the position");
  const st = [
    ["Parents", "A home loan", "Years of EMIs, discussed with the joint family, finally closed. Debt was serious and rare.", STONE, INK],
    ["Father's rule", "Never an iPhone on EMI", "A phone is bought when the money is there. Borrowing for a gadget would feel like showing off.", "F7F5F2", INK],
    ["Us", "No-cost EMI by default", "Phones and laptops on monthly instalments, without a second thought.", INK, WHITE],
  ];
  st.forEach(([k, h1, b, f, c], i) => {
    const x = 0.6 + i * 4.15;
    box(s, x, 1.95, 3.8, 2.6, f);
    label(s, k, x + 0.25, 2.1, 3.3, c === WHITE ? SAND : GREY);
    tx(s, h1, { x: x + 0.25, y: 2.4, w: 3.3, h: 0.8, fontFace: H, fontSize: 22, color: c });
    tx(s, b, { x: x + 0.25, y: 3.25, w: 3.3, h: 1.2, fontSize: 14, color: c === WHITE ? WHITE : CHAR });
    if (i < 2) arrow(s, x + 3.82, 3.25, 0.3);
  });
  takeaway(s, 0.6, 4.85, 7.4, 1.95, "Bauman: in a society of consumers you are what you can pay for each month. Credit lets the look of the upper middle class arrive years before the income does.", { size: 16 });
  box(s, 8.3, 4.85, 4.4, 1.95, WHITE, INK);
  label(s, "Question for the room", 8.55, 5.0, 4);
  tx(s, "If EMI lets everyone look upper middle class, can goods still tell you who someone is?", { x: 8.55, y: 5.3, w: 3.95, h: 1.4, fontFace: H, fontSize: 17, color: INK });
  source(s, "Source: Bauman, Consuming Life / society of consumers (Session 9); Group 1 accounts.");
  s.addNotes("Three generations of attitude to debt on one slide. Parents took one big loan, for a house, and took years to close it. Father would never put a phone on EMI. We do it by default. Ask the room the question on the right and give them five seconds.");
}

// ---------- 11. Experiences ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "06" });
  kicker(s, "06  DISPLAY", 6);
  title(s, "Our milestones are trips and concerts, and they are made to be posted");
  const L = ["Car", "Smartphone", "House"], R = ["Trips", "Concerts", "Dining out", "Foreign travel"];
  label(s, "Parents' milestones: things", 0.6, 1.95, 5);
  L.forEach((t, i) => { box(s, 0.6, 2.3 + i * 0.72, 3.3, 0.58, STONE); tx(s, t, { x: 0.8, y: 2.3 + i * 0.72, w: 3, h: 0.58, fontFace: H, fontSize: 18, color: INK, valign: "middle" }); });
  arrow(s, 4.15, 3.2, 0.9, INK);
  label(s, "Our milestones: experiences", 5.3, 1.95, 5);
  R.forEach((t, i) => { box(s, 5.3, 2.3 + i * 0.72, 3.3, 0.58, CHAR); tx(s, t, { x: 5.5, y: 2.3 + i * 0.72, w: 3, h: 0.58, fontFace: H, fontSize: 18, color: WHITE, valign: "middle" }); });
  tx(s, "Campus signals: trips and sneakers", { x: 5.3, y: 5.25, w: 3.4, h: 0.4, fontSize: 13, italic: true, color: TAUPE });
  tx(s, "“It feels good that we too are doing something exciting, because this is the time to be doing it.”", { x: 9.0, y: 2.0, w: 3.7, h: 2.1, fontFace: H, fontSize: 21, color: INK });
  tx(s, "Group 1 member, on posting to Instagram", { x: 9.0, y: 4.15, w: 3.7, h: 0.3, fontSize: 11, color: GREY });
  takeaway(s, 9.0, 4.6, 3.7, 2.2, "Baudrillard: the trip is consumed partly as a sign. Veblen's conspicuous leisure, updated for a feed.", { size: 15 });
  source(s, "Source: Baudrillard, sign value (Session 8); Veblen, conspicuous leisure (Session 5); Group 1 accounts.");
  s.addNotes("Our parents' milestones were objects you could park or live in. Ours are experiences. But we post them, so the experience works as a sign too, Baudrillard. Veblen's leisure class showed it did not need to work; we show we have time and money to travel.");
}

// ---------- 12. Wedding ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "06" });
  kicker(s, "06  DISPLAY", 6);
  title(s, "Wedding display moved from ghee to Instagram");
  tx(s, "THEN", { x: 2.9, y: 1.95, w: 4.3, h: 0.3, fontSize: 10, charSpacing: 2, color: GREY });
  tx(s, "NOW", { x: 8.2, y: 1.95, w: 4.3, h: 0.3, fontSize: 10, charSpacing: 2, color: GHEE });
  const rows = [
    ["Venue", "Dharamshala, or eating together in bulk at a temple", "Destination weddings"],
    ["What is shown", "Quality of ingredients. Ghee always took the limelight", "Pre-wedding shoots, reels posted two months ahead"],
    ["Invitation", "Groom's parents travel far to hand over the card", "Forwarded on WhatsApp groups"],
  ];
  rows.forEach(([k, a, b], i) => {
    const y = 2.35 + i * 1.0;
    line(s, 0.6, y, 12.1, 0);
    tx(s, k, { x: 0.6, y: y + 0.15, w: 2.2, h: 0.6, fontFace: H, fontSize: 19, color: INK });
    tx(s, a, { x: 2.9, y: y + 0.17, w: 4.6, h: 0.75, fontSize: 14, color: CHAR });
    arrow(s, 7.6, y + 0.4, 0.4);
    tx(s, b, { x: 8.2, y: y + 0.17, w: 4.5, h: 0.75, fontSize: 14, color: INK, bold: true });
  });
  line(s, 0.6, 5.35, 12.1, 0);
  takeaway(s, 0.6, 5.6, 8.6, 1.2, "Display moved from substance to image, use value to sign value (Baudrillard). The WhatsApp invite trades the ritual journey for efficiency (Ritzer).", { size: 15 });
  tx(s, "Group 4 presents on weddings in detail today, so we keep this to one slide.", { x: 9.5, y: 5.75, w: 3.2, h: 0.9, fontSize: 12, italic: true, color: GREY });
  source(s, "Source: Baudrillard (Session 8); Ritzer (Session 10); Veblen, conspicuous waste (Session 5); Group 1 accounts.");
  s.addNotes("Keep it short, Group 4 covers weddings. The point for us: what was shown off used to be the food itself, the ghee. Now it's the images. And the invite card journey, which was a ritual, became a forward.");
}

// ---------- 13. Reverse socialisation ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "07" });
  kicker(s, "07  THE FAMILY", 7);
  title(s, "Now children push parents to spend on themselves");
  // two arrows
  const flow = (y, from, to, what, dark) => {
    box(s, 0.6, y, 1.9, 0.75, dark ? INK : STONE);
    tx(s, from, { x: 0.6, y, w: 1.9, h: 0.75, fontFace: H, fontSize: 18, color: dark ? WHITE : INK, align: "center", valign: "middle" });
    arrow(s, 2.6, y + 0.375, 1.6, dark ? GHEE : TAUPE);
    box(s, 4.3, y, 1.9, 0.75, dark ? STONE : INK);
    tx(s, to, { x: 4.3, y, w: 1.9, h: 0.75, fontFace: H, fontSize: 18, color: dark ? INK : WHITE, align: "center", valign: "middle" });
    tx(s, what, { x: 2.5, y: y - 0.32, w: 1.9, h: 0.3, fontSize: 11, italic: true, color: TAUPE, align: "center" });
  };
  label(s, "Then", 0.6, 1.95, 2);
  flow(2.6, "Parents", "Children", "grade sheets", false);
  label(s, "Now", 0.6, 3.65, 2);
  flow(4.3, "Children", "Parents", "health reports", true);
  tx(s, "Out of fear of losing them, not revenge. It brings ego clashes and “our parents did it, society does it, and they're fine.”", { x: 0.6, y: 5.35, w: 5.6, h: 0.9, fontSize: 13, color: CHAR });
  label(s, "What we push our parents to do", 6.8, 1.95, 6);
  const asks = ["Eat less oil, more protein", "Spend on yourselves, stop saving everything", "Buy something on impulse sometimes", "Care less about “log kya kahenge”", "Travel more, rest more, join a gym", "Take medicines on time"];
  asks.forEach((t, i) => {
    const y = 2.3 + i * 0.47;
    tx(s, String(i + 1).padStart(2, "0"), { x: 6.8, y, w: 0.5, h: 0.4, fontSize: 12, color: GHEE, bold: true });
    tx(s, t, { x: 7.3, y, w: 5.4, h: 0.4, fontSize: 15, color: INK });
  });
  takeaway(s, 6.8, 5.25, 5.9, 1.55, "Cultural capital now flows from child to parent (Bourdieu), and the thrift ethic gives way to Campbell's consumer ethic inside one home. Buying for parents also feels like repaying their sacrifice.", { size: 14 });
  source(s, "Source: Bourdieu (Session 6); Campbell (Session 3); Group 1 accounts. One member bought his parents a phone as “repayment”.");
  s.addNotes("This one is our strongest original point. Socialisation usually runs parent to child. Here we teach parents to consume, spend on yourself, travel, relax. The power dynamic flips, we scold them on health reports the way they scolded us on grades. Spending on them is also how we say thank you, which makes care something we buy.");
}

// ---------- 14. Costs ----------
{
  const s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "08" });
  kicker(s, "08  WHAT IT COSTS", 8);
  title(s, "The target keeps moving, and that has a cost");
  const c = [
    ["01", "A moving target", "Fixed where it matters, racing everywhere else. Standing still feels like falling behind, and FOMO follows."],
    ["02", "Lost patience", "When there were fewer sources of pleasure, small things satisfied more. Many first-time experiences now give little afterwards."],
    ["03", "Distance at home", "Higher education makes parents' advice feel less relevant. Talk shifts from jalebi, toys and relatives' visits to career, diet and workouts."],
    ["04", "Talents given up", "Our parents set aside their passions to survive. Standing out drew shame, and with everyone struggling there was no support."],
  ];
  c.forEach(([n, h1, b], i) => {
    const x = 0.6 + i * 3.075;
    box(s, x, 1.95, 2.85, 3.1, i === 0 ? INK : "F7F5F2");
    const dk = i === 0;
    tx(s, n, { x: x + 0.22, y: 2.1, w: 1, h: 0.4, fontFace: H, fontSize: 20, color: dk ? GHEE : TAUPE });
    tx(s, h1, { x: x + 0.22, y: 2.5, w: 2.45, h: 0.5, fontFace: H, fontSize: 19, color: dk ? WHITE : INK });
    tx(s, b, { x: x + 0.22, y: 3.05, w: 2.45, h: 1.9, fontSize: 13, color: dk ? SAND : CHAR });
  });
  line(s, 0.6, 5.35, 1.0, 0, GHEE, 1.5);
  tx(s, "“We will be too rich compared to what we were, but still too poor from the position we aspire to be at.”", { x: 0.6, y: 5.5, w: 9.0, h: 1.3, fontFace: H, fontSize: 22, color: INK });
  tx(s, "Bauman's consumer is never satisfied; Campbell's loop never closes.", { x: 9.9, y: 5.6, w: 2.8, h: 1.1, fontSize: 13, color: MID });
  source(s, "Source: Bauman (Session 9); Campbell (Session 3); Group 1 accounts.");
  s.addNotes("This is the critique slide. Four costs. Read the quote slowly, it sums up the title. Point out that assuming the target will keep moving is also how we cope, which is why it never ends.");
}

// ---------- 15. Conclusion (dark) ----------
{
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: "09" });
  kicker(s, "09  CONCLUSION", 9, true);
  tx(s, "Same information as the rich, different capital to use it", { x: 0.6, y: 0.72, w: 12.1, h: 0.95, fontFace: H, fontSize: 30, color: WHITE, valign: "middle" });
  const st = [
    ["01", "Access", "Phones and the internet give the new middle class roughly the same information and goods as the rich."],
    ["02", "Capital", "What a family does with that access depends on cultural and social capital built over generations (Bourdieu)."],
    ["03", "Mindset", "Goods and credit change in years. Mindset changes over generations, and that lag is the identity crisis."],
  ];
  st.forEach(([n, h1, b], i) => {
    const x = 0.6 + i * 4.15;
    line(s, x, 2.15, 3.7, 0, GHEE, 1.5);
    tx(s, n, { x, y: 2.3, w: 1, h: 0.3, fontSize: 11, color: SAND });
    tx(s, h1, { x, y: 2.6, w: 3.7, h: 0.6, fontFace: H, fontSize: 28, color: WHITE });
    tx(s, b, { x, y: 3.3, w: 3.6, h: 1.4, fontSize: 15, color: SAND });
    if (i < 2) tx(s, "→", { x: x + 3.7, y: 2.6, w: 0.4, h: 0.6, fontSize: 22, color: GHEE });
  });
  line(s, 0.6, 5.15, 1.0, 0, GHEE, 1.5);
  tx(s, "Some delayed gratification is worth keeping on purpose, for us and for the kids who will grow up with everything.", { x: 0.6, y: 5.35, w: 11.5, h: 1.2, fontFace: H, fontSize: 24, italic: true, color: WHITE });
  source(s, "Source: Bourdieu, cultural and social capital (Session 6); group synthesis.", true);
  s.addNotes("Close on the three words: access, capital, mindset. Then the last line, which is our one recommendation. Then hand over to Q and A.");
}

// ---------- 16. Questions (dark) ----------
{
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: "10" });
  tx(s, "10  DISCUSSION   ·   PRESENTER 10", { x: 0.8, y: 0.36, w: 8, h: 0.25, fontSize: 10, charSpacing: 2, color: SAND });
  tx(s, "Thank you", { x: 0.6, y: 1.5, w: 7, h: 1.2, fontFace: H, fontSize: 60, color: WHITE });
  tx(s, "Over to you", { x: 0.6, y: 2.7, w: 7, h: 0.6, fontFace: H, fontSize: 26, italic: true, color: SAND });
  label(s, "Three questions we'd like to hear on", 0.6, 4.1, 8, SAND);
  const q = ["Is this a new middle class, or the old upward mobility with better phones?", "Where do you sit on your own ladder: who are you rich next to, and poor next to?", "What from your parents' way of living would you want your children to keep?"];
  q.forEach((t, i) => {
    tx(s, String(i + 1).padStart(2, "0"), { x: 0.6, y: 4.5 + i * 0.6, w: 0.6, h: 0.45, fontSize: 13, color: GHEE, bold: true });
    tx(s, t, { x: 1.2, y: 4.5 + i * 0.6, w: 11, h: 0.45, fontSize: 17, color: WHITE });
  });
  s.addNotes("Prepared answers. 1) New because of three post-2010 changes: no-cost EMI and BNPL, quick commerce, and Instagram as a display stage. 2) If asked whether this is only our experience: these accounts come from most of us in the group, from tier 2 to tier 1 families, and the pattern repeats across the batch. 3) If asked where the critique is: slides 9, 10, 12 and 14.");
}

pres.writeFile({ fileName: OUT }).then(f => console.log("wrote", f));
