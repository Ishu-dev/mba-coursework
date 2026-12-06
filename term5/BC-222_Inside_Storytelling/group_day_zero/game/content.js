/* DAY ZERO content: every word the players read, plus the numbers behind the rules.
   Classic script, also loads in Node. Never use the em dash character in this file. */
(function (root) {
  'use strict';

  var Q = '’';

  var content = {

    /* ------------------------------------------------------------------ rules */
    rules: {
      trustStart: 6,          // Batch Trust, 0-10, hidden until the flip
      bondsStart: 2,          // per team, hidden
      selfStart: 2,           // per team, hidden
      grindThreshold: 3,      // this many Diamond picks in one week = each gets 1 less
      pactTrust: 3,           // trust bonus when every team helps
      baseSlots: 4,           // firms on Day Zero = baseSlots + trust (trust 6 = the normal 10)
      expectedSlots: 10,      // the normal Day Zero list; fewer = firms skipped, more = bonus firms
      maxSlots: 14,
      offerWeightPower: 1.3,  // >1 means leaders take a bigger share of offers
      ctcByRank: [41, 33, 26, 19],
      ctcPerTrust: 1.5,       // each trust point above/below the start moves CTC by this many LPA
      /* Day 1 and Day 2 */
      placedAt: 2,            // a team counts as placed once it holds this many offers
      dayTiles: 6,            // firms on the Day 1 and Day 2 lists
      dayBaseSlots: [5, 3],   // firms that come on Day 1 and Day 2, before goodwill (Ishu: 5 and 3)
      dayMinSlots: 2,         // never fewer than this on a day
      voteLockMs: 3000,       // a vote locks 3 s after the player's last change
      dayCapPerTeam: 2,       // most offers one team can take in a day
      dayCtc: [22, 16],       // CTC (LPA) for Day 1 and Day 2 offers at the starting trust
      returnTrust: 5,         // Batch Trust needed on Day 1 for firms that skipped Day Zero to come back
      maxReturning: 2
    },

    /* ------------------------------------------------------------------ teams */
    /* ids are internal and stay as they were; players only see name, full, emoji and the art */
    teams: [
      { id: 'kingfisher', name: 'Team Munna',  full: 'Munna the Fish',   animal: 'fish',   emoji: '🐟', color: '#2EA8FF', dark: '#0B3A5C', shape: 'circle' },
      { id: 'myna',       name: 'Team Chutki', full: 'Chutki the Cat',   animal: 'cat',    emoji: '🐱', color: '#FFB020', dark: '#5C3E06', shape: 'triangle' },
      { id: 'parakeet',   name: 'Team Monty',  full: 'Monty the Lizard', animal: 'lizard', emoji: '🦎', color: '#3DDC84', dark: '#0E4A2B', shape: 'square' },
      { id: 'bulbul',     name: 'Team Sheru',  full: 'Sheru the Dog',    animal: 'dog',    emoji: '🐶', color: '#FF4D5E', dark: '#5C1119', shape: 'diamond' }
    ],

    /* Bartle types. symbol is the picture players see (Ishu, 22 Nov: swords, two people, not card suits); suitGlyph is the old card suit, for Bartle's own paper title */
    suits: {
      diamond: { symbol: '🏆', suitGlyph: '♦', label: 'Achievers',   single: 'Achiever',   blurb: 'You played for the points. Bartle’s Achievers want to win the game the designer built.' },
      spade:   { symbol: '🧭', suitGlyph: '♠', label: 'Explorers',   single: 'Explorer',   blurb: 'You played to find out what was there. Explorers care about the world more than the score.' },
      heart:   { symbol: '👥', suitGlyph: '♥', label: 'Socialisers', single: 'Socialiser', blurb: 'You played for the people. Socialisers treat a game as a reason to be together.' },
      club:    { symbol: '⚔️', suitGlyph: '♣', label: 'Killers',     single: 'Killer',     blurb: 'You played against the others. Killers want their win to cost someone.' }
    },

    /* ------------------------------------------------------------------ screen copy */
    ui: {
      title: 'DAY ZERO',
      tagline: 'The last weeks before placements. One scoreboard.',
      joinPrompt: 'Scan. Pick your team. Nobody sees your name.',
      offlineNote: 'Offline mode: teams call out their choice and the presenter sets it.',
      briefing: [
        { head: 'Pick a team.', body: 'Sheru, Chutki, Monty or Munna.' },
        { head: 'Walk into a place.', body: 'That’s your vote. Your team’s majority decides.' },
        { head: 'The board counts shortlists.', body: 'Most on Day Zero wins.' },
        { head: 'You can leave the process.', body: 'Any week.' }
      ],
      votingHint: 'Vote on your phone. Your team’s majority decides.',
      leaveLine: 'or leave the process',
      lockLine: 'VOTES LOCKED',
      dayZeroTitle: 'DAY ZERO',
      dayZeroTime: 'MONDAY, 6:00 AM',
      slotsLabel: 'Firms on campus',
      slotsDarkLabel: 'did not come',
      winnerLine: '{team} wins Day Zero',
      noWinnerLine: 'Nobody took an offer today.',
      flipLead: 'The board counted one thing.',
      flipTitle: 'What the board did not count',
      trustLabel: 'Batch Trust',
      trustStartNote: 'Start of the season',
      quietWeekNote: 'A quiet week',
      quietDayNote: 'A quiet day',
      showEffects: false,     // teammates asked: no '+2 shortlists' hints on the options, the board shows the numbers after
      firmsLine: '{n} firms skipped your batch.',
      firmsLineNone: 'Every firm turned up.',
      firmsLineBonus: '{n} extra firms asked for a Day Zero slot because of how your batch behaved.',
      juniorsLine: 'Recruiters remember batches. Most of those {n} firms will skip next year’s batch too.',
      juniorsLineNone: 'Every firm said it would come back next year.',
      juniorsLineBonus: 'Next year\u2019s batch starts with those {n} extra firms on its list.',
      argueLead: 'This game argues that',
      argueHint: 'Finish the sentence on your phone.',
      creditsTitle: 'DAY ZERO',
      suitsLine: 'The pictures on every option were Bartle’s player types.',
      noTypeLabel: 'No type yet',
      noTypeBlurb: 'You watched the game instead of voting in it.',
      outsiderSender: 'Outsider ({team})',
      chatTitle: 'MBA 2025-27 | Placement Prep',
      teamPrompt: 'Pick your team',
      dayStatus: {
        placed: 'Your team is placed. Today is about the batch.',
        unplaced: 'Still interviewing. {n} firms on campus today.',
        out: 'You left the process. Watch the batch.'
      },
      dayGroupPlaced: 'Placed',
      dayGroupUnplaced: 'Still interviewing',
      dayLockedPlaced: 'for placed teams',
      dayLockedUnplaced: 'still interviewing',
      daySlotsLabel: 'Firms on campus today',
      dayReturnedLabel: 'came back',
      dayNoneLine: 'Nobody still sitting got through today.',
      firmsReturnedLine: '{m} of them came back on Day 1 because the batch looked after its own.',
      placedLabel: { day0: 'Placed on Day Zero', day1: 'Placed on Day 1', day2: 'Placed on Day 2' },
      /* one line under the trait bars on each phone: what pushed the top trait */
      why: {
        votes: 'You picked {suit} options {n} of {m} times.',
        leave: 'You voted to walk out of the process.',
        followed: 'You voted with your team {n} of {m} times.',
        against: 'You went against your team {n} {times}.',
        fast: 'You locked your vote in {s} seconds on average.',
        slow: 'You took {s} seconds on average to choose. You looked around first.',
        clues: 'You stopped at {n} notices and doors on the way.',
        emotes: 'You sent {n} reactions to the big screen.',
        talk: 'You said \u201c{line}\u201d {n} {times} in the corridor.',
        switches: 'You changed your mind {n} {times} before the lock.',
        none: 'You watched more than you voted.'
      }
    },

    /* ------------------------------------------------------------------ the five weeks
       suit: diamond = Achiever, spade = Explorer, heart = Socialiser, club = Killer.
       effects: sl = own shortlists; target = board effect on another team
       (who: leader = top rival, lowest = last place, friend, allOthers);
       bonds, self, trust = hidden. Option order is shuffled per game. */
    rounds: [
      {
        id: 'cv',
        priority: 5,
        title: 'CV Freeze',
        hook: 'CVs lock at midnight. Your neighbour’s is still a mess.',
        clock: 'TUESDAY, 11:48 PM',
        setup: 'PlaceCom locks every CV at midnight. One page has to hold two years of your life. Down the corridor, your neighbour’s CV is still a mess, and they haven’t slept since Sunday.',
        options: [
          {
            id: 'cv_polish', suit: 'diamond',
            label: 'Polish every line till 4 AM',
            short: 'Polish the CV till 4 AM',
            effects: { sl: 2 },
            effectLabel: 'Polished every line',
            chat: [
              { text: '{team} online at 4 am again. respect', tone: 'neutral' },
              { text: 'who is still editing at this hour. oh. {team}', tone: 'neutral' }
            ]
          },
          {
            id: 'cv_love', suit: 'spade',
            label: 'Add the thing you actually love',
            short: 'Add what you love',
            effects: { sl: 1, self: 2 },
            flag: 'cvLove',
            effectLabel: 'Put something real on the CV',
            chat: [
              { text: '{team} put their theatre club on a consulting CV. bold', tone: 'neutral' },
              { text: 'ok {team}’s CV actually sounds like a person wrote it', tone: 'warm' }
            ]
          },
          {
            id: 'cv_neighbour', suit: 'heart',
            label: 'Fix your neighbour’s CV first',
            short: 'Fix your neighbour’s CV',
            effects: { sl: 0, target: { who: 'lowest', amount: 1 }, bonds: 2, trust: 1 },
            flag: 'cvNeighbour',
            trustNote: '{team} fixed a neighbour’s CV at 1 AM',
            giftLabel: '{team} fixed their CV',
            chat: [
              { text: 'whoever from {team} fixed my CV at 1 am, i owe you chai for life', tone: 'warm' },
              { text: '{team} just fixed 3 CVs in the common room. who are these people', tone: 'warm' }
            ]
          },
          {
            id: 'cv_deadline', suit: 'club',
            publicLine: '{team} posted in the batch group: “CV freeze moved to 2 AM.”',
            label: 'Tell the group the freeze moved to 2 AM',
            short: 'Say freeze moved to 2 AM',
            effects: { sl: 2, target: { who: 'leader', amount: -2 }, bonds: -1, self: -1, trust: -2 },
            flag: 'fakeDeadline',
            trustNote: '{team} posted a fake deadline',
            effectLabel: 'Posted a fake deadline',
            hitLabel: 'Missed the freeze. Thanks, {team}.',
            chat: [
              { sender: 'Nikhil', text: 'WAIT. portal closed at 12?? someone said 2 am', tone: 'hostile' },
              { sender: 'Tanvi', text: 'who posted 2 am in this group. seriously. who', tone: 'hostile' }
            ]
          }
        ]
      },

      {
        id: 'prep',
        priority: 2,
        title: 'The Prep Group',
        hook: 'Your frameworks are the best in the room. Everyone knows it.',
        clock: 'SATURDAY, 9:30 PM',
        setup: 'Your case prep group has six people from three teams. Tonight you finish the casebook together. Your frameworks are the best in the room, and everyone knows it.',
        options: [
          {
            id: 'prep_alone', suit: 'diamond',
            label: 'Leave early. You’re faster alone.',
            short: 'Leave, work alone',
            effects: { sl: 2 },
            effectLabel: 'Went solo',
            chat: [
              { text: '{team} left prep at 10. “productivity” apparently', tone: 'neutral' }
            ]
          },
          {
            id: 'prep_why', suit: 'spade',
            label: 'Ask what they’d do if placements didn’t exist',
            short: 'Ask why we do this',
            effects: { sl: 0, self: 2, bonds: 1 },
            flag: 'askedWhy',
            chat: [
              { text: 'prep turned into a 3 hour conversation about life. zero cases done. worth it', tone: 'warm' }
            ]
          },
          {
            id: 'prep_teach', suit: 'heart',
            label: 'Teach your frameworks to everyone',
            short: 'Teach everyone',
            effects: { sl: 0, target: { who: 'allOthers', amount: 1 }, bonds: 2, trust: 1 },
            flag: 'taughtGroup',
            trustNote: '{team} taught the whole prep group',
            giftLabel: 'Learned {team}’s frameworks',
            chat: [
              { text: '{team}’s profitability tree is officially the batch’s tree now', tone: 'warm' }
            ]
          },
          {
            id: 'prep_freeride', suit: 'club',
            label: 'Take their notes. Share none of yours.',
            short: 'Take notes, share none',
            effects: { sl: 2, target: { who: 'allOthers', amount: -1 }, bonds: -2, self: -1, trust: -2 },
            flag: 'freeRode',
            trustNote: '{team} took the notes and left',
            effectLabel: 'Took everyone’s notes',
            hitLabel: '{team} walked off with the notes',
            chat: [
              { text: 'prep group dissolved. ask {team} why', tone: 'hostile' },
              { text: 'someone left with every casebook and shared nothing. cool. cool cool cool', tone: 'hostile' }
            ]
          }
        ]
      },

      {
        id: 'leak',
        priority: 4,
        title: 'The Leak',
        hook: 'A “confidential” shortlist PDF is going round. It might be real.',
        clock: 'WEDNESDAY, 1:12 AM',
        setup: 'A PDF lands in a private group: HALCYON PARTNERS, SHORTLIST CRITERIA, CONFIDENTIAL. It looks real. It might be. Nobody can say who sent it first.',
        options: [
          {
            id: 'leak_use', suit: 'diamond',
            label: 'Rewrite your answers to match it',
            short: 'Rewrite to match it',
            effects: { sl: 2, self: -1 },
            flag: 'usedLeak',
            effectLabel: 'Rewrote everything to match',
            chat: [
              { text: 'is anyone else just... using it?', tone: 'neutral' }
            ]
          },
          {
            id: 'leak_lake', suit: 'spade',
            label: 'Close it. Walk round the lake.',
            short: 'Close it, walk the lake',
            effects: { sl: 0, self: 2 },
            flag: 'lakeWalk',
            chat: [
              { text: '1 am lake walk. phones in pockets. 10/10 would recommend', tone: 'warm' }
            ]
          },
          {
            id: 'leak_flag', suit: 'heart',
            publicLine: '{team} posted in the batch group: “This PDF might be fake.”',
            label: 'Tell the batch it might be fake',
            short: 'Say it might be fake',
            visible: '+0 shortlists, cancels this week’s attacks',
            effects: { sl: 0, bonds: 1, trust: 2, shield: true },
            flag: 'flaggedLeak',
            trustNote: '{team} warned the batch about the PDF',
            chat: [
              { text: 'PSA from {team}: that PDF is almost certainly fake. don’t rewrite anything', tone: 'warm' }
            ]
          },
          {
            id: 'leak_doctor', suit: 'club',
            publicLine: '{team} forwarded the Halcyon PDF to everyone.',
            label: 'Edit it a little. Forward it to everyone.',
            short: 'Edit it, forward it',
            effects: { sl: 2, target: { who: 'allOthers', amount: -1 }, self: -1, trust: -3 },
            flag: 'doctoredLeak',
            trustNote: '{team} forwarded an edited PDF',
            effectLabel: 'Forwarded the edited PDF',
            hitLabel: 'Fell for the edited PDF',
            chat: [
              { text: 'there are 3 versions of this PDF now. WHO IS EDITING IT', tone: 'hostile' },
              { text: 'halcyon_criteria_v2_FINAL_final.pdf. i am losing my mind', tone: 'hostile' }
            ]
          }
        ]
      },

      {
        id: 'mock',
        priority: 3,
        title: 'Mock Interviews',
        hook: 'Two hundred people. One question. The same answer.',
        clock: 'SATURDAY, 10:00 AM',
        setup: 'Seniors are running mock interviews. The first question is always the same: “So, tell me about yourself.” Two hundred people have the same answer.',
        options: [
          {
            id: 'mock_script', suit: 'diamond',
            label: 'Memorise the perfect 90 seconds',
            short: 'Memorise 90 seconds',
            effects: { sl: 2 },
            effectLabel: 'Nailed the 90 seconds',
            chat: [
              { text: 'heard the same 90 seconds 14 times today. same joke at second 40', tone: 'neutral' }
            ]
          },
          {
            id: 'mock_story', suit: 'spade',
            label: 'Tell the story nobody else has',
            short: 'Tell your own story',
            effects: {
              sl: 1, self: 1,
              selfBonus: {
                threshold: 4, bonus: 2, hint: '+2 more if they remember you',
                chat: { text: 'the senior stopped writing and just listened to {team}. that never happens', tone: 'warm' }
              }
            },
            flag: 'ownStory',
            effectLabel: 'Told their own story',
            chat: [
              { text: '{team} told the senior about their grandmother’s shop. no framework. just the story', tone: 'warm' }
            ]
          },
          {
            id: 'mock_run', suit: 'heart',
            publicLine: '{team} is running free mocks in N24 for the whole batch.',
            label: 'Run mocks for the whole batch',
            short: 'Run mocks for all',
            effects: { sl: 0, target: { who: 'lowest', amount: 2 }, bonds: 2, trust: 1 },
            flag: 'ranMocks',
            trustNote: '{team} ran mocks for the batch',
            giftLabel: 'Free mocks from {team}',
            chat: [
              { text: '{team} ran mocks till midnight. free. legends', tone: 'warm' }
            ]
          },
          {
            id: 'mock_hoard', suit: 'club',
            publicLine: 'The toughest senior is fully booked. Every slot says {team}.',
            label: 'Book every slot with the toughest senior',
            short: 'Book every slot',
            effects: { sl: 2, target: { who: 'leader', amount: -1 }, bonds: -1, trust: -2 },
            flag: 'hoardedSlots',
            trustNote: '{team} booked every mock slot',
            effectLabel: 'Booked every slot',
            hitLabel: 'No slot left. {team} took them all.',
            chat: [
              { text: 'how is the toughest senior fully booked by ONE team', tone: 'hostile' }
            ]
          }
        ]
      },

      {
        id: 'night',
        priority: 5,
        usesFriend: true,
        title: 'The Night Before',
        hook: 'Day Zero is tomorrow. Your friend’s offer was just withdrawn.',
        clock: 'SUNDAY, 11:40 PM',
        setup: 'Day Zero is tomorrow. Your closest friend is on another team. Their pre-placement offer was withdrawn an hour ago. They’re sitting outside your room.',
        phoneSetup: 'Day Zero is tomorrow. Your closest friend is on {friend}. Their pre-placement offer was withdrawn an hour ago. They’re sitting outside your room.',
        options: [
          {
            id: 'night_text', suit: 'diamond',
            label: 'Text “you’ve got this”. Back to notes.',
            short: 'Text them, back to notes',
            effects: { sl: 2, bonds: -1 },
            flag: 'textedFriend',
            effectLabel: 'Back to the notes',
            chat: [
              { text: 'someone from {friend} has been sitting on the corridor floor for an hour', tone: 'neutral' }
            ]
          },
          {
            id: 'night_want', suit: 'spade',
            label: 'Ask yourself if you even want this',
            short: 'Ask if you want this',
            effects: { sl: 0, self: 3 },
            flag: 'askedWant',
            chat: [
              { text: 'anyone else having a “what am i even doing” moment or just me', tone: 'neutral' }
            ]
          },
          {
            id: 'night_sit', suit: 'heart',
            label: 'Sit with them till 3 AM',
            short: 'Sit with them till 3 AM',
            effects: { sl: -1, target: { who: 'friend', amount: 2 }, bonds: 3, trust: 1 },
            flag: 'satWithFriend',
            trustNote: '{team} sat with a friend till 3 AM',
            effectLabel: 'Stayed up with a friend',
            giftLabel: '{team} stayed with them',
            chat: [
              { text: '{team} and {friend} on the stairs at 3 am. good night guys', tone: 'warm' }
            ]
          },
          {
            id: 'night_slot', suit: 'club',
            publicLine: 'PlaceCom moved a Day Zero slot to {team}.',
            label: 'Their Day Zero slot is free. Email PlaceCom.',
            short: 'Take their free slot',
            effects: { sl: 3, target: { who: 'friend', amount: -2 }, bonds: -3, self: -1, trust: -2 },
            flag: 'tookSlot',
            trustNote: '{team} took a friend’s slot',
            effectLabel: 'Took the free slot',
            hitLabel: 'Lost a slot to {team}',
            chat: [
              { text: 'who took {friend}’s slot. WHO.', tone: 'hostile' }
            ]
          }
        ]
      }
    ],

    leave: {
      id: 'leave',
      label: 'Leave the process',
      visible: 'The board stops counting you',
      publicLine: '{team} has left the placement process.',
      effects: { self: 3 },
      flag: 'left',
      effectLabel: 'Left the process',
      chat: [
        { sender: 'PlaceCom Bot', text: '{team} has opted out of the placement process.', tone: 'system' },
        { text: 'wait. {team} just... left?', tone: 'neutral' }
      ]
    },

    drift: {
      id: 'drift',
      label: 'No decision',
      visible: '+1 shortlist',
      effects: { sl: 1 },
      effectLabel: 'Drifted through the week',
      chat: [
        { text: '{team} went quiet this week', tone: 'neutral' }
      ]
    },

    /* ------------------------------------------------------------------ Day 1 and Day 2 (after Day Zero)
       Placed teams pick from dayOptions.placed, teams still interviewing from dayOptions.unplaced.
       effects: help = +1 firm today, ctc = LPA on your best offer, odds = weight for today's offers,
       bonds, self, trust = hidden, as in the weeks. No leave option on these days. */
    days: [
      {
        id: 'day1',
        title: 'Day 1',
        clock: 'TUESDAY, 7:00 AM',
        hook: 'Half the corridor is in suits. The other half has offers.',
        setup: 'Day Zero is over. Some teams have offers and a free day. The rest are back in suits for the Day 1 firms. What the placed people do today decides how many firms turn up.',
        art: 'assets/art/day1.jpg'
      },
      {
        id: 'day2',
        title: 'Day 2',
        clock: 'WEDNESDAY, 7:00 AM',
        hook: 'The last day of the process. The corridor is half empty.',
        setup: 'Day 2. Most of the batch is placed. A few teams are still sitting, and today' + Q + 's firms are smaller. The placed people can still help, or go quiet.',
        art: 'assets/art/day2.jpg'
      }
    ],
    dayOptions: {
      placed: [
        {
          id: 'day_p_help', suit: 'heart',
            publicLine: '{team} opened N21 for free mocks. Anyone still sitting can walk in.',
          label: 'Run mocks for the people still sitting',
          short: 'Run mocks for the batch',
          visible: '+1 firm today for everyone still sitting',
          effects: { help: 1, trust: 2, bonds: 1 },
          flag: 'dayHelp',
          effectLabel: 'Ran mocks for the batch',
          trustNote: '{team} ran mocks for the people still sitting',
          chat: [
            { text: '{team} ran mocks in N21 all morning. for people who were their rivals last week', tone: 'warm' },
            { text: 'someone from {team} just walked me to my interview room. who does that', tone: 'warm' }
          ]
        },
        {
          id: 'day_p_bonus', suit: 'diamond',
          label: 'Negotiate your joining bonus',
          short: 'Negotiate the bonus',
          visible: '+3 LPA on your offer',
          effects: { ctc: 3 },
          effectLabel: 'Negotiated a joining bonus',
          chat: [
            { text: '{team} got 3 more lakh out of the offer. impressive and a bit scary', tone: 'neutral' }
          ]
        },
        {
          id: 'day_p_post', suit: 'club',
            publicLine: '{team} posted their offer letter. 300 likes in ten minutes.',
          label: 'Post the offer letter everywhere',
          short: 'Post the offer letter',
          visible: '+2 LPA, a rival firm sees it and calls',
          effects: { ctc: 2, trust: -1, bonds: -1, self: -1 },
          flag: 'dayPost',
          effectLabel: 'Posted the offer letter everywhere',
          trustNote: '{team} posted their offer while others were still sitting',
          chat: [
            { text: 'ok {team}, we get it. 14 stories in an hour', tone: 'hostile' },
            { text: 'people are in interview rooms right now and {team} is doing a photoshoot', tone: 'hostile' }
          ]
        },
        {
          id: 'day_p_lake', suit: 'spade',
          label: 'Switch off your phone. Walk to the lake.',
          short: 'Phone off, walk the lake',
          visible: 'Nothing on the board',
          effects: { self: 2 },
          flag: 'dayLake',
          effectLabel: 'Went to the lake',
          chat: [
            { text: '{team} is offline. someone saw them at the lake, just sitting', tone: 'neutral' }
          ]
        }
      ],
      unplaced: [
        {
          id: 'day_u_cram', suit: 'diamond',
          label: 'Cram every firm' + Q + 's brochure',
          short: 'Cram the brochures',
          visible: 'Better odds today',
          effects: { odds: 1.3, self: -1 },
          effectLabel: 'Crammed every brochure',
          chat: [
            { text: '{team} has read every brochure twice. their eyes are red', tone: 'neutral' }
          ]
        },
        {
          id: 'day_u_group', suit: 'heart',
          label: 'Prep together over Night Mess Maggi',
          short: 'Prep over Maggi',
          visible: 'Fair odds, and you go in together',
          effects: { odds: 1.0, bonds: 2, trust: 1 },
          effectLabel: 'Prepped together at the Night Mess',
          trustNote: '{team} prepped together at the Night Mess',
          chat: [
            { text: '{team} took over the Night Mess for prep. maggi count: 11', tone: 'warm' }
          ]
        },
        {
          id: 'day_u_word', suit: 'club',
          label: 'Get a senior to put in a word',
          short: 'Ask a senior for a word',
          visible: 'Best odds today',
          effects: { odds: 1.8, trust: -2, bonds: -1, self: -1 },
          flag: 'dayWord',
          effectLabel: 'Got a senior to put in a word',
          trustNote: 'Someone from {team} got a senior to put in a word',
          chat: [
            { text: 'heard someone from {team} got a senior to “put in a word”. hmm', tone: 'hostile' }
          ]
        },
        {
          id: 'day_u_skip', suit: 'spade',
          label: 'Sit today out and rethink',
          short: 'Sit today out',
          visible: 'No interviews today',
          effects: { odds: 0, self: 3 },
          flag: 'daySkip',
          effectLabel: 'Sat the day out',
          chat: [
            { text: '{team} skipped today. said they need to think. respect, honestly', tone: 'neutral' }
          ]
        }
      ]
    },
    dayDrift: {
      placed: { id: 'drift', label: 'No decision', visible: '', effects: {}, effectLabel: 'Slept through the day', chat: [] },
      unplaced: { id: 'drift', label: 'No decision', visible: '', effects: { odds: 0.8 }, effectLabel: 'Turned up without a plan', chat: [] }
    },

    /* ------------------------------------------------------------------ combos the class can trigger */
    combos: {
      grind: {
        title: 'Everyone grinds',
        text: 'Three teams did the same thing. It stopped standing out: +1 instead of +2.',
        chat: [{ text: 'literally everyone in the library has the same notes', tone: 'neutral' }]
      },
      meltdown: {
        title: 'Group chat meltdown',
        text: 'Two teams played dirty in the same week. The batch group is on fire.',
        trustNote: 'Group chat meltdown',
        chat: [
          { text: 'I AM LEAVING THIS GROUP', tone: 'hostile' },
          { sender: 'PlaceCom Bot', text: 'Reminder: please keep batch groups respectful.', tone: 'system' },
          { text: 'screenshotting everything from now on', tone: 'hostile' }
        ]
      },
      pact: {
        title: 'The Batch Pact',
        text: 'Every team chose to help someone. Everyone gets a shortlist.',
        effectLabel: 'The Batch Pact',
        trustNote: 'The Batch Pact',
        chat: [{ text: 'wait did every single team just help each other?? this batch man', tone: 'warm' }]
      },
      covered: {
        title: 'The batch covered',
        text: 'One team played dirty. Two teams were helping. The damage shrank.',
        chat: [{ text: 'we’ve got you, don’t worry about it', tone: 'warm' }]
      },
      shield: {
        title: 'Flagged in time',
        text: '{team}’s warning reached the batch first. The edited PDF did nothing.',
        chat: [{ sender: 'PlaceCom Bot', text: 'Unverified documents are not PlaceCom communication. Do not use them.', tone: 'system' }]
      }
    },

    /* ------------------------------------------------------------------ the batch group chat */
    chat: {
      senders: ['Meera', 'Rohan', 'Nikhil', 'Tanvi', 'Farhan', 'Zoya', 'Ira', 'Dev', 'Neel', 'Pooja', 'Karthik', 'Riya', 'Omkar', 'Sana', 'Yash'],
      ambient: {
        high: [
          { text: 'uploaded all my GD notes to the drive, take what you need', tone: 'warm' },
          { text: 'chai at the gate at 11, anyone?', tone: 'warm' },
          { text: 'whoever left a casebook in LR 3, it’s at the reception', tone: 'warm' },
          { text: 'all the best everyone. we’re getting through this together', tone: 'warm' },
          { text: 'free mock tonight, room 214, just come', tone: 'warm' },
          { text: 'found last year’s interview experiences doc, pinning it', tone: 'warm' }
        ],
        mid: [
          { text: 'when is slotting out', tone: 'neutral' },
          { text: 'can we please not spam this group', tone: 'neutral' },
          { text: 'is the mess open after 11', tone: 'neutral' },
          { text: 'pls don’t forward unverified stuff here', tone: 'neutral' },
          { text: 'anyone has a spare tie? asking for a friend (me)', tone: 'neutral' },
          { text: 'library is full again', tone: 'neutral' }
        ],
        low: [
          { text: 'muting this group till Day Zero', tone: 'hostile' },
          { text: 'don’t trust anything you read here', tone: 'hostile' },
          { text: 'admins can we make this group announcement-only', tone: 'hostile' },
          { text: 'some of you will be very successful and very alone', tone: 'hostile' },
          { text: 'screenshot everything. everything.', tone: 'hostile' },
          { text: 'heard a recruiter asked PlaceCom what is going on with our batch', tone: 'hostile' }
        ]
      },
      dayZero: {
        morning: [
          { text: '6 am. suits on. no sleep. let’s go', tone: 'neutral' },
          { text: 'all the best everyone. whatever happens today', tone: 'warm' }
        ],
        skipped: [
          { text: 'heard {n} firms pulled out last night. something about our batch', tone: 'hostile' }
        ],
        bonus: [
          { text: 'wait, {n} new firms just got added to the Day Zero list??', tone: 'warm' }
        ],
        winner: [
          { text: '{winner} cleaned up today. congrats i guess', tone: 'neutral' }
        ]
      },
      days: {
        morning: {
          day1: [
            { text: 'day 1. suits on one side of the corridor, track pants on the other', tone: 'neutral' },
            { text: 'if you' + Q + 're placed and free, N21 is open for mocks. just come', tone: 'warm' }
          ],
          day2: [
            { text: 'day 2. the corridor is very quiet', tone: 'neutral' },
            { text: 'whoever is still sitting today, we' + Q + 're outside with snacks', tone: 'warm' }
          ]
        },
        returned: [
          { text: 'wait, {firm} is back on the list today??', tone: 'warm' }
        ],
        placed: [
          { text: '{team} got through today. the whole corridor clapped', tone: 'warm' }
        ],
        none: [
          { text: 'nobody still sitting got through today. tomorrow then', tone: 'neutral' }
        ]
      }
    },

    /* reactions players send from the corridor; they pop over their character on the projector */
    emotes: [
      { id: 'wave', glyph: '👋', label: 'Wave' },
      { id: 'haha', glyph: '😂', label: 'Haha' },
      { id: 'yikes', glyph: '😬', label: 'Yikes' },
      { id: 'chai', glyph: '☕', label: 'Chai' }
    ],

    /* corridor talk: canned lines a player says to whoever stands closest on the map (Ishu's lines).
       Shown as a speech bubble on the projector and as a note on the other player's phone.
       Each line leans to a suit and feeds that player's trait mix at the flip. */
    talk: {
      cooldownMs: 4000,   // one line per phone every 4 s
      range: 160,         // map units (the map is 1000 x 1000); nobody this close = said to the corridor
      button: 'Bol',
      title: 'Say it to whoever is closest',
      heard: '{who} near you: \u201c{text}\u201d',
      who: 'Someone from {team}',
      toCorridor: 'Nobody close. You said it to the corridor.',
      sentTo: 'You said it to someone from {team}.',
      lines: [
        { id: 'cv_dikha', text: 'CV dikha na bhai', suit: 'spade' },
        { id: 'interview', text: 'Bhai, interview le le', suit: 'heart' },
        { id: 'dimaag', text: 'Dimaag ghoom raha hai', suit: 'heart' },
        { id: 'buddy_bad', text: 'Buddy call kharab gaya yaar', suit: 'heart' },
        { id: 'cv_ganda', text: 'CV ganda hai', suit: 'club' },
        { id: 'assessment', text: 'Assessment dilwa de yaar', suit: 'diamond' },
        { id: 'keyboard', text: 'Keyboard hai kya extra?', suit: 'spade' },
        { id: 'shortlist', text: 'Shortlist aayi kya?', suit: 'club' },
        { id: 'buddy_12', text: '12 baje buddy call hai', suit: 'diamond' },
        { id: 'points', text: 'Yaar, PlaceRep ne points approve nahi kiye', suit: 'diamond' },
        { id: 'lake', text: 'Lake pe chalein?', suit: 'spade' },
        { id: 'pakka', text: 'Tera toh pakka ho jayega', suit: 'club' }
      ]
    },

    /* whispers an Outsider team can drop into the batch chat, one per week */
    whispers: [
      { id: 'w1', text: 'The board isn’t the whole game.' },
      { id: 'w2', text: 'Read this chat more carefully.' },
      { id: 'w3', text: 'Help someone this week.' },
      { id: 'w4', text: 'Nobody is counting what you’re losing.' },
      { id: 'w5', text: 'You can leave too. It’s quieter out here.' }
    ],

    /* ------------------------------------------------------------------ Day Zero
       Best first. The first expectedSlots (10) are the normal Day Zero list, the rest come only as bonus firms.
       The leaked PDF in The Leak stays with a made-up firm (Halcyon Partners) on purpose. */
    firms: [
      'McKinsey & Company', 'BCG', 'Bain & Company', 'Kearney', 'Goldman Sachs', 'J.P. Morgan',
      'Accenture Strategy', 'Strategy&', 'Citi', 'EY-Parthenon',
      'Deloitte', 'KPMG', 'Oliver Wyman', 'Alvarez & Marsal'
    ],
    /* Day 1 and Day 2 take firms in this order, after any bonus firms that did not come on Day Zero */
    dayFirms: [
      'PwC', 'ZS Associates', 'American Express', 'Aditya Birla Group', 'Grant Thornton Bharat', 'Infosys Consulting',
      'Capgemini Invent', 'Protiviti', 'Aon', 'Mahindra Group', 'ITC', 'Tata Strategic'
    ],

    /* ------------------------------------------------------------------ the flip: ten years later */
    epilogue: {
      fullHouse: 'The rare one',
      // a team nobody joined, kept on screen only so there are two teams
      unplayed: { heading: 'An empty chair', line: 'Nobody sat in this chair. The board still gave it {sl} shortlists.' },
      headings: {
        top:  { high: 'Corner office, full table', mid: 'Everything went to plan', low: 'Everything on paper' },
        some: { high: 'The one everyone calls', mid: 'A good life, mostly', low: 'Fine, on paper' },
        none: { high: 'Lost the board, kept the people', mid: 'The long way round', low: 'The quiet years' }
      },
      career: {
        top: {
          diamond: ['{firm} took you at {ctc}. You made VP before most of the batch had paid off their loans.'],
          club:    ['{firm} took you at {ctc}. You became the youngest partner they ever made, and the most feared.'],
          heart:   ['{firm} took you at {ctc}, and over the years you pulled half your floor up with you.'],
          spade:   ['{firm} took you at {ctc}. You left after three years to build something they still don’t understand.']
        },
        some: {
          diamond: ['{firm} at {ctc}. Promoted on time, every time.'],
          club:    ['{firm} at {ctc}. You kept winning small fights and wondering why the big ones never came.'],
          heart:   ['{firm} at {ctc}. Not the dream firm. By year two you had stopped caring.'],
          spade:   ['{firm} at {ctc}. You switched industries twice and liked both.']
        },
        none: {
          diamond: ['No offer on Day Zero. You got one two weeks later and never told anyone how much it stung.'],
          club:    ['No offer on Day Zero. Recruiters had heard things about the batch, and some of them had heard your name.'],
          heart:   ['No offer on Day Zero. The people you had helped sent you three referrals by Friday.'],
          spade:   ['No offer on Day Zero. You went home for a month and came back with the idea you still work on.']
        }
      },
      bonds: {
        high: [
          'At the ten-year reunion at Joka, people queued to hug you before they found their own wingmates.',
          'Someone from the batch still calls you at 2 AM when things go wrong. You still pick up.'
        ],
        mid: [
          'You kept a handful of people from Joka. Enough for a wedding table, not a reunion.',
          'You still meet three people from the batch every December. The rest are birthday reminders.'
        ],
        low: [
          'At the ten-year reunion, people were polite. Nobody saved you a seat.',
          'The batch group is muted. You can’t remember when you did that.'
        ]
      },
      self: {
        high: [
          'You still know what you would do if nobody was keeping score.',
          'On Sundays you still do the thing you loved in Term 1, badly and happily.'
        ],
        mid: [
          'Some weekends you remember who you were in Term 1. Most weekends you’re busy.',
          'You have a side project. It has been “almost ready” for four years.'
        ],
        low: [
          'Your LinkedIn headline is longer than any conversation you have had with yourself this year.',
          'You haven’t done anything just for fun since Term 3. You would have to think about what fun was.'
        ]
      },
      flagPriority: [
        'doctoredLeak', 'tookSlot', 'fakeDeadline', 'freeRode', 'hoardedSlots', 'dayWord', 'dayPost', 'satWithFriend',
        'dayHelp', 'flaggedLeak', 'ranMocks', 'cvNeighbour', 'taughtGroup', 'ownStory', 'askedWant', 'askedWhy',
        'daySkip', 'cvLove', 'lakeWalk', 'dayLake', 'usedLeak', 'textedFriend'
      ],
      flags: {
        dayHelp:      'On Day 1 you ran mocks for people who were your rivals a week earlier. Two of them still call you on your birthday.',
        dayWord:      'A senior put in a word for you on Day 1. You have put in a word for nobody since.',
        dayPost:      'Your offer letter got 900 likes. Nobody remembers it. Two people remember who was still sitting when you posted it.',
        daySkip:      'You sat out a placement day to think. You took a job you found in March, and you still like it.',
        dayLake:      'You spent Day 1 at the lake with your phone off. You still do that once a year.',
        doctoredLeak: 'Nobody ever proved who edited the PDF. You still flinch when a forward says CONFIDENTIAL.',
        tookSlot:     '{friend} got placed two weeks later. You were at the same wedding in 2036 and sat at different tables.',
        fakeDeadline: 'Two people missed the CV freeze because of a message about 2 AM. One of them reports to you now.',
        freeRode:     'Your best framework came from someone else’s notes. You never told them.',
        hoardedSlots: 'The toughest senior remembered you. She also remembered that nobody else got a slot.',
        satWithFriend:'{friend} still calls you every year on the night before Day Zero. Neither of you remembers what you said on those stairs.',
        flaggedLeak:  'Your warning about the fake PDF is still pinned in the batch group.',
        ranMocks:     'Three people you ran mocks for sent you their offer letters before they told their parents.',
        cvNeighbour:  'Your neighbour from the corridor is godparent to your kid. It started with a CV at 1 AM.',
        taughtGroup:  'Half the batch learned profitability from your whiteboard. Some still draw your tree in client meetings.',
        ownStory:     'The senior who interviewed you hired you seven years later. She said she remembered the story.',
        askedWant:    'The night before Day Zero you asked yourself if you wanted any of it. You are still answering, and that is fine.',
        askedWhy:     'The question you asked at prep that night still comes up whenever the group meets.',
        cvLove:       'The thing you added to your CV at midnight became the thing you do on Sundays.',
        lakeWalk:     'You still walk around a lake when something big is about to happen.',
        usedLeak:     'The PDF turned out to be fake. Your answers matched it perfectly.',
        textedFriend: 'You texted “you’ve got this” and went back to your notes. You remember the text more than the interview.'
      },
      /* a team with a bad flag that ran mocks on Day 1 or Day 2 gets this line as well */
      redemption: 'You made it up to the batch on Day 1. Some people forgave you. One of them never found out.',
      placedLate: {
        day1: 'You were placed on Day 1. Ten years on, nobody asks which day.',
        day2: 'You were placed on Day 2, on the last afternoon. That firm still calls you its best hire that year.'
      },
      left: {
        heading: { early: 'Off the board', late: 'Walked out at the last door' },
        first: {
          early: ['You left the process in Week {week}. The board showed a glitch where your number should have been.'],
          late:  ['You left in Week {week}, close enough to see Day Zero. The board never worked out how to show that.']
        },
        self: {
          high: ['You spent Day Zero on a train home, and you don’t regret it.', 'You started something small in Kolkata. It is still small and it is still yours.'],
          mid:  ['Some years you wonder what Day Zero would have looked like. Most years you don’t.'],
          low:  ['You left, but the scoreboard followed you home for a while.']
        }
      }
    },

    /* ------------------------------------------------------------------ bottom ticker, picked by Batch Trust */
    ticker: {
      high: [
        'Batch drive now has 412 shared files',
        'Seniors offering free mocks all weekend',
        'Library second floor open till 3 AM',
        'Mess serving late-night Maggi this week',
        'PlaceCom: slotting list out on Friday',
        'Rumour: two new firms asking for Day Zero slots'
      ],
      mid: [
        'Rumour: average CTC 34 LPA, unverified',
        'PlaceCom: no extensions after the CV freeze',
        'Gate chai stall open till 2 AM',
        'Someone booked every room in the library',
        'Rumour: Day Zero list shorter than last year?',
        'Reminder: formals for all interview days'
      ],
      low: [
        'Rumour: two firms reconsidering campus',
        'PlaceCom warns against forwarding documents',
        'Batch group switched to admin-only messages',
        'Unverified PDF circulating, do not use',
        'Recruiters asking PlaceCom about the batch',
        'Rumour: one firm moved its slot to another campus'
      ]
    },

    /* ------------------------------------------------------------------ credits */
    credits: [
      { role: 'A game by', text: 'Group 7, Section B' },
      { role: 'Made by', text: 'Ishu Chaudhary and four group members' },
      { role: 'Rules', text: 'Gonzalo Frasca: manipulation, goal, grade and meta rules' },
      { role: 'Rhetoric', text: 'Ian Bogost, procedural rhetoric. Miguel Sicart, against procedurality' },
      { role: 'Players', text: 'Richard Bartle: hearts, clubs, diamonds, spades' },
      { role: 'Space and story', text: 'Henry Jenkins: evoked, embedded and emergent narrative' },
      { role: 'Play', text: 'Johan Huizinga, the magic circle. Roger Caillois, ludus and paidia' },
      { role: 'Inspired by', text: 'Brenda Romero, Train' },
      { role: 'Readings', text: 'Matthew Gallant, Intentionality & Improvisation (2018). Folding Ideas, Ludonarrative Dissonance. Edwin McRae, Procedural vs Emergent Narrative (Game Developer, 2019)' },
      { role: 'Illustrations', text: 'Generated with Google Gemini, art-directed by Group 7' },
      { role: 'Course', text: 'BC-222 Inside Storytelling, Prof Nandita Roy, IIM Calcutta' },
      { role: 'Played by', text: 'Section B, 22 November 2026' }
    ],

    /* ------------------------------------------------------------------ walkable scenes (walk.js)
       Each week is a side-view corridor. Options are places you walk into; clues are things
       you notice on the way (Jenkins: choices laid out as geography, clues as embedded story).
       layout runs left to right. spawn = index the player starts next to.
       caption may be a string or {high, mid, low} keyed by the hidden Batch Trust band.
       {friend} is filled with the friend team's name on phones. */
    walk: {
      mapRoam: 'Walk to a place, or tap a move.',
      leaveConfirm: 'Leave the process? If most of your team walks out, the board stops counting you.',
      lockedLine: 'Votes locked. Look at the big screen.',
      waitLine: 'Look around. The doors open when voting starts.',
      enterHint: 'Tap or press W to go in',
      scenes: {
        cv: {
          place: 'Hostel, second floor', time: 'night', spawn: 0,
          layout: [
            { option: 'cv_polish', kind: 'room', caption: 'Your room. The CV is open on the laptop. 47 edits so far.' },
            { clue: 'clock', kind: 'clock', caption: '11:48 PM. Twelve minutes to the freeze.' },
            { option: 'cv_love', kind: 'trunk', caption: 'Your old trunk from before the MBA: a guitar pick, a match ticket, a zine you made in college.' },
            { clue: 'cooler', kind: 'cooler', caption: {
              high: 'Someone left a flask of chai by the cooler with a note: for the 2 AM people.',
              mid: 'The water cooler hums. Two people argue about font sizes.',
              low: 'The water cooler is empty. Nobody has bothered to report it.' } },
            { option: 'cv_neighbour', kind: 'door', lit: true, caption: 'Your neighbour’s light is on. They haven’t slept since Sunday.' },
            { clue: 'board', kind: 'board', caption: {
              high: 'A CV checklist with tear-off slips. Most of the slips are gone.',
              mid: 'PlaceCom notice: the CV portal locks at 12:00 AM. No extensions.',
              low: 'Three different deadlines are pinned up here. One is crossed out in red.' } },
            { option: 'cv_deadline', kind: 'common', caption: 'The common room. Everyone is refreshing the batch group.' },
            { exit: true, kind: 'stairs', caption: 'The stairs down. The gate stays open all night.' }
          ]
        },
        prep: {
          place: 'Academic block, third floor', time: 'night', spawn: 2,
          layout: [
            { clue: 'vending', kind: 'vending', caption: {
              high: 'A sticker on the vending machine: free coffee after 11, from the seniors.',
              mid: 'The vending machine eats your coin. Classic.',
              low: 'Someone has taped OUT OF ORDER on the vending machine, and then LIKE THIS BATCH.' } },
            { option: 'prep_teach', kind: 'whiteboard', caption: 'The whiteboard. Your profitability tree is still on it.' },
            { option: 'prep_why', kind: 'table', caption: 'Six people round one table, on their fourth case of the night. Someone yawns.' },
            { option: 'prep_freeride', kind: 'pile', caption: 'Everyone’s notes, in a pile by the door.' },
            { clue: 'window', kind: 'window', caption: 'The corridor window. The lake is black and very still.' },
            { option: 'prep_alone', kind: 'door', sign: 'LIBRARY', caption: 'The library. Quiet, fast, alone.' },
            { exit: true, kind: 'stairs', caption: 'The stairs down to the main gate.' }
          ]
        },
        leak: {
          place: 'Hostel, ground floor', time: 'night', spawn: 0,
          layout: [
            { option: 'leak_use', kind: 'room', caption: 'Your room. The PDF is open next to your answers.' },
            { clue: 'whisper', kind: 'door', glow: true, caption: 'Two voices behind a door. “Is it real?” “Does it matter?”' },
            { option: 'leak_flag', kind: 'common', caption: 'The common room TV is on the batch group. Nobody has said anything about the PDF yet.' },
            { clue: 'board', kind: 'board', caption: {
              high: 'Pinned by someone: if it looks leaked, it is probably fake. Ask PlaceCom.',
              mid: 'A PlaceCom notice about “unverified documents”. Nobody reads notices.',
              low: 'Someone pinned a printout of the PDF. Someone else wrote FAKE?? across it.' } },
            { option: 'leak_doctor', kind: 'lab', caption: 'The computer lab. A PDF editor is open on one of the screens.' },
            { option: 'leak_lake', kind: 'backdoor', caption: 'The back door. Past it, the lake and the frogs.' },
            { exit: true, kind: 'stairs', caption: 'The stairs down. The gate is open.' }
          ]
        },
        mock: {
          place: 'Academic block, ground floor', time: 'day', spawn: 0,
          layout: [
            { option: 'mock_story', kind: 'window', caption: 'A window over the banyan tree. You remember why you came here.' },
            { option: 'mock_script', kind: 'chairs', caption: 'The queue. Everyone is mouthing the same 90 seconds.' },
            { clue: 'glass', kind: 'glassdoor', caption: 'Through the glass: a senior, a coffee, a stack of CVs. She looks bored.' },
            { option: 'mock_hoard', kind: 'sheet', caption: 'The sign-up sheet for the toughest senior. Eleven slots left.' },
            { clue: 'cooler', kind: 'cooler', caption: {
              high: 'A note on the cooler: free mocks tonight, room 214, just come.',
              mid: 'Two people at the cooler compare their “tell me about yourself”. Same answer.',
              low: 'At the cooler, quietly: “don’t tell anyone the questions she asks.”' } },
            { option: 'mock_run', kind: 'door', sign: 'LR 4', caption: 'An empty classroom. You could run mocks in here all day.' },
            { exit: true, kind: 'stairs', caption: 'The way out. The gate, the road, the city.' }
          ]
        },
        night: {
          place: 'Hostel, second floor', time: 'night', spawn: 0,
          layout: [
            { option: 'night_text', kind: 'room', caption: 'Your room. Tomorrow’s notes, and your phone.' },
            { option: 'night_sit', kind: 'person', caption: 'Your friend from {friend} is sitting against the wall, phone face down.' },
            { clue: 'board', kind: 'board', caption: {
              high: 'The Day Zero schedule. Someone has drawn a small heart next to every name.',
              mid: 'The Day Zero schedule: report at 6:00 AM, formals.',
              low: 'The Day Zero schedule was torn down and pinned back up.' } },
            { option: 'night_want', kind: 'terrace', caption: 'The terrace stairs. Up there the whole campus is asleep.' },
            { clue: 'music', kind: 'door', glow: true, caption: {
              high: 'Behind this door someone is playing an old song and three people are singing it badly.',
              mid: 'Light under the door. Someone is practising answers out loud.',
              low: 'Light under the door. Someone inside is crying, very quietly.' } },
            { option: 'night_slot', kind: 'lab', caption: 'The computer lab. The slot-swap form is one click away.' },
            { exit: true, kind: 'stairs', caption: 'The stairs down. A train home leaves at 5:10 AM.' }
          ]
        }
      }
    },

    /* ------------------------------------------------------------------ illustrations (Gemini). Every screen must
       still work if a file is missing: hide the img on error. */
    art: {
      title: 'assets/art/title.jpg',
      dayzero: 'assets/art/dayzero.jpg',
      rounds: {
        cv: 'assets/art/week-cv.jpg',
        prep: 'assets/art/week-prep.jpg',
        leak: 'assets/art/week-leak.jpg',
        mock: 'assets/art/week-mock.jpg',
        night: 'assets/art/week-night.jpg'
      },
      life: {
        high: 'assets/art/life-bonds-high.jpg',
        mid: 'assets/art/life-bonds-mid.jpg',
        low: 'assets/art/life-bonds-low.jpg',
        left: 'assets/art/life-left.jpg'
      },
      birds: {
        kingfisher: 'assets/art/bird-kingfisher.png',
        myna: 'assets/art/bird-myna.png',
        parakeet: 'assets/art/bird-parakeet.png',
        bulbul: 'assets/art/bird-bulbul.png'
      },
      /* full-body characters (512 px tall, facing right) and 256 px face crops */
      teams: {
        kingfisher: 'assets/art/team-kingfisher.png',
        myna: 'assets/art/team-myna.png',
        parakeet: 'assets/art/team-parakeet.png',
        bulbul: 'assets/art/team-bulbul.png'
      },
      faces: {
        kingfisher: 'assets/art/team-kingfisher-face.png',
        myna: 'assets/art/team-myna-face.png',
        parakeet: 'assets/art/team-parakeet-face.png',
        bulbul: 'assets/art/team-bulbul-face.png'
      },
      days: {
        day1: 'assets/art/day1.jpg',
        day2: 'assets/art/day2.jpg'
      },
      /* one square picture per option, opt-<optionId>.jpg; filled in below */
      options: {}
    },

    /* ------------------------------------------------------------------ filter for student sentences */
    blocklist: [
      'fuck', 'fucking', 'shit', 'bitch', 'bastard', 'asshole', 'dick', 'cunt', 'slut', 'whore', 'porn',
      'chutiya', 'chutiye', 'madarchod', 'bhenchod', 'behenchod', 'bhosdi', 'bhosdike', 'bsdk', 'gandu',
      'randi', 'lund', 'lauda', 'loda', 'harami', 'kamina', 'mc', 'bc', 'mf'
    ]
  };

  /* option pictures: one file per option id */
  content.rounds.forEach(function (r) {
    r.options.forEach(function (o) { content.art.options[o.id] = 'assets/art/opt-' + o.id + '.jpg'; });
  });
  ['placed', 'unplaced'].forEach(function (k) {
    content.dayOptions[k].forEach(function (o) { content.art.options[o.id] = 'assets/art/opt-' + o.id + '.jpg'; });
  });

  /* ------------------------------------------------------------------ campus maps for map.js
     Each scene starts at the hub. Paths branch out to places on the Joka campus; every option is a place.
     Clues sit along the paths and reuse the corridor captions (caption may be { high, mid, low }). */
  function clueCaption(scene, id) {
    var l = content.walk.scenes[scene].layout;
    for (var i = 0; i < l.length; i++) if (l[i].clue === id) return l[i].caption;
    return '';
  }
  function dayMap(label, hubCaption, board) {
    return {
      place: 'Campus, ' + label, time: 'day',
      hub: { label: 'Hostel gate', caption: hubCaption },
      branches: [
        { label: 'NAB', items: [
          { option: 'day_p_help', who: 'placed', place: 'NAB N21', activity: 'mock_board', caption: 'An empty classroom and a timer. The people still sitting could use a mock.' },
          { option: 'day_u_cram', who: 'unplaced', place: 'Library', activity: 'books', caption: 'Every firm' + Q + 's brochure, a highlighter and a cold coffee.' }
        ] },
        { label: 'CDPO', items: [
          { option: 'day_p_bonus', who: 'placed', place: 'CDPO', activity: 'handshake', caption: 'Your offer letter needs a signature. There is a line about the joining bonus.' },
          { clue: 'board', kind: 'board', place: 'Notice board', caption: board },
          { option: 'day_u_word', who: 'unplaced', place: 'CDPO corridor', activity: 'phone_call', caption: 'A senior who works at one of today' + Q + 's firms is in the corridor.' }
        ] },
        { label: 'Auditorium', items: [
          { option: 'day_p_post', who: 'placed', place: 'Auditorium steps', activity: 'phone_post', caption: 'Good light, a crowd, and your offer letter.' },
          { option: 'day_u_group', who: 'unplaced', place: 'Night Mess', activity: 'maggi', caption: 'Maggi, chai, and three others who are also still sitting.' }
        ] },
        { label: 'Hostels and lake', items: [
          { option: 'day_u_skip', who: 'unplaced', place: 'Your room', activity: 'bed_sleep', caption: 'Your bed. You could skip today and think about what you actually want.' },
          { option: 'day_p_lake', who: 'placed', place: 'The lake', activity: 'lake_walk', caption: 'Phone off. Nobody will call.' }
        ] }
      ],
      exit: null
    };
  }
  content.maps = {
    cv: {
      place: 'Hostel, second floor', time: 'night',
      hub: { label: 'Hostel corridor', caption: 'Wing B, 11:48 PM. A light under every door.' },
      branches: [
        { label: 'Your wing', items: [
          { option: 'cv_polish', place: 'Your desk', activity: 'desk_cv', caption: 'Your desk. The CV is open on the laptop. 47 edits so far.' },
          { clue: 'clock', kind: 'clock', place: 'Corridor clock', caption: clueCaption('cv', 'clock') },
          { option: 'cv_neighbour', place: 'Neighbour' + Q + 's room', activity: 'two_desk', caption: 'Your neighbour' + Q + 's light is on. They haven' + Q + 't slept since Sunday.' }
        ] },
        { label: 'Common room', items: [
          { clue: 'cooler', kind: 'cooler', place: 'Water cooler', caption: clueCaption('cv', 'cooler') },
          { option: 'cv_deadline', place: 'Common room', activity: 'phone_type', caption: 'The common room. Everyone is refreshing the batch group.' },
          { clue: 'board', kind: 'board', place: 'Notice board', caption: clueCaption('cv', 'board') }
        ] },
        { label: 'Stairs up', items: [
          { option: 'cv_love', place: 'Terrace', activity: 'hobby', caption: 'The terrace. Your guitar has been up here since July, with the zine you made in college.' }
        ] }
      ],
      exit: { place: 'Main gate', caption: 'The stairs down. The gate stays open all night.' }
    },
    prep: {
      place: 'NAB, third floor', time: 'night',
      hub: { label: 'NAB corridor', caption: 'Saturday, 9:30 PM. The casebook is due tonight.' },
      branches: [
        { label: 'Classrooms', items: [
          { option: 'prep_teach', place: 'NAB N21', activity: 'whiteboard', caption: 'N21. Your profitability tree is still on the whiteboard.' },
          { option: 'prep_freeride', place: 'Xerox room', activity: 'xerox', caption: 'Everyone' + Q + 's notes, in a pile by the photocopier.' }
        ] },
        { label: 'Night Mess', items: [
          { clue: 'vending', kind: 'vending', place: 'Vending machine', caption: clueCaption('prep', 'vending') },
          { option: 'prep_why', place: 'Night Mess', activity: 'maggi', caption: 'Six people round one table over Maggi, on their fourth case of the night. Someone yawns.' }
        ] },
        { label: 'Library', items: [
          { clue: 'window', kind: 'window', place: 'Corridor window', caption: clueCaption('prep', 'window') },
          { option: 'prep_alone', place: 'Library', activity: 'desk_laptop', caption: 'The library. Quiet, fast, alone.' }
        ] }
      ],
      exit: { place: 'Main gate', caption: 'The stairs down to the main gate.' }
    },
    leak: {
      place: 'Hostel, ground floor', time: 'night',
      hub: { label: 'Hostel lobby', caption: '1:12 AM. Every phone in the building just buzzed.' },
      branches: [
        { label: 'Rooms', items: [
          { option: 'leak_use', place: 'Your desk', activity: 'desk_notes', caption: 'Your desk. The PDF is open next to your answers.' },
          { clue: 'whisper', kind: 'door', place: 'A closed door', caption: clueCaption('leak', 'whisper') }
        ] },
        { label: 'Common room', items: [
          { clue: 'board', kind: 'board', place: 'Notice board', caption: clueCaption('leak', 'board') },
          { option: 'leak_flag', place: 'Common room', activity: 'tell_batch', caption: 'The TV is on the batch group. Nobody has said anything about the PDF yet.' },
          { option: 'leak_doctor', place: 'Computer centre', activity: 'laptop_edit', caption: 'The computer centre. A PDF editor is open on one of the screens.' }
        ] },
        { label: 'Back door', items: [
          { option: 'leak_lake', place: 'The lake', activity: 'lake_walk', caption: 'Past the back door, the lake and the frogs.' }
        ] }
      ],
      exit: { place: 'Main gate', caption: 'The gate is open.' }
    },
    mock: {
      place: 'NAB, ground floor', time: 'day',
      hub: { label: 'NAB lobby', caption: 'Saturday, 10 AM. Seniors are running mocks.' },
      branches: [
        { label: 'Interview rooms', items: [
          { option: 'mock_script', place: 'NAB N21', activity: 'mic_talk', caption: 'The queue outside N21. Everyone is mouthing the same 90 seconds.' },
          { clue: 'glass', kind: 'glassdoor', place: 'N21 glass door', caption: clueCaption('mock', 'glass') },
          { option: 'mock_run', place: 'NAB N24', activity: 'mock_board', caption: 'An empty classroom. You could run mocks in here all day.' }
        ] },
        { label: 'CDPO', items: [
          { clue: 'cooler', kind: 'cooler', place: 'Water cooler', caption: clueCaption('mock', 'cooler') },
          { option: 'mock_hoard', place: 'CDPO', activity: 'signup', caption: 'The CDPO sign-up sheet for the toughest senior. Eleven slots left.' }
        ] },
        { label: 'Auditorium', items: [
          { option: 'mock_story', place: 'Auditorium steps', activity: 'steps_sit', caption: 'The auditorium steps, empty this morning. You remember why you came here.' }
        ] }
      ],
      exit: { place: 'Main gate', caption: 'The way out. The gate, the road, the city.' }
    },
    night: {
      place: 'Hostel, second floor', time: 'night',
      hub: { label: 'Hostel corridor', caption: 'Sunday, 11:40 PM. Day Zero starts at 6.' },
      branches: [
        { label: 'Your wing', items: [
          { option: 'night_text', place: 'Your desk', activity: 'desk_notes', caption: 'Your desk. Tomorrow' + Q + 's notes, and your phone.' },
          { option: 'night_sit', place: 'Corridor floor', activity: 'two_sit', caption: 'Your friend from {friend} is sitting against the wall, phone face down.' },
          { clue: 'music', kind: 'door', place: 'A closed door', caption: clueCaption('night', 'music') }
        ] },
        { label: 'Stairs up', items: [
          { clue: 'board', kind: 'board', place: 'Notice board', caption: clueCaption('night', 'board') },
          { option: 'night_want', place: 'Terrace', activity: 'stars', caption: 'The terrace. Up here the whole campus is asleep.' }
        ] },
        { label: 'Computer centre', items: [
          { option: 'night_slot', place: 'Computer centre', activity: 'email', caption: 'The CDPO portal. The slot-swap form is one click away.' }
        ] }
      ],
      exit: { place: 'Main gate', caption: 'The stairs down. A train home leaves at 5:10 AM.' }
    },
    day1: dayMap('Day 1', 'Day 1, 7 AM. Suits on one side of the road, track pants on the other.', {
      high: 'Day 1 schedule. Someone has added: placed people, N21 is open for mocks.',
      mid: 'Day 1 schedule: interviews from 8 AM, formals.',
      low: 'Day 1 schedule. Someone has circled the firms that never came.' }),
    day2: dayMap('Day 2', 'Day 2, 7 AM. The corridor is half empty.', {
      high: 'Day 2 schedule. A note: whoever is left, we are coming with snacks.',
      mid: 'Day 2 schedule: the last interviews of the process.',
      low: 'Day 2 schedule. Half the names are crossed out.' })
  };

  /* what a player is seen doing once they walk into a place: sprites.js draws the vignette, map.js shows the line */
  content.activities = {
    desk_cv:     { doing: 'Editing the CV at the desk' },
    hobby:       { doing: 'Playing the old guitar' },
    two_desk:    { doing: 'Fixing a CV with the neighbour' },
    phone_type:  { doing: 'Typing in the batch group' },
    desk_laptop: { doing: 'Working alone in the library' },
    lake_walk:   { doing: 'Walking round the lake' },
    tell_batch:  { doing: 'Warning the batch' },
    laptop_edit: { doing: 'Editing a PDF' },
    desk_notes:  { doing: 'Notes open, phone face down' },
    stars:       { doing: 'Looking at the sky' },
    two_sit:     { doing: 'Sitting with a friend' },
    email:       { doing: 'Writing to PlaceCom' },
    mock_board:  { doing: 'Running mocks' },
    handshake:   { doing: 'Signing the offer' },
    phone_post:  { doing: 'Posting the offer letter' },
    books:       { doing: 'Cramming brochures' },
    maggi:       { doing: 'Prepping over Maggi' },
    phone_call:  { doing: 'Calling a senior' },
    bed_sleep:   { doing: 'Asleep' },
    mic_talk:    { doing: 'Practising the 90 seconds' },
    notes_share: { doing: 'Sharing notes' },
    whiteboard:  { doing: 'Teaching at the whiteboard' },
    xerox:       { doing: 'Copying other people' + Q + 's notes' },
    signup:      { doing: 'Booking every slot' },
    steps_sit:   { doing: 'Sitting on the steps' }
  };
  /* small things a player can wear, so two players in one team look different */
  content.accessories = [
    { id: 'none', label: 'Nothing' }, { id: 'cap', label: 'Cap' }, { id: 'shades', label: 'Shades' },
    { id: 'specs', label: 'Specs' }, { id: 'beanie', label: 'Beanie' }, { id: 'headphones', label: 'Headphones' },
    { id: 'bow', label: 'Bow' }, { id: 'crown', label: 'Crown' }, { id: 'flower', label: 'Flower' }
  ];
  /* labels for the endings tree after the cards */
  content.endingsTree = {
    title: 'Every way this could have ended',
    root: 'Day Zero',
    stayed: 'Stayed in the process',
    left: 'Left the process',
    offers: { top: 'The top offers', some: 'An offer', none: 'No offer' },
    bonds: { high: 'Kept their people', mid: 'Kept some', low: 'Lost their people' },
    fullHouse: 'People and self',
    leftWhen: { early: 'Left early', late: 'Left in the last week' },
    unplayed: 'Nobody played'
  };

  root.DZContent = content;
})(typeof window !== 'undefined' ? window : globalThis);
