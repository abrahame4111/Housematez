import Aurora from './components/Aurora.jsx';
import BlurText from './components/BlurText.jsx';
import ShinyText from './components/ShinyText.jsx';
import GradientText from './components/GradientText.jsx';
import SpotlightCard from './components/SpotlightCard.jsx';
import AnimatedContent from './components/AnimatedContent.jsx';
import CountUp from './components/CountUp.jsx';
import Stack from './components/Stack.jsx';
import TiltedCard from './components/TiltedCard.jsx';

function Phone({ name, alt, className = '' }) {
  return (
    <div className={`phone ${className}`}>
      <img src={`/shots/${name}.png`} alt={alt} width="390" height="844" loading="lazy" draggable="false" />
    </div>
  );
}

/** A screenshot in a phone frame that tilts toward the pointer. */
function TiltPhone({ name, alt }) {
  return (
    <TiltedCard
      imageSrc={`/shots/${name}.png`}
      altText={alt}
      containerHeight="600px"
      containerWidth="278px"
      imageHeight="600px"
      imageWidth="278px"
      radius={34}
      rotateAmplitude={10}
      scaleOnHover={1.03}
      showTooltip={false}
      glare={0.35}
      shadow={0.35}
    />
  );
}

const FEATURES = [
  {
    id: 'meals',
    eyebrow: 'Meal planning',
    title: 'Decide dinner once, for everyone.',
    text: 'Plan breakfast, lunch and dinner for the week on one shared calendar. Add several dishes to a meal, see the ingredients behind each recipe, and let the whole flat see what is cooking.',
    points: ['Recipe search built in, with ingredients for every dish', 'Several dishes per meal: a main, a side, a dessert', 'Each dish shows who added it'],
    shot: 'plan',
    alt: 'The HouseMatez meal plan for a week, with breakfast, lunch and dinner dishes',
  },
  {
    id: 'groceries',
    eyebrow: 'Groceries and pantry',
    title: 'Buy only what the plan needs.',
    text: 'The grocery list is built from the days you pick, minus what is already in your pantry. Walk through it one item at a time, search Blinkit or Zepto, add it yourself and note the price. HouseMatez remembers which shop was cheaper.',
    points: ['Ingredients for the chosen days, minus pantry stock', 'Pantry with low-stock alerts, so nothing runs out unnoticed', 'A price book that remembers what you paid at each shop'],
    shot: 'shop',
    alt: 'The HouseMatez grocery list for Saturday, with the ingredients still to buy',
    flip: true,
  },
  {
    id: 'receipts',
    eyebrow: 'Record a purchase',
    title: 'Snap the bill. We do the sums.',
    text: 'Pick a Blinkit receipt (a screenshot, a photo or a PDF) and HouseMatez reads it on your phone. Items are sorted by category, fees and discounts are checked against the total, and you fix anything before saving.',
    points: ['Read on your phone: the receipt is never uploaded', 'Items sorted into staples, dairy, veg and more', 'One save updates expenses, price book, pantry and the list'],
    shot: 'receipt',
    alt: 'The HouseMatez receipt review screen, with items grouped by category',
  },
  {
    id: 'expenses',
    eyebrow: 'Expenses and settle-up',
    title: 'Who owes whom, always up to date.',
    text: 'Split any bill between the flatmates who shared it. See your balance at a glance, track grocery spend against a monthly budget and settle up with one tap when money changes hands.',
    points: ['Split bills any way across the people who shared them', 'Monthly grocery budget with spend by shop', 'Settle-up that keeps everyone’s balance honest'],
    shot: 'expenses',
    alt: 'The HouseMatez expenses screen, showing the balance, grocery budget and who owes whom',
    flip: true,
  },
  {
    id: 'chores',
    eyebrow: 'Chores and notices',
    title: 'Fair chores. Fewer arguments.',
    text: 'A rota that rotates turns, friendly reminders, and a gold medal for the day every chore is done. Pin a notice for the water cut or the movie night so nobody has to scroll a group chat to find it.',
    points: ['Swipe a chore to complete it', 'Gold medals and streaks for the whole flat', 'A notice board that stays put'],
    shot: 'chores',
    alt: 'The HouseMatez chores list, with each chore assigned to a flatmate',
  },
  {
    id: 'group',
    eyebrow: 'Your home group',
    title: 'A home with rules, roles and a front door.',
    text: 'Create a home and invite people with a code. Admins approve who joins, set the house rules and manage the group. Members see only their own home. Pre-approve guests, log issues, and keep track of home help bookings.',
    points: ['Admins and members, with join approval', 'Guest pre-approval and an issue tracker', 'Home help tracking: door duty, cost split, reminders'],
    shot: 'group',
    alt: 'The HouseMatez group screen with admin and member roles',
    flip: true,
  },
];

const TOOLS = [
  ['🍛', 'Meal planner', 'A shared weekly menu with recipes and ingredients.'],
  ['🛒', 'Smart groceries', 'A list built from the plan, minus the pantry.'],
  ['🥫', 'Shared pantry', 'Stock levels, low-stock nudges and expiry dates.'],
  ['🧾', 'Receipt reader', 'Blinkit bills read on your phone, then checked by you.'],
  ['💸', 'Expenses', 'Split, track and settle, with a monthly grocery budget.'],
  ['🧹', 'Chores', 'A rotating rota with reminders and gold medals.'],
  ['📌', 'Notice board', 'Announcements everyone sees, in one place.'],
  ['🚪', 'Guests and issues', 'Pre-approve visitors and track what needs fixing.'],
];

const STEPS = [
  ['1', 'Make your home', 'Create a home and share the code. Admins approve each person who joins.'],
  ['2', 'Plan and shop together', 'Pick the week’s meals, shop from one list and record what you bought.'],
  ['3', 'Settle up', 'See who paid for what, split it fairly and tick off the chores.'],
];

const FAQ = [
  ['Is HouseMatez free?', 'It is in private testing and there is no charge during testing. We will say clearly before anything changes.'],
  ['Where can I get it?', 'HouseMatez is in private testing on Android and is coming to Google Play. An iPhone version is planned.'],
  ['Does it place orders on Blinkit or Zepto?', 'No. HouseMatez opens the shop’s normal search page for you, and you add the item yourself. It never reads or controls another app, and it never touches checkout or payment.'],
  ['What happens to my receipts?', 'A receipt is read on your phone using on-device text recognition. The picture and the raw text are not uploaded or kept. Only the items, prices and totals you confirm are saved to your home.'],
  ['Who can see my home’s data?', 'Only people who are active members of your home. Access is enforced by server-side rules, not just by the app.'],
  ['Can I delete my data?', 'Yes. In the app, open Group, then Privacy and data, then Delete my account. It removes you from the home and deletes your sign-in.'],
  ['Does it sell my data or show ads?', 'No. There are no ads and no trackers, and your data is never sold.'],
];

export default function App() {
  return (
    <>
      <header className="nav">
        <a className="brand" href="#top"><img src="/icon.png" alt="" width="36" height="36" />HouseMatez</a>
        <nav aria-label="Main">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#privacy">Privacy</a>
          <a href="#faq">FAQ</a>
          <a className="pill" href="#get">Get the app</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-bg" aria-hidden="true">
            <Aurora colorStops={['#0f8a5a', '#f5c542', '#17714a']} amplitude={1.1} blend={0.6} speed={0.7} />
          </div>
          <div className="hero-inner">
            <div className="hero-copy">
              <span className="badge"><ShinyText text="Coming to Google Play" color="#9fd9bf" shineColor="#ffffff" speed={3.5} /></span>
              <h1>
                <BlurText text="Your flat, sorted." delay={120} animateBy="words" direction="top" stepDuration={0.4} />
              </h1>
              <p className="lead">
                One app for the people you live with. Plan meals together, share the groceries and pantry,
                split what you spend and keep chores fair.
              </p>
              <div className="cta">
                <a className="btn primary" href="#get">Get the app</a>
                <a className="btn ghost" href="#features">See what it does</a>
              </div>
              <ul className="trust">
                <li>No ads</li><li>No trackers</li><li>Receipts read on your phone</li>
              </ul>
            </div>
            <div className="hero-stack" aria-label="Screens from the app">
              <Stack
                layout="fan"
                visible={3}
                radius={34}
                frame={0}
                tilt={14}
                spread={0.55}
                autoplay
                autoplayDelay={3500}
                pauseOnHover
                sendToBackOnClick
                cards={[
                  <img key="a" src="/shots/home.png" alt="HouseMatez home screen with chores, a booking and shortcuts" draggable="false" />,
                  <img key="b" src="/shots/plan.png" alt="HouseMatez meal plan" draggable="false" />,
                  <img key="c" src="/shots/expenses.png" alt="HouseMatez expenses and settle-up" draggable="false" />,
                  <img key="d" src="/shots/pantry.png" alt="HouseMatez pantry with low stock alerts" draggable="false" />,
                ]}
                style={{ width: 290, height: 600 }}
              />
            </div>
          </div>
        </section>

        <section className="stats" aria-label="At a glance">
          <AnimatedContent distance={40} duration={0.7}>
            <div className="stats-row">
              <div><b><CountUp to={9} duration={1.6} /></b><span>tools in one app</span></div>
              <div><b><CountUp to={0} duration={1} /></b><span>ads or trackers</span></div>
              <div><b><CountUp to={100} duration={1.8} suffix="%" /></b><span>of receipts read on your phone</span></div>
              <div><b><CountUp to={3} duration={1.2} /></b><span>meals planned a day</span></div>
            </div>
          </AnimatedContent>
        </section>

        <section id="features" className="section">
          <AnimatedContent distance={40}>
            <p className="eyebrow">Features</p>
            <h2>Everything a shared home runs on.</h2>
            <p className="sub">Built for flatmates first: simple on a phone, clear about who did what, and fair to everyone.</p>
          </AnimatedContent>
          {FEATURES.map(f => (
            <div key={f.id} id={f.id} className={`feature ${f.flip ? 'flip' : ''}`}>
              <AnimatedContent distance={60} direction="horizontal" reverse={!f.flip} className="feature-copy">
                <p className="eyebrow">{f.eyebrow}</p>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
                <ul>{f.points.map(p => <li key={p}>{p}</li>)}</ul>
              </AnimatedContent>
              <AnimatedContent distance={50} scale={0.96} className="feature-shot">
                <TiltPhone name={f.shot} alt={f.alt} />
              </AnimatedContent>
            </div>
          ))}
        </section>

        <section className="section tools">
          <AnimatedContent distance={40}>
            <p className="eyebrow">All in one place</p>
            <h2>One app instead of five chats.</h2>
          </AnimatedContent>
          <div className="grid">
            {TOOLS.map(([emoji, name, text], i) => (
              <AnimatedContent key={name} distance={40} delay={i * 0.05}>
                <SpotlightCard theme="light" spotlightColor="#17714a" intensity={0.12} className="tool">
                  <span className="emoji" aria-hidden="true">{emoji}</span>
                  <h4>{name}</h4>
                  <p>{text}</p>
                </SpotlightCard>
              </AnimatedContent>
            ))}
          </div>
        </section>

        <section id="how" className="section">
          <AnimatedContent distance={40}>
            <p className="eyebrow">How it works</p>
            <h2>Up and running in three steps.</h2>
          </AnimatedContent>
          <ol className="steps">
            {STEPS.map(([n, title, text], i) => (
              <AnimatedContent key={n} distance={40} delay={i * 0.1} className="step-wrap">
                <li className="step"><span className="num">{n}</span><h4>{title}</h4><p>{text}</p></li>
              </AnimatedContent>
            ))}
          </ol>
          <div className="gallery" aria-label="More screens">
            <Phone name="pantry" alt="Pantry with stock levels and low-stock alerts" />
            <Phone name="help" alt="Home help bookings, with door duty and cost split" />
            <Phone name="notices" alt="The shared notice board" />
          </div>
        </section>

        <section id="privacy" className="section privacy">
          <AnimatedContent distance={40}>
            <p className="eyebrow">Privacy and trust</p>
            <h2>
              <GradientText colors={['#17714a', '#3dbd86', '#c9a227']} animationSpeed={9}>Your home stays yours.</GradientText>
            </h2>
            <p className="sub">HouseMatez keeps only what a shared home needs, and says plainly what that is.</p>
          </AnimatedContent>
          <div className="trust-grid">
            {[
              ['Server-enforced access', 'Only active members of your home can read its records. The rules run on the server, not just in the app.'],
              ['Receipts stay on your phone', 'Text is read on-device. The picture and raw text are never uploaded or kept.'],
              ['No ads, no trackers, no sale of data', 'We do not collect contacts, location, advertising IDs or payment details.'],
              ['Delete whenever you like', 'Group, then Privacy and data, then Delete my account. It is one flow, in the app.'],
              ['Store-safe shopping', 'HouseMatez opens a shop’s normal search page. It never automates another app or reads its screen.'],
              ['Honest about who we are', 'An independent app. Blinkit, Zepto and Snabbit are trademarks of their owners and not affiliated with HouseMatez.'],
            ].map(([t, d], i) => (
              <AnimatedContent key={t} distance={30} delay={i * 0.05}>
                <div className="trust-card"><h4>{t}</h4><p>{d}</p></div>
              </AnimatedContent>
            ))}
          </div>
          <p className="center"><a className="link" href="/privacy.html">Read the full privacy policy</a></p>
        </section>

        <section id="faq" className="section narrow">
          <AnimatedContent distance={40}>
            <p className="eyebrow">Questions</p>
            <h2>Frequently asked.</h2>
          </AnimatedContent>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}><summary>{q}</summary><p>{a}</p></details>
            ))}
          </div>
        </section>

        <section id="get" className="section get">
          <AnimatedContent distance={40} scale={0.97}>
            <div className="get-card">
              <img src="/icon.png" alt="" width="72" height="72" />
              <h2>Make your flat run smoother.</h2>
              <p>HouseMatez is in private testing on Android and is coming to Google Play. An iPhone version is planned.</p>
              <span className="badge big"><ShinyText text="Coming to Google Play" color="#cfeede" shineColor="#ffffff" speed={3} /></span>
            </div>
          </AnimatedContent>
        </section>
      </main>

      <footer className="footer">
        <div>
          <a className="brand" href="#top"><img src="/icon.png" alt="" width="28" height="28" />HouseMatez</a>
          <p>Your flat, sorted.</p>
        </div>
        <p className="legal">
          <a href="/privacy.html">Privacy policy</a><br />
          HouseMatez never sells your data and has no ads or trackers.<br />
          HouseMatez is an independent app. Blinkit, Zepto and Snabbit are trademarks of their owners and are not affiliated with HouseMatez.
        </p>
      </footer>
    </>
  );
}
