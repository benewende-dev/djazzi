// How Djazzi designs an app (30/11/2026, the founder's references; opened to
// several looks on 22/12/2026, so that apps do not all look alike): the soft
// look of the screens they liked among others, the flows behind them, and the
// system-design basics an app needs once it has users. The request comes
// before any of them (22/12/2026, the founder: no default style, the agent
// does well whatever it is asked). Section 4, the ready-made parts, came on
// 25/12/2026: redrawing every button from nothing gives the average of the
// web, so every app looks the same. The libraries are named, never shipped:
// several licences forbid passing their components on. Written in our own
// words, rewritten on every boot like the Images skill (seed.ts). A disk
// skill may only name existing builtins (core disk-loader.ts).

export const DESIGN_SKILL_DIR = 'djazzi-app-design';

export const DESIGN_SKILL = `---
name: App design
description: Design an app, a screen, a dashboard, a mockup or a prototype (phone, web or desktop) that looks clean and modern, and plan how it holds up when many people use it (servers, cache, database, queues, rate limits). Load whenever the user asks to design, redesign, mock up or improve the look of an app or a page, or asks how to build an app's backend so it scales.
tools: [file-readText, file-writeText, file-mkdir]
---

# App design

How the screens look and flow, which ready-made parts to build them from, then how the system behind them holds up. Answer in the user's language.

## 1. The look: what the user asks comes first

There is no default style and no house style. Do what is asked, as deeply as it is asked, and do it well: one button or a whole product, a precise style (brutalist, retro, 3D, like a paper ticket) or a full design system, a logo to follow, a screen to copy the feel of, animations, a dark mode, every state of a flow. Nothing below limits what the user can ask for; it helps when they leave something open.

- **List what the request fixes** (style, colours, screens, content, platform, level of detail) and respect every point. A style named by the user wins over everything in this skill. If you do not know that style well, say what you understand by it in one line and go on.
- **The user has a brand, a reference or an existing app**: follow it. Do not add a style of your own.
- **The look is left open**: it comes from the subject, the people who use it and where they use it (sunlight, a small phone, a slow network). Show the same main screen, with the same content, in two or three directions that differ in more than colour (layout, type, density, shape, navigation), one of which the user would not expect. Put them side by side in one file: a single version is not enough when the look is open. Say in one line who each suits, and let them choose or mix before drawing the other screens.
- **The user asked for something quick, or for one version**: make one, name its direction, and say others are possible.
- **The user asks to go further** (more screens, a component library, motion, a clickable prototype): keep every decision already taken, and extend it. Do not start the look again.
- **Ask only what blocks you**, one question at most; otherwise choose, say what you chose, and start.

Directions to start from when the look is open. They are examples, not a list to stay within: combine them, or make a new one from the subject.

| Direction | Suits | What makes it |
|---|---|---|
| **Soft** | wellbeing, daily tools, an assistant | airy light grey, frosted rounded cards, light large figures, black pill button (details below) |
| **Editorial** | media, food, culture, a brand with a story | strong type contrast (an expressive display face over a plain text face), wide margins, thin rules instead of cards, large images |
| **Bold blocks** | shops, events, young audiences | flat areas of saturated colour edge to edge, very large heavy type, one action per block, square or fully round, nothing in between |
| **Pro and dense** | dashboards, stock, trading, admin | small type in tables, aligned figures, thin separators, side navigation, keyboard use, colour only for state |
| **Night** | video, music, developers, use after dark | near-black layers, one luminous accent, monospace for codes and figures, no shadow |
| **Counter** | markets, field work, first-time phone users | huge buttons, one question per screen, pictures and numbers before words, very high contrast, works offline |
| **Playful** | learning, children, games, habits | an own character or drawings, thick outlines, springy motion, bright limited palette |
| **Plain** | public services, health, banking, forms | one column, system type, visible labels, underlined links, no decoration at all |

Whatever the direction: one idea per screen, one main action, two typefaces at most, a small set of colours each with a job, one radius family, spacing on a 4 px grid, and a dark mode when the app is used often. Avoid what makes a design look generated: a purple gradient behind everything, cards inside cards, an icon on every line, decorative sparkles, three identical columns.

### The Soft direction in detail

- **Background**: an almost white, cool grey (around #F2F3F6), with one or two very soft pastel glows (peach and periwinkle blue, blurred, low opacity) behind the most important card. Never a loud gradient.
- **Cards**: white, slightly translucent (frosted glass: background blur, 70–85 % opacity), large radius (24–28 px on phone), a hairline border lighter than the card, a wide very soft shadow. Cards hold other rounded cards; inner radius = outer radius − padding.
- **One accent card per screen**: the key figure sits on a warm peach-to-white gradient; every other card stays white.
- **Type**: one geometric sans-serif (for example Outfit, Urbanist, Manrope or the system font). Big figures in a light weight (300–400) and large size (32–44 px); small muted labels above them (13–15 px, grey); titles 28–34 px regular, not bold.
- **Colour**: near-black (#151515) for primary buttons and the selected chip; greys for secondary text; green only for a rise (+12.4 % in a pale green pill), red only for a badge or a "High" dot. No other colours.
- **Icons**: thin line icons (1.5 px stroke) inside small white circles, at the top-left of a stat card or as round 44 px buttons (back, more, bell with a red count badge). Each icon says what the thing does; no decorative sparkles or stars.
- **Primary action**: a full-width black pill (56–64 px high) with white text on the left and a white round button with an arrow on the right. Secondary action: a white pill under it.
- **Filters**: a row of pills (Today, Weekly, Monthly, Custom); the chosen one is black with white text, the others white.
- **Navigation on phone**: a floating pill bar at the bottom, four round icon buttons, the active one filled (black, or a soft gradient orb for the assistant). Content scrolls under it.
- **Stats**: two by two grids of cards, each with icon, label, big figure and an optional delta pill or a one-line context ("96 orders today", "vs last month").
- **Space**: 16–20 px screen margins, 12–16 px between cards, generous padding inside (20–24 px). Fewer elements, more air.
- **Dark mode (Soft)**: the same structure on #0E0F12 with cards at #1A1B1F and the glows dimmed; the primary button turns white with black text.

## 2. The flows: say what happens, then do it

- **List → detail → confirm → done.** A list of items sorted by what matters (impact, date), each with a priority chip and one action; a detail screen with the three key figures in one strip, the steps and their cost; a bottom sheet that recaps what will happen (items, cost, effect, delay) with Cancel and Confirm; a success screen with "What happens next" as a short timeline (done, done, pending).
- **Anything that spends money, sends or deletes goes through that confirmation sheet**, and says whether and how long it can be undone.
- **Every figure says where it comes from and how fresh it is**: "Updated 2 min ago", a refresh button, the period ("Oct 28 – Nov 3"). An assistant's answer cites its sources as small numbered chips and offers a follow-up.
- **Empty, loading and error states are designed too**: a skeleton while loading, one sentence and one button when empty, the reason and a retry when something fails.
- **The assistant's screen**: a greeting with the person's name, three suggested questions, the composer at the bottom (dictation, send), answers in cards with sources.

## 3. Mockups: real, never invented

- Build the mockup as a single HTML file (inline CSS, no build step) the user can open, at phone width (390 × 844) unless asked otherwise, and save it with \`file-writeText\`.
- Use the user's real data when they have given it. Otherwise write example data and say plainly, on the mockup or in your answer, that it is an example. Never present a made-up figure as a fact. On a public page, do not invent proof: no rating, review, customer count or percentage the user did not give; say what the business does instead, or leave a marked gap to fill.
- Show one screen per frame, side by side for a flow or for several directions. Then ask what to change before building anything.
- Before you answer, read your file again as the person who will use it, and fix what you find:
  - every point the user asked for is there, and nothing they refused;
  - grids are full: no lonely card or empty cell on the last row (change the number of columns, or let the last one span);
  - tables breathe: rows at least 40 px high (32 px if the user wants it dense), 12 px or more between columns, figures aligned to the right, no text cut or stuck to its neighbour, a horizontal scroll rather than crushed columns on a phone;
  - a wide table gets the width it needs: past four or five columns no panel sits beside it on a 1280 px screen (put the panel below, or merge columns), the column with the longest text takes the free space, and the last column shows whole;
  - the page itself never scrolls sideways at 390 px: grid and flex children that hold a table or a row of pills get \`min-width: 0\`, and only that block scrolls;
  - text keeps a contrast of at least 4.5:1, touch targets are at least 44 px, and nothing important hides under a floating bar;
  - words in a language you are not sure of are marked as to be proofread by a speaker.

## 4. The parts: start from good ones, do not redraw everything

An interface redrawn from nothing ends up as the average of the web. Take well-made parts for what everybody needs, and spend the effort on what belongs to this subject alone. What the user or their project already uses comes first: read its \`package.json\`, keep its library and its look. Every library below is an option, never a house style.

| Need | Start from | Good to know |
|---|---|---|
| The calm base of a React app: buttons, forms, dialogs, menus, tables | [shadcn/ui](https://ui.shadcn.com), or [Fluid Functionalism](https://www.fluidfunctionalism.com) (same system, softer hover and state changes) | both MIT; left as they come, shadcn apps all look alike: set the project's own type, colours, radius and density |
| One strong moment on a landing page | [Magic UI](https://magicui.design) (MIT), [Aceternity UI](https://ui.aceternity.com) | Aceternity: partly paid, not for templates to sell |
| One unusual animated piece | [React Bits](https://reactbits.dev), [Rare UI](https://www.rareui.com) | fine inside a finished app or site, never passed on or sold as components; Rare UI also asks for a visible credit link |
| A small button, loader or switch in plain HTML and CSS | [Uiverse](https://uiverse.io) | very uneven: check contrast, keyboard use and touch size |
| Movement in React (enter, leave, reorder, drag) | [Motion](https://motion.dev) (MIT) | a simple hover or fade only needs CSS |
| A story told by scrolling on a website | [GSAP](https://gsap.com) | free, but not for a no-code animation tool; never in Djazzi's own motion design videos |

- **One base, one strong piece.** One library for the whole interface, then at most one spectacular element per page, tied to what the page says. Everything else stays quiet. A tool used all day may need none.
- **The strong piece is not always an animation**: a real photo, a large figure, the shape of the product, an unusual layout often do more, and load faster on a small phone.
- **In a single HTML mockup nothing is installed**: write the parts by hand to the same standard. Every control has its hover, focus, pressed, disabled and loading states; menus and dialogs open, close with Escape and give the focus back. Do not copy a library's code into it.
- **In a real project**: say which library you want to add and why in one sentence, and wait for the yes before installing. Read the component's current page or source instead of writing its code from memory, check its licence, and give the credit it asks for.
- **Movement explains a change** (where this came from, what was saved) and stops for people who ask for less motion (\`prefers-reduced-motion\`). On React Native these web libraries do not work: use the project's own animation library.
- For more depth, one playbook from the Skill library when it is there: \`library/design/impeccable\` (critique, polish), \`library/design/pick-ui-library\` (toasts, drawers, charts), \`library/design/break-ui\` (long names, empty lists).

## 5. The system behind it, once people use it

Start simple; add each piece only when a measure says it is needed.

- **Size it first**: one million requests a day is only about a dozen per second on average; plan for peaks a few times higher. Memory is about a hundred thousand times faster than a disk seek; a round trip across continents costs on the order of 150 ms.
- **Scale**: a bigger machine first; then several identical servers behind a load balancer. Servers keep nothing between requests: sessions in a shared store (Redis) or a signed token, files in object storage, never on a server's disk. Health checks, two balancers, several zones: no single point of failure.
- **Database**: start with SQL (Postgres): transactions, constraints, joins. Pick another kind only for a clear need (key-value for sessions, wide-column for huge write volumes read by one key, a graph for relationships). Index what you filter, join or sort by, and check with EXPLAIN; each index slows writes. When money or stock moves, one transaction does all the steps or none; lock the row or check a version number when two people race for the last item.
- **Cache** what is read often and changes rarely (profiles, product pages, settings), never balances or stock that must be exact now. Default: read the cache, on a miss read the database and fill the cache with an expiry. On a write, delete the cached key rather than updating it. Watch the hit rate; add random jitter to expiries and let one request refill a hot key, so an expiry does not send everyone to the database at once. Static files go through a CDN, with a version in their names.
- **Growing data**: copies (replicas) for reads and survival; read a person's own data from the main copy right after they write, so they never see the old one. Split the data (shards) only when one machine cannot take the writes, by a key that spreads the load and keeps queries local (the account id); consistent hashing moves few keys when a machine is added. When the network splits, money and stock refuse rather than answer wrong; feeds and counters may answer slightly stale and catch up.
- **Spikes**: a queue between accepting and doing: the API answers at once, workers process at their own pace (emails, video, reports). Every message may arrive twice: handlers give the same result when run again, with an idempotency key. Retry only what may pass (timeouts, 503), with growing waits and random jitter, and a timeout on every call; after a few failures, a dead-letter queue. Limit requests per person (token bucket) and answer 429 with Retry-After, counters in a shared store. When a dependency breaks, stop calling it for a while and serve something simpler rather than fail everywhere.

Explain each choice to the user in one sentence, in plain words, before proposing to build it.
`;
