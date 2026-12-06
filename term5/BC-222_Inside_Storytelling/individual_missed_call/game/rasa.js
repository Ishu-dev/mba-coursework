// Rasa engine data. Bharata's sutra: vibhava + anubhava + vyabhichari = rasa.
// Each option adds points to the rasas it can evoke. Highest total wins if it
// clears the threshold and leads clearly; otherwise the signs disagree and the
// result is rasabhasa (a semblance of rasa). No input for 10s gives shanta.
(function (root) {
  const VIBHAVA = [
    { id: "rain",    label: "Rain on the window",       line: "Rain smears the flyover lights.",          w: { karuna: 2, bhayanaka: 2, shringara: 1 } },
    { id: "diwali",  label: "Diwali lights outside",    line: "Every balcony on the ring road is lit.",   w: { shringara: 2, hasya: 1, adbhuta: 1, vira: 1 } },
    { id: "offer",   label: "Offer-letter email",       line: "The offer PDF is still open on the screen.", w: { vira: 2, bibhatsa: 1, karuna: 1 } },
    { id: "likes",   label: "Ping: “312 likes”",   line: "The phone keeps lighting up: 312 likes.", w: { hasya: 2, bibhatsa: 1, raudra: 1, adbhuta: 1 } },
    { id: "pass",    label: "Boarding pass",            line: "6E 2134, Gate 14, boarding 23:10.",        w: { adbhuta: 2, bhayanaka: 1, vira: 1, karuna: 1 } }
  ];
  const ANUBHAVA = [
    { id: "tears", label: "Tears",          w: { karuna: 3, shringara: 2, adbhuta: 1 } },
    { id: "laugh", label: "A laugh",        w: { hasya: 3, shringara: 1, vira: 1 } },
    { id: "fist",  label: "Clenched fist",  w: { raudra: 3, vira: 3 } },
    { id: "freeze",label: "Freeze",         w: { bhayanaka: 3, adbhuta: 3 } },
    { id: "away",  label: "Look away",      w: { bibhatsa: 3, shringara: 2, karuna: 1 } }
  ];
  const VYABHICHARI = [
    { id: "smriti",  label: "Smriti · memory",      w: { karuna: 2, shringara: 2 } },
    { id: "harsha",  label: "Harsha · joy",         w: { hasya: 2, adbhuta: 2, vira: 2 } },
    { id: "shanka",  label: "Shanka · dread",       w: { bhayanaka: 2, raudra: 1 } },
    { id: "nirveda", label: "Nirveda · weariness",  w: { bibhatsa: 2, karuna: 1 } },
    { id: "amarsha", label: "Amarsha · indignation",w: { raudra: 2, vira: 1 } }
  ];

  // Colours from Natyashastra 6 (Bharata assigns one colour per rasa).
  // Shanta has no colour in Bharata; moonlight off-white is a design choice.
  const RASA = {
    hasya:     { name: "Hasya",     gloss: "the comic",    colour: "#f4f1ea", bharata: "sita (white)",
      story: "She called three times because your post hit the family group. Mausi has forwarded it forty times. Papa wants to know what ‘leveraging synergies’ means." },
    shringara: { name: "Shringara", gloss: "the erotic, love", colour: "#1f2b66", bharata: "shyama (dark blue-black)",
      story: "It was never Maa. That contact has been saved as ‘Maa’ since second year. Ananya still has your hoodie and wants to know if you landed." },
    karuna:    { name: "Karuna",    gloss: "the pathetic, grief", colour: "#8e9096", bharata: "kapota (dove-grey)",
      story: "Papa shut the shop today, after twenty-six years. She waited until your last interview was over to tell you." },
    raudra:    { name: "Raudra",    gloss: "the furious",  colour: "#c3161c", bharata: "rakta (red)",
      story: "Sharma uncle told the whole colony your offer was ‘only day two’. She called to ask if it was true. You redial with your jaw set." },
    vira:      { name: "Vira",      gloss: "the heroic",   colour: "#d99a22", bharata: "gaura (golden)",
      story: "The bank cleared the loan papers. Your first salary goes to the EMI, and the second one to her knee surgery. You sit up straight." },
    bhayanaka: { name: "Bhayanaka", gloss: "the terrible, fear", colour: "#050505", bharata: "krishna (black)",
      story: "Three calls in four minutes. Maa never calls twice. The cab goes under the flyover and the signal drops before you can call back." },
    bibhatsa:  { name: "Bibhatsa",  gloss: "the odious",   colour: "#2152c4", bharata: "nila (blue)",
      story: "She has forwarded your biodata again. Your CTC is typed in bold under your photo. Three aunties have replied with ‘good match’." },
    adbhuta:   { name: "Adbhuta",   gloss: "the marvellous", colour: "#f2d01c", bharata: "pita (yellow)",
      story: "She is calling from the airport. Her first flight, booked without telling anyone. She is at Gate 14 with a steel tiffin of aloo puri." },
    rasabhasa: { name: "Rasabhasa", gloss: "a semblance of rasa", colour: "#7a7a7a", bharata: "none: the signs do not agree",
      story: "Your face says one thing and the moment says another. The scene almost means something, then it doesn’t." },
    shanta:    { name: "Shanta",    gloss: "the tranquil", colour: "#e6e1d3", bharata: "none (added by Abhinavagupta)",
      story: "You let it ring. The city keeps going past the window. Nothing is missing." }
  };
  const ORDER = ["hasya", "shringara", "karuna", "raudra", "vira", "bhayanaka", "bibhatsa", "adbhuta", "rasabhasa", "shanta"];
  const THRESHOLD = 4, MIN_LEAD = 1;

  function resolve(vib, anu, vya) {
    const total = {};
    for (const o of [vib, anu, vya]) for (const k in o.w) total[k] = (total[k] || 0) + o.w[k];
    const ranked = Object.entries(total).sort((a, b) => b[1] - a[1]);
    const [top, second] = [ranked[0], ranked[1] || ["", 0]];
    // Bharata's anubhava must support the rasa; a rasa with no bodily sign is false.
    const anuSupports = (anu.w[top[0]] || 0) > 0;
    if (top[1] < THRESHOLD || top[1] - second[1] < MIN_LEAD || !anuSupports) return { rasa: "rasabhasa", total };
    return { rasa: top[0], total };
  }

  root.RASA_DATA = { VIBHAVA, ANUBHAVA, VYABHICHARI, RASA, ORDER, resolve, THRESHOLD, MIN_LEAD };
  if (typeof module !== "undefined") module.exports = root.RASA_DATA;
})(typeof window !== "undefined" ? window : globalThis);
