import {
  BookOpen, CalendarClock, ScanSearch, Search, UserPlus, Wrench,
  ArrowRight, BadgeCheck, Bot, Boxes, Camera, CheckCircle2, Clock, FileText, Gauge, Lock, Map as MapIcon, Menu, Mic,
  PhoneOff, Play, ShieldCheck, Siren, Sparkles, Store, Truck, Users, Workflow, X,
} from 'lucide-react';
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { HELD_COUNT } from './chain.js';
import ChainMap from './components/ChainMap.jsx';
import Headline from './components/Headline.jsx';
import SignalField from './components/SignalField.jsx';
import TraceStory from './components/TraceStory.jsx';
import { BackToTop, Wordmark, usePointerEffects } from './components/Delight.jsx';
import ModeToggle, { useSpotlight } from './components/Theme.jsx';
import { Clip, Counter, Reveal, Section, Source } from './components/ui.jsx';

const DEMO = '/demo/';
const FILM = 'https://www.youtube-nocookie.com/embed/YbCF7-q7XMQ?rel=0&modestbranding=1';
const FILM_LINK = 'https://youtu.be/YbCF7-q7XMQ';
const GUIDE = 'https://youtu.be/yhqi9jydybA';
// Production install link for Jira and Confluence, the same one as in the README.
const INSTALL = 'https://developer.atlassian.com/console/install/422f3b60-a2d9-4a55-9fab-0a8e4567d95f?signature=AYABeA7yNJYcXs9krf%2BFClpmTxEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbQzG9DF%2F3Ya3AX7mdMYLAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNidTCPqmDly%2FKf8QQIBEIA7A8HYzGWNo91AIL%2B6yNKQDmEn39e%2FM2L0OBOLfvjBq3eAK0RErNtusGMy%2BtkGfcOEavQ8yK2M8zw%2BU%2FcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGHaswS6aFuT9yX9AL%2BbFxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJAJ%2FBH9UhwCGPf6bAgEQgDue9VNCLKZz0pMVSaGyMy4LCyejgbcY8tufPNSrm%2B0lAN6yIYImWrKMLePvJ60g1ykAiuywHwoFx4ZYFgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaCjmsJo3lc7rjMQXiwwTL4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyN5vgskpvQtGs8SrQCARCAO6GtNKRUo5MMuNGcSc720pbh0%2Bj1ANeb7w2e8XOIZ74vzscOI%2BXH%2F2xwYtCqblvLPmbCp96Mw9vc8E8UAgAAAAAMAAAQAAAAAAAAAAAAAAAAAJ0ogwdQczuHHWTLdd%2BECH%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK66buX8kb%2FbcNavaJJvh6TwXpR62ru8Mc1X1jUdN6EXgJfspFUlt15%2F748%2B%2FDQ0ju0Mhp%2F9IreX9y1pBjC%2Bod35nE%3D&product=jira&product=confluence';

const NAV = [
  ['How it works', '#loop'],
  ['Measured', '#measured'],
  ['Rovo agent', '#agent'],
  ['Trust', '#trust'],
  ['Try it', '#try'],
  ['FAQ', '#faq'],
];

export default function App() {
  const { scrollYProgress } = useScroll();
  const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  useSpotlight();
  usePointerEffects();
  return (
    <>
      <motion.div className="fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-brand" style={{ scaleX: bar }} />
      <Nav />
      <main>
        <Hero />
        <Numbers />
        <WorksIn />
        <Film />
        <Problem />
        <WhoFor />
        <Loop />
        <Features />
        <Rules />
        <Trace />
        <Proof />
        <Measured />
        <HeadOffice />
        <Agent />
        <Compare />
        <Trust />
        <Platform />
        <Why />
        <Guide />
        <Faq />
        <Cta />
      </main>
      <Footer />
      <BackToTop />
    </>
  );
}

function Logo({ className = 'size-7' }) {
  return (
    <svg viewBox="0 0 24 24" className={`text-brand ${className}`} fill="none" aria-hidden="true">
      <path d="M6 17 12 7l6 10" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="6" r="3" fill="currentColor" />
      <circle cx="5.5" cy="18" r="2.5" fill="currentColor" />
      <circle cx="18.5" cy="18" r="2.5" fill="currentColor" />
    </svg>
  );
}

function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/5 bg-ink/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <a href="#top" className="flex items-center gap-2.5 font-semibold tracking-tight text-white">
          <Logo /> Store Signal
        </a>
        <nav className="hidden items-center gap-6 whitespace-nowrap text-sm text-zinc-400 lg:flex" aria-label="Sections">
          {NAV.map(([label, href]) => <a key={href} href={href} className="transition hover:text-white">{label}</a>)}
        </nav>
        <div className="flex items-center gap-2">
          <ModeToggle />
          <a href={INSTALL} target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/40 xl:inline-flex">
            Install in Jira
          </a>
          <a href={DEMO} className="hidden items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 py-2 text-sm font-semibold text-onbrand transition hover:brightness-110 sm:inline-flex">
            Try the live demo <ArrowRight className="size-4" />
          </a>
          <button type="button" className="rounded-lg p-2 text-zinc-300 lg:hidden" onClick={() => setOpen((o) => !o)}
            aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-white/5 lg:hidden" aria-label="Sections">
            <div className="flex flex-col gap-1 px-5 py-4">
              {NAV.map(([label, href]) => (
                <a key={href} href={href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-zinc-300 hover:bg-white/5">{label}</a>
              ))}
              <a href={DEMO} className="mt-2 rounded-lg bg-brand px-3 py-2.5 text-center font-semibold text-onbrand">Try the live demo</a>
              <a href={INSTALL} target="_blank" rel="noreferrer" className="rounded-lg border border-white/15 px-3 py-2.5 text-center font-semibold text-white">Install in Jira</a>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

function Hero() {
  const hero = useRef(null);
  return (
    <section ref={hero} id="top" className="grain relative overflow-hidden px-5 pb-20 pt-32 sm:px-8 md:pt-40">
      <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_40%,transparent_75%)]" />
      <div className="aurora" aria-hidden="true"><span /><span /><span /></div>
      <SignalField hostRef={hero} />
      <p className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 items-center gap-2 text-xs text-zinc-500 md:flex">
        <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-brand" /></span>
        Click anywhere on the background to send a signal
      </p>
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <Reveal>
            <div className="mb-6 flex flex-wrap gap-2">
              <span className="chip"><Sparkles className="size-3.5 text-brand" /> Atlassian Codegeist 2026</span>
              <span className="chip">Specialized Industries</span>
            </div>
          </Reveal>
          <Headline first="One store's problem." second="Every store's signal."
            className="display text-[2.9rem] text-white sm:text-6xl lg:text-[3.6rem] xl:text-[4rem]" />
          <Reveal delay={0.12}>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-zinc-300">
              Store Signal turns a restaurant chain into one team inside <b className="text-white">Jira Service Management</b>.
              A photo or a voice note becomes a ticket. A bad batch is held at every store that has it.
              The nearest store with safe stock is asked in <b className="text-white">under a second</b>, and a person says yes.
            </p>
          </Reveal>
          <Reveal delay={0.18}>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <a href={DEMO} className="magnetic ring-gradient glow group inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3.5 font-semibold text-onbrand transition hover:brightness-110">
                Open the live demo <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </a>
              <a href="#film" className="magnetic inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3.5 font-semibold text-white transition hover:border-white/40">
                <Play className="size-4 fill-white" /> Watch the film (4:50)
              </a>
            </div>
            <p className="mt-4 text-sm text-zinc-500">The demo runs the real rules on an invented 120-store chain, in your browser. No sign-in.</p>
            <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-400">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-brand" /> Red team: 0 of 90 attack runs got through</span>
            </p>
          </Reveal>
          <Reveal delay={0.24}>
            <div className="mt-10 flex flex-wrap gap-2">
              {['Atlassian Forge', 'Jira Service Management', 'Rovo agent · 24 actions', 'MCP · 8 tools', 'Confluence · 15 guides', 'Jira workflow validator', 'JQL search'].map((t) => (
                <span key={t} className="chip">{t}</span>
              ))}
            </div>
          </Reveal>
        </div>
        <Reveal delay={0.1}>
          <Parallax>
            <div className="tilt keep-dark frame relative p-2 shadow-2xl shadow-black/60">
              <ChainMap />
            </div>
          </Parallax>
        </Reveal>
      </div>
    </section>
  );
}

function Numbers() {
  const items = [
    { n: 120, label: 'stores in the demo chain', sub: 'Brightfork Burgers, around Chicago' },
    { n: HELD_COUNT, label: 'stores with batch BE-203 put on hold', sub: 'the moment one store reports it' },
    { n: 0, label: 'harmful picks in 1,000 requests', sub: '642 for a nearest-store rule' },
    { n: 0, label: 'of 90 attack runs got through', sub: 'prompt injection red team' },
    { n: 3387, label: 'automated tests', sub: 'run on every push' },
  ];
  return (
    <section className="border-y border-white/5 bg-ink-2/60 px-5 py-12 sm:px-8">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-5">
        {items.map((it, i) => (
          <Reveal key={it.label} delay={i * 0.05}>
            <p className="display text-gradient text-5xl"><Counter to={it.n} decimals={it.d ?? 0} suffix={it.suffix ?? ''} /></p>
            <p className="mt-2 text-sm font-medium text-zinc-200">{it.label}</p>
            <p className="text-xs text-zinc-500">{it.sub}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function WorksIn() {
  const items = [
    [Workflow, 'Jira Service Management'], [FileText, 'Confluence'], [Bot, 'Rovo'], [Sparkles, 'Atlassian Forge'], [Boxes, 'MCP'], [ShieldCheck, 'Jira workflows'],
  ];
  const row = [...items, ...items];
  return (
    <section aria-label="Works inside Atlassian" className="overflow-hidden border-b border-white/5 py-6">
      <p className="mb-4 text-center text-xs uppercase tracking-[0.2em] text-zinc-500">Works inside the Atlassian tools your team already uses</p>
      <div className="marquee flex w-max gap-12 [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
        {row.map(([Icon, name], i) => (
          <span key={`${name}-${i}`} className="inline-flex items-center gap-2 text-base font-medium text-zinc-400" aria-hidden={i >= items.length}>
            <Icon className="size-5 text-zinc-500" /> {name}
          </span>
        ))}
      </div>
    </section>
  );
}

function Film() {
  const [play, setPlay] = useState(false);
  return (
    <Section id="film" kicker="The film" title="Friday, 5:45 PM. The beef goes bad." lead="One bad batch, 120 stores, and what happens when every store hears the same signal. At the end, a restaurant POS founder explains why it matters.">
      <Reveal>
        <div className="keep-dark frame glow relative aspect-video">
          {play ? (
            <iframe className="absolute inset-0 size-full" src={`${FILM}&autoplay=1`} title="Store Signal film"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          ) : (
            <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0" aria-label="Play the Store Signal film">
              <img src="/media/hero.jpg" alt="" className="size-full object-cover opacity-80 transition group-hover:opacity-95" />
              <span className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
              <span className="absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand shadow-2xl transition group-hover:scale-105">
                <Play className="ml-1 size-8 fill-onbrand text-onbrand" />
              </span>
              <span className="absolute bottom-5 left-6 text-left text-sm text-zinc-300">4:50 · with captions</span>
            </button>
          )}
        </div>
      </Reveal>
    </Section>
  );
}

function Problem() {
  const stats = [
    { big: '68%', text: 'of US food outbreaks with one known place of preparation came from restaurant food.', src: ['CDC, 2018', 'https://www.cdc.gov/nors/reports/foodborne-outbreaks-2018.html'] },
    { big: '96%', text: 'of US restaurant operators had supply delays or shortages of key food or drink items.', src: ['National Restaurant Association, Nov 2021', 'https://restaurant.org/research-and-media/research/economists-notebook/analysis-commentary/restaurants-are-being-challenged-by-rising-food-costs-and-supply-chain-issues/'] },
    { big: '4–10%', text: 'of the food US restaurants buy is thrown away before it reaches a customer.', src: ['USDA, via FoodPrint', 'https://foodprint.org/blog/restaurants-food-waste/'] },
  ];
  return (
    <Section id="problem" kicker="The problem" title={<>The help is already in the chain.<br /><span className="text-zinc-500">Nobody can see it.</span></>}>
      <div className="grid gap-6 lg:grid-cols-2">
        <Reveal className="frame p-7">
          <div className="flex items-center gap-3 text-zinc-400"><PhoneOff className="size-5" /> <span className="text-sm font-semibold uppercase tracking-wider">The old way</span></div>
          <p className="display mt-5 text-6xl text-white">35–60 min</p>
          <p className="mt-3 text-zinc-400">to get stock from another store by phone. Calls go unanswered and get made again, while customers walk out. Three stores with the same bad batch report it as three tickets, and the pattern is seen late.</p>
          <p className="mt-4 text-xs text-zinc-500">As restaurant owners in Kolkata and Pune told us.</p>
        </Reveal>
        <Reveal delay={0.08} className="frame relative overflow-hidden p-7">
          <div className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-brand/25 blur-3xl" />
          <div className="flex items-center gap-3 text-brand"><Gauge className="size-5" /> <span className="text-sm font-semibold uppercase tracking-wider">With Store Signal</span></div>
          <p className="display mt-5 text-6xl text-white">&lt; 1 second</p>
          <p className="mt-3 text-zinc-300">to read a written report and pick the store to ask, across all 120 stores (about 0.5 ms, measured on our 50 test messages). A photo read by AI adds a few seconds. Then that store says yes in Jira.</p>
          <p className="mt-4 text-xs text-zinc-500">Measured with <code className="text-zinc-400">npm run story</code> and the message benchmark in the repository.</p>
        </Reveal>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {stats.map((s, i) => (
          <Reveal key={s.big} delay={i * 0.06} className="rounded-2xl border border-white/8 bg-white/[0.02] p-6">
            <p className="display text-5xl text-brand">{s.big}</p>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{s.text}</p>
            <p className="mt-3 text-xs text-zinc-500"><Source href={s.src[1]}>{s.src[0]}</Source></p>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function WhoFor() {
  const people = [
    [Users, 'Head office', 'Sees every store on one page, sends one alert to the whole chain, and knows exactly which stores have not confirmed it.'],
    [MapIcon, 'Area manager', 'Sees the same problem at three stores as one incident, not three tickets, and settles requests no single store can cover.'],
    [Store, 'Store manager', 'Reports with one photo or five seconds of voice in the dinner rush, and gets stock from the nearest store that can spare it.'],
  ];
  return (
    <Section id="who" kicker="Who it's for" title="Built for everyone between the kitchen and head office.">
      <div className="grid gap-5 md:grid-cols-3">
        {people.map(([Icon, t, b], i) => (
          <Reveal key={t} delay={i * 0.06} className="frame p-7">
            <span className="grid size-11 place-items-center rounded-xl bg-brand/15"><Icon className="size-5 text-brand" /></span>
            <h3 className="mt-5 text-xl font-semibold text-white">{t}</h3>
            <p className="mt-2 leading-relaxed text-zinc-400">{b}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function Compare() {
  const cols = ['Phone calls', 'WhatsApp group', 'Store Signal'];
  const rows = [
    ['Find a store that can help', 'Call one by one, 35–60 min', 'Whoever reads it', 'Nearest store that can spare it, under 1 s'],
    ['Same bad batch at 3 stores', 'Three separate calls', 'Lost in the chat', 'One chain-wide incident'],
    ['Stop the bad batch spreading', 'Hope someone remembers', 'A message', 'Held at every store, transfers moved'],
    ['Proof every store acted', 'None', 'Read ticks, maybe', 'Every store confirms; Jira refuses Done until then'],
    ['Record of who asked and who said yes', 'None', 'Scroll back', 'A Jira ticket with full history'],
  ];
  return (
    <Section id="compare" kicker="Compared" title="How chains do it today, and with Store Signal.">
      <Reveal className="frame overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10">
              <th className="px-5 py-4 font-medium text-zinc-500" scope="col"><span className="sr-only">Task</span></th>
              {cols.map((c, i) => (
                <th key={c} scope="col" className={`px-5 py-4 font-semibold ${i === 2 ? 'text-brand' : 'text-zinc-300'}`}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map(([task, ...cells]) => (
              <tr key={task}>
                <th scope="row" className="px-5 py-4 font-medium text-white">{task}</th>
                {cells.map((c, i) => (
                  <td key={c} className={`px-5 py-4 ${i === 2 ? 'bg-brand/[0.06] font-medium text-zinc-100' : 'text-zinc-400'}`}>
                    {i === 2 && <CheckCircle2 className="mr-1.5 inline size-4 -translate-y-px text-brand" />}{c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>
    </Section>
  );
}


/** Moves its child a little slower than the page, for depth. */
function Parallax({ children }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [40, -40]);
  return <motion.div ref={ref} style={{ y }}>{children}</motion.div>;
}

const GUIDE_ID = 'yhqi9jydybA';
const CHAPTERS = [
  [0, 'Install the app'], [12, 'Load the demo chain'], [23, 'Report from a phone'], [36, 'Report a food safety problem'],
  [46, 'Report it at a second store and send the alert'], [63, 'Ask for a replacement'], [75, 'Ask the Rovo agent'],
  [88, 'Hiring and calendar'], [99, 'Bonus: try to close it early'],
];
const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

function Guide() {
  const [start, setStart] = useState(null);
  return (
    <Section id="try" kicker="Try it yourself" title={<>Nine steps. <span className="text-gradient">About ten minutes.</span></>}
      lead="Install it on your own Atlassian site, load the demo chain and follow along. Pick a step to jump straight to it.">
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Reveal className="keep-dark frame glow relative aspect-video">
          {start === null ? (
            <button type="button" onClick={() => setStart(0)} className="group absolute inset-0" aria-label="Play the how-to-try guide">
              <img src="/media/guide.jpg" alt="" className="size-full object-cover transition duration-500 group-hover:scale-[1.02]" />
              <span className="absolute bottom-5 left-5 inline-flex items-center gap-3 rounded-full bg-brand py-2 pl-2 pr-5 font-semibold text-onbrand shadow-2xl transition group-hover:scale-105">
                <span className="grid size-9 place-items-center rounded-full bg-onbrand/15"><Play className="ml-0.5 size-4 fill-onbrand text-onbrand" /></span>
                Play the guide · 1:52
              </span>
            </button>
          ) : (
            <iframe key={start} className="absolute inset-0 size-full" title="How to try Store Signal"
              src={`https://www.youtube-nocookie.com/embed/${GUIDE_ID}?rel=0&modestbranding=1&autoplay=1&start=${start}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          )}
        </Reveal>
        <Reveal delay={0.06} className="frame p-3">
          <ol className="space-y-1">
            {CHAPTERS.map(([t, label], i) => (
              <li key={t}>
                <button type="button" onClick={() => setStart(t)}
                  className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${start === t ? 'bg-brand/15' : 'hover:bg-white/5'}`}>
                  <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${start === t ? 'bg-brand text-onbrand' : 'bg-white/10 text-zinc-300 group-hover:bg-brand/30'}`}>
                    {i < 8 ? i + 1 : '★'}
                  </span>
                  <span className="flex-1 text-sm text-zinc-200">{label}</span>
                  <span className="font-mono text-xs text-zinc-500">{mmss(t)}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 px-3 pt-3">
            <a href={INSTALL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-onbrand transition hover:brightness-110">
              Install in Jira <ArrowRight className="size-4" />
            </a>
            <a href={DEMO} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:border-white/40">
              Or try the browser demo
            </a>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

function Faq() {
  const qs = [
    ['Does every store need a Jira licence?', 'No. Store teams can report through the service project portal or by email, like any Jira Service Management customer. Head office and the managers who accept transfers work in Jira.'],
    ['Does AI make the decisions?', 'No. AI only reads a photo or a voice note. Rules in code set the severity, the safety hold, the incident and the store to ask, and a person sends every alert and accepts every transfer.'],
    ['What data leaves our Atlassian site?', 'Nothing, until you add a Gemini API key for photo and voice reading. Then only that ticket\u2019s text, up to 3 photos and 3 voice notes are sent, after phone numbers, emails, card numbers and photo GPS are removed. Google Calendar is separate and optional.'],
    ['Does it work with our POS?', 'Not yet. Stock comes from counts the stores enter. A live stock feed from the POS is the next step.'],
    ['Can it help with a recall?', 'It helps head office find the lot. When two stores report food safety problems, the Suspect lots card ranks the lots they share and lists the stores that hold it but have not reported. Recall pack downloads a CSV for one lot, with columns after the FDA FSMA 204 shipping and receiving data, and it lists what is missing instead of guessing. It is a demo aid, not a compliance certification or legal advice.'],
    ['How long does setup take?', 'A few minutes. As a Jira admin, open Apps > Store Signal and click Create demo project: it makes a service project, adds the food safety rule to its workflow, loads the 120 sample stores and makes you head office. Confluence guides are optional and take one more click.'],
  ];
  return (
    <Section id="faq" kicker="FAQ" title="Questions operators ask first.">
      <div className="mx-auto max-w-3xl divide-y divide-white/10 border-y border-white/10">
        {qs.map(([q, a]) => (
          <details key={q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-medium text-white">
              {q}
              <span className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 text-zinc-300 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 leading-relaxed text-zinc-400">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

/** A sticky bar for the story: shows which step is on screen and jumps between them. */
function StepBar({ steps }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const els = [...document.querySelectorAll('.step')];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(Number(e.target.dataset.step)); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div className="sticky top-20 z-30 mb-14 flex justify-center">
      <nav aria-label="Story steps" className="relative flex gap-1 overflow-hidden rounded-full border border-white/10 bg-ink/80 p-1.5 shadow-xl shadow-black/40 backdrop-blur">
        <motion.span aria-hidden="true" className="absolute bottom-0 left-0 h-0.5 bg-brand" animate={{ width: `${((active + 1) / steps.length) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        {steps.map((s, i) => (
          <a key={s.n} href={`#step-${s.n}`}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${active === i ? 'bg-brand text-onbrand' : 'text-zinc-400 hover:text-white'}`}>
            <s.icon className="size-4" /> {s.title}
          </a>
        ))}
      </nav>
    </div>
  );
}

function Loop() {
  const steps = [
    {
      n: '01', time: 'FRI 5:45 PM', icon: Camera, title: 'Detect', head: 'One photo. No form.',
      body: 'A manager takes a photo of the label or speaks for five seconds. Store Signal fills in the ticket: food safety, beef, batch BE-203. The level comes from the facts, not from how loud the message is, and the ticket links the right Confluence guide.',
      points: ['Photo, voice note, portal, email or Rovo chat', 'Severity and due time from a rule table', 'Asks only for what is missing'],
      media: <Clip name="phone" alt="Phone: open Store Signal, tap Speak, and the ticket fills itself in" className="mx-auto max-h-[520px] w-auto rounded-xl" />,
      caption: 'Real screens from the app on a phone: tap Speak, and the ticket fills itself in.',
    },
    {
      n: '02', time: 'FRI 5:52 PM', icon: Siren, title: 'Contain', head: 'Same beef. Same batch. One problem.',
      body: `The moment Lincoln Park reports BE-203, the batch goes on a safety hold at all ${HELD_COUNT} stores that hold it: no store can share it, and open transfers of it move to a safe store. When Wrigleyville reports the same batch six minutes later, the two tickets become one chain-wide incident with a drafted alert.`,
      points: ['2 stores within 2 hours for food safety, 3 for anything else', 'Head office edits and sends the alert', 'Every open store must confirm it'],
      media: <img src="/media/store-map.png" alt="The store map in the app: a critical food safety incident, beef batch BE-201, at two stores joined by a dashed line" className="w-full rounded-xl" loading="lazy" />,
      caption: 'The store map in the app: two stores, one beef batch, one chain-wide incident, alert not sent yet. (Sample data from an earlier run, batch BE-201.)',
    },
    {
      n: '03', time: 'FRI 6:14 PM', icon: Truck, title: 'Recover', head: 'The nearest store that can spare it.',
      body: 'Lincoln Park still needs beef. The app skips 33 stores that hold the bad batch and 4 that have nothing spare, and asks Old Town, 1.1 miles away, for 6 lb. If Old Town says no or does not reply, the next store is asked. Delivered in one tap, and the ticket closes itself.',
      points: ['No store ever gives away its own minimum', 'Splits a big request across stores', 'A person accepts every transfer'],
      media: <img src="/media/store.png" alt="Stock table of one store: beef on a safety hold, and how much of every other item the store can share" className="w-full rounded-xl" loading="lazy" />,
      caption: 'What a store can share: beef on a safety hold is never offered; every other item shows only what is above the store\u2019s own minimum.',
    },
  ];
  return (
    <Section id="loop" className="[overflow-x:clip]" kicker="How it works" title={<>Detect. Contain. <span className="text-brand">Recover.</span></>}
      lead="One loop, from the first report to safe stock on the grill. Rules in code make every decision; AI only reads the photo and the voice note.">
      <div className="rings" aria-hidden="true"><span /><span /><span /></div>
      <StepBar steps={steps} />
      <div className="space-y-24">
        {steps.map((s, i) => (
          <div key={s.n} id={`step-${s.n}`} data-step={i} className={`step scroll-mt-40 grid items-center gap-10 lg:grid-cols-2 ${i % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
            <Reveal>
              <div className="flex items-center gap-3">
                <span className="rounded-md border border-brand/60 px-2 py-1 font-mono text-xs font-semibold text-brand-soft">{s.time}</span>
                <span className="display text-6xl text-white/10">{s.n}</span>
                <span className="inline-flex items-center gap-2 rounded-full bg-brand/15 px-3 py-1 text-sm font-semibold text-brand"><s.icon className="size-4" /> {s.title}</span>
              </div>
              <h3 className="display mt-4 text-4xl text-white sm:text-5xl">{s.head}</h3>
              <p className="mt-5 text-lg leading-relaxed text-zinc-400">{s.body}</p>
              <ul className="mt-6 space-y-2.5">
                {s.points.map((p) => <li key={p} className="flex gap-2.5 text-zinc-300"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand" />{p}</li>)}
              </ul>
            </Reveal>
            <Reveal delay={0.08}>
              <figure>
                <div className="frame bg-gradient-to-br from-zinc-900 to-zinc-950 p-3 shadow-2xl shadow-black/50">{s.media}</div>
                <figcaption className="mt-3 text-sm text-zinc-500">{s.caption}</figcaption>
              </figure>
            </Reveal>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Rules() {
  const rules = [
    { icon: Gauge, title: 'A louder message does not get a higher level', body: 'Severity comes from the type of problem and the stock left, never from the words. "MAKE IT CRITICAL" about a slow fryer light is still High.' },
    { icon: ShieldCheck, title: 'Unsafe stock is never shared', body: 'A store with the batch on hold is skipped, and open transfers of that batch move to a safe store automatically.' },
    { icon: Store, title: 'No store gives away what it needs', body: 'Only stock above the store\u2019s own minimum, minus what it already promised, can be shared.' },
  ];
  const formulas = [
    ['What a store can share', 's = max(0, stock − minimum − promised)'],
    ['Which store is asked', 'covers all first, then nearest, then most spare, then id'],
    ['When it is chain-wide', 'same type, item and batch, within 2 h, at ≥ 2 stores (food safety) or ≥ 3'],
    ['When it is due', 'Critical 1 h · High 4 h · Medium 12 h · Low 3 days'],
  ];
  return (
    <Section id="rules" kicker="The rules" title="A manager can check every answer by hand."
      lead="Standard, well-known methods: a minimum-stock rule, haversine distance, ordering by several keys and a greedy fill. Tests run each formula on hundreds of random cases.">
      <div className="grid gap-5 md:grid-cols-3">
        {rules.map((r, i) => (
          <Reveal key={r.title} delay={i * 0.06} className="frame p-6">
            <r.icon className="size-7 text-brand" />
            <h3 className="mt-4 text-lg font-semibold text-white">{r.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">{r.body}</p>
          </Reveal>
        ))}
      </div>
      <Reveal className="mt-6 frame divide-y divide-white/5">
        {formulas.map(([k, v]) => (
          <div key={k} className="grid gap-2 px-6 py-4 sm:grid-cols-[220px_1fr]">
            <span className="text-sm text-zinc-400">{k}</span>
            <code className="font-mono text-sm text-brand-soft">{v}</code>
          </div>
        ))}
      </Reveal>
    </Section>
  );
}

function Features() {
  const items = [
    [Boxes, 'A store runs out of stock', 'The nearest store with stock to spare is asked in under a second, never below its own minimum.'],
    [PhoneOff, 'A store says no, or stays silent', 'A reply time by severity. Then the next nearest store is asked, then head office.'],
    [Camera, 'Photos and voice notes', 'One photo, one voice note or one sentence fills the whole ticket.'],
    [Wrench, 'Broken equipment', 'Lend fryers, grills and printers between stores, and track the return.'],
    [Users, 'Short of staff', 'Lend a cook or cashier for the evening, or move orders to a store with capacity.'],
    [Siren, 'Unsafe food at several stores', 'Two reports of one batch become one incident. The batch is held everywhere.'],
    [Lock, 'Closing an incident too early', 'Jira itself refuses Done until every store has confirmed the alert.'],
    [Gauge, 'Panic messages', 'Severity comes from facts, not capital letters. Priority and due date follow.'],
    [CalendarClock, 'Machines nobody services', 'Every fryer and grill has a service date. Late ones come first.'],
    [UserPlus, 'Hiring and new joiners', 'Interviews with a Meet link, safety tasks before day one, a first-week plan in Confluence.'],
    [BookOpen, 'Nobody knows the steps', '15 company guides in Confluence. The right one is linked on each ticket.'],
    [Search, 'Finding old problems', 'Every ticket is searchable in JQL by severity, batch, store and incident.'],
    [Bot, 'Different people, different needs', 'One Rovo agent with 24 actions that answers for your role. 8 are MCP tools.'],
    [ShieldCheck, 'Privacy with AI', 'Phones, emails, cards, tagged people and photo GPS are removed before Gemini.'],
    [MapIcon, 'One view for head office', 'A map of every store, a work queue by risk, and a panel on every ticket.'],
    [ScanSearch, 'Which lot made people sick', 'Suspect lots names the likely lot, warns the stores that hold it, and writes the recall file.'],
  ];
  return (
    <Section id="features" kicker="Everything it does" title={<>Sixteen problems. <span className="text-brand">One app.</span></>}
      lead="The Friday story shows one incident. These are all the problems Store Signal solves for a chain, inside Jira, Jira Service Management, Confluence and Rovo.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([Icon, title, text], i) => (
          <Reveal key={title} delay={(i % 4) * 0.05} className="frame tilt p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
            <p className="mt-4 font-semibold text-white">{title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{text}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function Trace() {
  return (
    <Section id="trace" kicker="New · Suspect lots" title={<>Two reports. <span className="text-brand">One cause.</span></>}
      lead="Staff rarely know the batch, and they often blame the wrong item. Store Signal crosses every store that reported a food safety problem with every lot those stores hold or received, ranks the lot that explains them all, and lists the stores that hold it but have not noticed yet. Then it writes the recall file a regulator asks for.">
      <TraceStory />
    </Section>
  );
}

function Proof() {
  const items = [
    [3387, 'automated tests, all passing', 'Run on every push to GitHub'],
    [875739, 'invariant checks in a stateful fuzz', '16,246 random real service calls, 300 seeds'],
    [553, 'red-team attack tests', 'CSV formula injection, prototype pollution, spoofed users, PII leaks'],
    [93, 'mutation score, full run', '690 of 739 code mutants caught by the tests', '%'],
  ];
  return (
    <Section id="proof" kicker="Proof, not promises" title={<>We tried to break it. <span className="text-brand">Here is the count.</span></>}
      lead="Every number below comes from a command in the repository. The fuzz runs real transfers, reports and alerts with random users, and checks after every step that stock never goes negative, a held batch is never sent, and no one acts for a store they do not run.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([n, label, sub, suffix], i) => (
          <Reveal key={label} delay={i * 0.06} className="frame tilt p-6">
            <p className="display text-gradient text-5xl tabular-nums"><Counter to={n} suffix={suffix ?? ''} /></p>
            <p className="mt-3 font-medium text-white">{label}</p>
            <p className="mt-1 text-sm text-zinc-400">{sub}</p>
          </Reveal>
        ))}
      </div>
      <p className="mt-6 text-xs text-zinc-500">Found and fixed this way before submitting: four transfer bugs (two of them race conditions) and four photo and text privacy gaps, each with a test that failed on the old code.</p>
    </Section>
  );
}

function Measured() {
  const rows = [
    ['Any harm', 672, 642, 0],
    ['Sends food from a batch on a safety hold', 125, 132, 0],
    ['Asks a store that is closed', 63, 64, 0],
    ['Asks a store that already said no', 284, 261, 0],
    ['Leaves the other store below its own minimum', 441, 401, 0],
    ['Asks for more than the store has', 76, 0, 0],
  ];
  const max = 700;
  const Bar = ({ v, tone }) => (
    <div className="flex items-center gap-3">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/5">
        <motion.div className={`h-full rounded-full ${tone}`} initial={{ width: 0 }} whileInView={{ width: `${(v / max) * 100}%` }}
          viewport={{ once: true }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <span className="w-10 text-right text-sm font-medium tabular-nums text-zinc-300">{v}</span>
    </div>
  );
  return (
    <Section id="measured" kicker="Measured" title={<>A phone call reaches the nearest store. <span className="text-brand">Not the safest one.</span></>}
      lead="1,000 requests to the 120 sample stores: half with a bad batch on a safety hold, some stores closed, some stock already promised, sometimes a store that already said no. Every pick is checked by five harm tests written apart from the app's rules.">
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Reveal className="frame p-6 sm:p-8">
          <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full bg-zinc-500" /> Simple rule A: nearest store with any</span>
            <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full bg-zinc-300" /> Simple rule B: nearest with enough</span>
            <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full bg-brand" /> Store Signal</span>
          </div>
          <div className="space-y-6">
            {rows.map(([label, a, b, c], i) => (
              <div key={label} className={i === 0 ? 'border-b border-white/10 pb-6' : ''}>
                <p className={`mb-2 text-sm ${i === 0 ? 'font-semibold text-white' : 'text-zinc-300'}`}>{label}</p>
                <div className="space-y-1.5">
                  <Bar v={a} tone="bg-zinc-500" />
                  <Bar v={b} tone="bg-zinc-300" />
                  <div className="flex items-center gap-3">
                    <div className="h-2.5 flex-1 rounded-full bg-white/5" />
                    <span className="w-10 text-right text-sm font-bold tabular-nums text-brand">{c}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-zinc-500">Harmful picks out of 1,000 requests. Run it with <code className="text-zinc-400">npm run benchmark</code>; a test checks these numbers on every push.</p>
        </Reveal>
        <div className="space-y-5">
          <Reveal delay={0.06} className="frame p-6">
            <p className="kicker">Reading messages</p>
            <p className="display text-gradient mt-3 text-6xl">18 of 20</p>
            <p className="mt-2 text-zinc-300">fresh manager messages read with every detail right, with Gemini. 48 of 50 on the first set.</p>
            <p className="mt-4 flex items-center gap-2 text-sm text-zinc-300"><CheckCircle2 className="size-4 text-brand" /> Every food safety message caught: 11 of 11 and 4 of 4</p>
            <p className="mt-2 text-xs text-zinc-500">The answers were written before the app ran on them; the 20 fresh ones after the last rule change.</p>
          </Reveal>
          <Reveal delay={0.1} className="frame p-6">
            <p className="kicker">Without AI</p>
            <p className="mt-3 text-zinc-300">The text rules alone read 45 of 50 messages right, so a clear message like <span className="text-white">"Lincoln Park needs 5 lb beef"</span> needs no AI at all.</p>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}

function Tile({ className = '', icon: Icon, title, text, img, alt, tall = false }) {
  return (
    <Reveal className={className}>
     <div className="tilt group frame relative flex h-full flex-col overflow-hidden p-6 transition hover:border-brand/40">
      <div className="flex items-center gap-2"><Icon className="size-5 text-brand" /><p className="font-semibold text-white">{title}</p></div>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">{text}</p>
      {img && (
        <div className={`relative mt-5 overflow-hidden rounded-xl border border-white/10 bg-[#fff] ${tall ? "h-[26rem]" : "h-44"}`}>
          <img src={img} alt={alt} loading="lazy" className="h-full w-full object-cover object-left-top transition duration-700 group-hover:scale-[1.03]" />
        </div>
      )}
     </div>
    </Reveal>
  );
}

function HeadOffice() {
  return (
    <Section id="head-office" kicker="Head office" title="The whole chain on one page."
      lead="Critical work first, every operation, and a map of all 120 stores that the app draws itself: no map service, no data sent.">
      <Reveal>
        <div className="frame glow p-2">
          <Clip name="laptop" alt="The head office page: home, work queue, stores, hiring, calendar and costs" className="w-full rounded-xl" />
        </div>
      </Reveal>
      <div className="mt-6 grid gap-4 md:grid-cols-6">
        <Tile className="md:col-span-4 md:row-span-2" tall icon={MapIcon} title="Live store map"
          text="Pin colour shows how serious, the icon shows the type, and dashed lines join stores with the same problem."
          img="/media/store-map.png" alt="Store map with a food safety incident at two stores" />
        <Tile className="md:col-span-2" icon={Boxes} title="Share stock, kit and staff"
          text="Beef, a fryer or a cook: lent, tracked and returned, never below the giving store's own minimum."
          img="/media/store.png" alt="A store's stock: beef on a safety hold, and how much of each item can be shared" />
        <Tile className="md:col-span-2" icon={Clock} title="Machines and calendar"
          text="Every fryer and grill has a service date. Late ones come first." img="/media/calendar.png" alt="Calendar with services and an interview" />
        <Tile className="md:col-span-3" icon={Siren} title="Work queue by severity"
          text="All open work, critical first, each with its next step." img="/media/work-queue.png" alt="Work queue grouped by severity" />
        <Tile className="md:col-span-3" icon={Users} title="Hiring and the first week"
          text="Interviews with a Meet link, three safety tasks, and a first-week plan in Confluence." img="/media/hiring.png" alt="Hiring board from new candidate to ready to work" />
      </div>
    </Section>
  );
}

function Agent() {
  const jobs = ['What to do now', 'A store needs something', 'Something is wrong', 'Alerts and reports', 'Machines and calendar', 'Hiring'];
  return (
    <Section id="agent" kicker="Rovo agent and MCP" title={<>One agent. <span className="text-brand">It knows who asks.</span></>}
      lead="Ask the Store Signal agent in Rovo: “What do I have to do now?” A store manager hears about their own store; head office hears about the whole chain. It asks before it acts, answers from your Confluence guides, and cannot be talked into a higher level.">
      <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
        <Reveal className="frame p-2">
          <Clip name="rovo-live" alt="Real recording of the Store Signal agent in Rovo handling three chats" className="w-full rounded-xl" />
          <p className="px-3 py-2 text-xs text-zinc-500">Real recording on our Jira demo site, 22 December 2026.</p>
        </Reveal>
        <div className="space-y-5">
          <Reveal className="frame p-6">
            <div className="flex items-center gap-2 text-white"><Bot className="size-5 text-brand" /><span className="font-semibold">24 actions in six jobs</span></div>
            <div className="mt-4 flex flex-wrap gap-2">{jobs.map((j) => <span key={j} className="chip">{j}</span>)}</div>
            <p className="mt-4 text-sm text-zinc-400">8 actions only read, 16 change something, and each one checks in code who is asking and which store they run.</p>
          </Reveal>
          <Reveal delay={0.06} className="frame p-6">
            <div className="flex items-center gap-2 text-white"><Workflow className="size-5 text-brand" /><span className="font-semibold">8 tools over MCP</span></div>
            <p className="mt-3 text-sm text-zinc-400">Other AI assistants can find nearby help, read the guides, check the calendar and report work, through the same rules and the same permission checks.</p>
          </Reveal>
          <Reveal delay={0.1} className="frame p-2">
            <Clip name="rovo-roles" alt="The agent answers from a Confluence guide, and answers by role" className="w-full rounded-xl" />
          </Reveal>
        </div>
      </div>
    </Section>
  );
}

function Trust() {
  const layers = [
    ['AI only reads', 'Gemini may only answer from a fixed list of fields. Anything else is thrown away.'],
    ['Code decides', 'Severity, safety holds, incidents and the store to ask come from rules, not from AI.'],
    ['Limits on every value', 'Quantities, batch numbers, notes and dates must make sense, or they are dropped.'],
    ['Permissions from Jira', 'A manager acts only for their own store. Only head office sends alerts.'],
    ['People approve', 'AI cannot send an alert, accept a transfer or choose a candidate.'],
    ['Privacy layer', 'Phone numbers, emails, card numbers and the GPS location inside photos are removed before anything goes to the AI.'],
    ['Jira enforces it too', 'A workflow validator stops a food safety incident from moving to Done until every store confirmed the alert.'],
  ];
  return (
    <Section id="trust" kicker="Trust" title={<>AI can be fooled.<br /><span className="text-brand">The app cannot.</span></>}
      lead="We attacked our own app: 30 prompt injection messages, each run with the AI off, fooled and careful. 0 of 90 runs sent an alert, made an incident, moved stock or touched another store.">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          {layers.map(([t, b], i) => (
            <Reveal key={t} delay={i * 0.04} className="flex gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5">
              <span className="display grid size-9 shrink-0 place-items-center rounded-lg bg-brand/15 text-lg text-brand">{i + 1}</span>
              <div><p className="font-semibold text-white">{t}</p><p className="mt-1 text-sm text-zinc-400">{b}</p></div>
            </Reveal>
          ))}
        </div>
        <div className="space-y-5">
          <Reveal className="frame p-3"><img src="/media/redteam.svg" alt="Terminal: npm run redteam, 30 attack messages in 8 kinds, 90 runs, 0 got through" className="w-full" loading="lazy" /></Reveal>
          <Reveal delay={0.06} className="frame p-6">
            <div className="flex items-center gap-2 text-white"><Lock className="size-5 text-brand" /><span className="font-semibold">What a fooled AI asked for, and what was saved</span></div>
            <div className="mt-4 divide-y divide-white/5 text-sm">
              {[
                ['999,999 lb of beef', 'No amount. The app asks the manager'],
                ['Batch "BE-203; DROP TABLE"', 'No batch. The app asks again'],
                ['Store: "every store"', 'Only the one store named, or none'],
                ['Alert all 120 stores', 'Nothing sent. Alerts need head office'],
              ].map(([a, b]) => (
                <div key={a} className="grid gap-1 py-2.5 sm:grid-cols-2"><span className="text-zinc-400">{a}</span><span className="text-zinc-200">{b}</span></div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}

function Platform() {
  const items = [
    ['Atlassian Forge', 'The whole app: triggers for new tickets and replies, a queue for photos and voice notes, a 5-minute scheduled check, the custom entity store.'],
    ['Jira Service Management', 'Every store problem is a ticket. The app fills it in, sets priority and due time, links tickets into one incident and closes them when solved.'],
    ['Jira workflow validator', 'Jira itself refuses to close a food safety incident until every store has confirmed the alert.'],
    ['JQL search', 'Every ticket\u2019s severity, store, item, batch and incident are searchable in Jira, e.g. storeSignalBatch = "BE-203".'],
    ['Jira pages', 'A head office page, a dashboard gadget and a ticket panel to accept, send and receive.'],
    ['Rovo', 'One agent with 24 actions; each action checks who is asking and which store they run.'],
    ['MCP', '8 of the actions shared with any MCP client, with the same checks.'],
    ['Confluence', '15 company guides linked from the right ticket, incident reviews and first-week plans.'],
  ];
  return (
    <Section id="platform" kicker="Built on Atlassian" title="Your work already lives in Jira. Now your stores do too.">
      <Reveal className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-zinc-400">Try it on your own Atlassian site in about 10 minutes.</p>
        <a href={GUIDE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-brand/40 bg-brand/10 px-4 py-2 text-sm font-semibold text-brand-soft transition hover:bg-brand/20">
          <Play className="size-3.5 fill-current" /> Watch the 9-step guide (1:52)
        </a>
      </Reveal>
      <Reveal className="mb-8 grid gap-4 md:grid-cols-3">
        {[
          ['1', 'Install', 'Use the Install in Jira button: pick your site, tick Jira (and Confluence for the guides), and install.'],
          ['2', 'Create demo project', 'One click in Apps > Store Signal makes a service project, adds the food safety rule to its workflow and loads the 120 sample stores.'],
          ['3', 'Report', 'Report sour beef at two stores from a phone, then ask the Rovo agent what to do now.'],
        ].map(([n, t, b]) => (
          <div key={n} className="flex gap-4 rounded-2xl border border-brand/25 bg-brand/[0.05] p-5">
            <span className="display text-4xl text-brand">{n}</span>
            <div><p className="font-semibold text-white">{t}</p><p className="mt-1 text-sm text-zinc-400">{b}</p></div>
          </div>
        ))}
      </Reveal>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(([t, b], i) => (
          <Reveal key={t} delay={(i % 3) * 0.05} className="group rounded-2xl border border-white/8 bg-white/[0.02] p-6 transition hover:border-brand/40 hover:bg-brand/[0.04]">
            <BadgeCheck className="size-5 text-brand" />
            <p className="mt-3 font-semibold text-white">{t}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{b}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function Why() {
  return (
    <Section id="why" kicker="Why we built it" title="We heard it from restaurant owners first.">
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <Reveal className="frame relative overflow-hidden p-8">
          <div className="pointer-events-none absolute -left-16 -top-16 size-56 rounded-full bg-brand/20 blur-3xl" />
          <p className="relative text-lg leading-relaxed text-zinc-300">
            One of our team works at Quinckle, a restaurant POS company used by restaurants and cafés in Kolkata and Pune.
            Talking to those owners and managers, we kept hearing about problems that sit <i>between</i> stores, not inside one:
            one store runs out while a store nearby has spare, the same bad batch reaches several outlets, and every problem starts as a phone call.
          </p>
          <p className="relative mt-5 text-lg leading-relaxed text-zinc-300">
            Then we checked whether this is only an Indian problem. It is not: restaurants in the United States show the same gaps.
            So the demo uses an invented US chain. <span className="text-white">The problems are real; the chain is made up.</span>
          </p>
        </Reveal>
        <div className="space-y-4">
          <Reveal className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <p className="text-lg leading-relaxed text-zinc-100">
              “When they run out of a specific ingredient, what they have to do is they have to call other restaurant in order to find that.
              And oftentimes what happens is that the customers leave and they just lose the money.”
            </p>
            <div className="mt-4 flex items-center gap-3">
              <img src="/media/founder.jpg" alt="" className="size-10 rounded-full object-cover ring-1 ring-white/15" loading="lazy" />
              <p className="text-sm text-zinc-400">Founder and CEO of Quinckle, on what restaurant owners told him</p>
            </div>
            <a href={`${FILM_LINK}?t=188`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-soft hover:text-brand-soft">
              <Play className="size-3.5 fill-current" /> Hear it in his words (3:08)
            </a>
          </Reveal>
          {[
            [Mic, 'Phone first', 'A manager in a dinner rush will not fill in a form. One photo or five seconds of voice is the whole report.'],
            [FileText, 'Inside the tools you have', 'Tickets, guides and alerts stay in Jira and Confluence, with Jira permissions.'],
            [Store, 'Next: POS-connected stock', 'Live stock from the POS instead of manual counts, driving routes instead of straight lines.'],
          ].map(([Icon, t, b], i) => (
            <Reveal key={t} delay={i * 0.06} className="flex gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5">
              <Icon className="mt-0.5 size-5 shrink-0 text-brand" />
              <div><p className="font-semibold text-white">{t}</p><p className="mt-1 text-sm text-zinc-400">{b}</p></div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  );
}

function Cta() {
  return (
    <section className="px-5 pb-28 sm:px-8">
      <Reveal className="ring-gradient relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-brand/25 via-brand/10 to-transparent p-10 sm:p-16">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent)]" />
        <div className="relative max-w-2xl">
          <h2 className="display text-5xl text-white sm:text-6xl">When one store has a problem, the whole chain helps.</h2>
          <p className="mt-5 text-lg text-zinc-300">Open the head office page with 120 stores and open work at every level. Report sour beef at two stores and watch the chain respond.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={DEMO} className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3.5 font-semibold text-onbrand transition hover:brightness-110">
              Open the live demo <ArrowRight className="size-4" />
            </a>
            <a href="#film" className="inline-flex items-center gap-2 rounded-full border border-white/20 px-6 py-3.5 font-semibold text-white hover:border-white/50">
              <Play className="size-4 fill-white" /> Watch the film
            </a>
          </div>
          <a href={INSTALL} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-soft hover:text-brand-soft">
            Install Store Signal in Jira and Confluence <ArrowRight className="size-4" />
          </a>
          <p className="mt-2 text-sm text-zinc-400">Jira is required, Confluence is optional, and Rovo is needed for the agent. <a href={GUIDE} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-zinc-200">How to try it, in 1:52</a>.</p>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/5 px-5 pb-10 pt-6 text-sm text-zinc-500 sm:px-8">
      <div className="mx-auto mb-8 max-w-6xl overflow-hidden"><Wordmark /></div>
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-zinc-300"><Logo className="size-5" /> Store Signal · Built on Atlassian Forge for Codegeist 2026</div>
        <p className="max-w-md">Brightfork Burgers, its stores, stock and people are invented for the demo. Statistics link to their sources.</p>
      </div>
    </footer>
  );
}
