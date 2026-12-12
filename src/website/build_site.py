# Builds docs/index.html for the Lodestar documentation website.
import random, math, html, sys
sys.path.insert(0, '/home/claude/site')
import sketches as SKM
OUT = '/mnt/user-data/outputs/lodestar-site/docs/index.html'
REPO = 'https://github.com/des112-f26/des112-lodestar'
ARENA = 'https://www.are.na/ui-ux-uc-davis-v4s7pns60my/cultural-time'
e = html.escape

def st(cx, cy, R, w=None):
    w = R * .16 if w is None else w
    f = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')
    return 'M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % tuple(f(v) for v in (cx, cy - R, cx + w, cy - w, cx + R, cy, cx + w, cy + w, cx, cy + R, cx - w, cy + w, cx - R, cy, cx - w, cy - w, cx, cy - R))
STAR = '<svg class="s4" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg>' % st(12, 12, 11, 2)

def mini(seed, n=4, w=120, h=56):
    r = random.Random(seed); pts = []
    for i in range(n):
        x = 10 + (w - 26) * i / (n - 1); y = h / 2 + math.sin(seed * 1.7 + i * 1.9) * 14 + r.uniform(-7, 7)
        pts.append((x, max(10, min(h - 10, y))))
    pts[-1] = (pts[-1][0], max(14, pts[-1][1] - 6))
    d = 'M' + ' L'.join('%.1f %.1f' % p for p in pts)
    s = '<svg class="mini" viewBox="0 0 %d %d" aria-hidden="true"><path class="th" d="%s"/>' % (w, h, d)
    for i, (x, y) in enumerate(pts): s += '<path class="st" d="%s"/>' % st(x, y, 9.5 if i == n - 1 else 5.2)
    return s + '</svg>'

def head(no, eyebrow, title, lead=''):
    return '<header class="sh rv"><p class="eyebrow"><span class="no">%s</span>%s<span>%s</span></p><h2>%s</h2>%s</header>' % (no, STAR, eyebrow, title, ('<p class="lead">%s</p>' % lead) if lead else '')

people = [
 ('Kirsten Nalangan', 'UC Davis student · Chinese/Cantonese', 'teal', None,
  'She does not watch the clock during the day. She works from a list of things to do. Growing up with Chinese values meant always being expected to be busy, and forgetting things felt like it had a consequence, so she learned to notice how long a task takes.',
  'Goals are broken into steps, not hours on a calendar, and each step keeps its own record of time.'),
 ('Quan Nguyen', 'UC Santa Barbara graduate · Vietnamese', 'rose', None,
  'He planned to leave at 11:30 and left at 12:30, because the work with his team was going well. He wants something flexible that moves with him in real time, and says he needs to be more selfish with his own time.',
  'Every session compares the time you planned with the time you spent, without scolding you for the gap.'),
 ('Nathan Thongpasith', 'UC Riverside graduate · Laotian', 'lime', None,
  'He tells the time from a clock and from the sun coming through his window. He only loses track when something takes all his attention. He wants reminders that are not obnoxious.',
  'The sundial sits at the centre of the sky, and the session bar stays quiet at the bottom of the screen.'),
 ('Jonathan Ung', 'San José State undergraduate · Chinese/Cantonese', 'peri',
  '“I’m always torn between American style rush to the future, and Chinese/Buddhist style ‘time is not all about you’.”',
  'Time is valuable to him, but something you should learn to spend when you can.',
  'The opening line “…of today is still yours”, and the tagline “If not now, when?”'),
 ('Anthony Nguyen', 'UC Santa Barbara graduate · Vietnamese', 'teal', None,
  'Time goes fastest when he is with friends. He wants time to be always visible but never a nuisance. His girlfriend taught him to schedule tasks, and it improved his life.',
  'While you work, the timer is always in view, small and calm.'),
 ('Connor Kuang', 'Semi-pro table tennis player · Chinese/Cantonese', 'rose', None,
  'He writes his plans in a planner and checks his watch. Games pull him in so far that he is sometimes late to practice.',
  'A session is something you start on purpose, with an end you chose beforehand.'),
]
def person(i, p):
    name, meta, col, quote, body, app = p
    q = '<p class="quote">%s</p>' % quote if quote else ''
    return '<article class="slab person c-%s rv"><div class="ph">%s<div><h3>%s</h3><p class="meta">%s</p></div></div>%s<p>%s</p><p class="stub"><b>In the app</b>%s</p></article>' % (col, mini(i + 3, 4 + i % 2), name, meta, q, body, app)

asked = ['How do you see time in your own life?', 'How do you keep track of time during the day?', 'When was the last time you lost track of time? What were you doing?', 'What would make it easier to manage your time?', 'How has your culture shaped the way you think about time?', 'Did your family help shape how you handle time?']

ICON = {
 'rocket': '<path d="M32 8c5 6 7 13 7 20v10H25V28c0-7 2-14 7-20z"/><path d="M25 34l-7 8h7M39 34l7 8h-7M28 42l4 10 4-10"/><path d="M12 14v6M52 20v6M10 30v6M54 34v6"/>',
 'cycle': '<path d="M50 32a18 18 0 0 1-31 12.5M14 32a18 18 0 0 1 31-12.5"/><path d="M45 12v8h-8M19 52v-8h8"/><circle cx="32" cy="32" r="6"/><path d="M32 26a6 6 0 0 0 0 12z" fill="currentColor"/>',
 'kairos': '<path d="M14 10h20M14 54h20M17 10c0 12 14 14 14 22S17 42 17 54M31 10c0 12-14 14-14 22s14 10 14 22"/><path d="%s" fill="currentColor" stroke="none"/>' % st(47, 22, 11, 1.8),
 'sundial': '<path d="M8 46h48M12 46a20 20 0 0 1 40 0"/><path d="M32 46V22l13 24"/><path d="M32 46l-15 7"/><circle cx="50" cy="13" r="4"/><path d="M50 4v2M50 20v2M41 13h2M57 13h2"/>',
 'compass': '<circle cx="32" cy="32" r="23"/><path d="M32 5v6M32 53v6M5 32h6M53 32h6M13 13l4 4M47 47l4 4M51 13l-4 4M17 47l-4 4"/><path d="%s" fill="currentColor" stroke="none"/>' % st(32, 32, 13, 2),
}
examples = [
 ('rocket', 'lime', 'Laos', 'Festivals mark the year', 'In Lao culture, seasonal festivals are a way to indicate passing time. They launch bamboo rockets to ask the sky to rain, farmers plant rice at a certain time, and another festival celebrates that the rain has helped the crops grow.', None, 'Progress is something you can see growing, not a number.'),
 ('cycle', 'rose', 'China', 'Time as a cycle', 'One thing they think about is the patterns that repeat, like day turning into night and the seasons returning each year. These patterns are compared to human life, describing birth and death as parts of a cycle that continues across generations.', ('https://www.slideshare.net/slideshow/how-do-chinese-people-think-of-time/64131340', 'How do Chinese people think of time'), 'The sky turns with the day, and finished goals stay in it.'),
 ('kairos', 'peri', 'Greece', 'Chronos and kairos', 'The ancient Greeks had two separate words for time. Chronos refers to clock time measured in seconds, minutes, hours and years. Kairos is very different: it measures moments, such as the perfect opportunity, the “perfect moment”.', ('https://thewhippet.org/kairos/', 'The Whippet: Chronos vs Kairos'), 'The timer is chronos. “If not now, when?” is kairos.'),
 ('sundial', 'gold', 'Egypt and Greece', 'Time from the sun', 'Using the position of the sun, ancient civilizations were able to measure the time. The sundial tracked time through the sun and its shadow.', ('https://www.davidharber.com/sundial-history', 'David Harber: sundial history'), 'The sundial you open the app to, which you can turn by hand.'),
 ('compass', 'teal', 'Polynesia', 'Steering by the stars', 'Polynesians were exposed to the pattern of the stars when they were younger, which led them to navigate their boats using the sky. They used the constellations and stars to guide them through the ocean. Depending on the time of year, different stars would be visible and they would rise and set in different places, which further affected their navigation.', ('https://nightskytourist.com/ancient-wayfinding/', 'Night Sky Tourist: ancient wayfinding'), 'Each goal is a constellation, and the goal itself is the star you steer by: the lodestar.'),
]
def example(i, x):
    ic, col, place, title, body, src, app = x
    s = '<p class="src"><a href="%s">%s</a></p>' % src if src else ''
    return '<article class="arch c-%s rv"><div class="dome"><svg viewBox="0 0 64 64" aria-hidden="true">%s</svg><span class="n">%d</span></div><div class="ab"><p class="place">%s</p><h3>%s</h3><p>%s</p>%s<p class="stub"><b>In the app</b>%s</p></div></article>' % (col, ICON[ic], i + 1, place, title, body, s, app)

P0 = 'Create an interface that shows me what the end goal is, when we are going to start to achieve this purpose. Users log how long they expect an activity to take and how long it actually takes, then use their average time to plan the next session.'
steps = [
 ('The first prompt: a goal board drawn like a kid would', [P0, '<b>What does it look like?</b> It’s a grid background with a stick figure writing the user’s goals down and drawing them out. Colour scheme we will worry about later.', '<b>How should it feel?</b> It should feel like when you were younger, drawing your goals out as a kid with a crayon and pencil. It should give a nostalgic vibe while also feeling organized.'], 'This gave me versions 1 to 7: the paper board, the crayon goal, the climb, the night board, the goal wall, Launch and the goal board app.'),
 ('The second prompt: a celestial clock', [P0, '<b>What does it look like?</b> The aesthetic right now is a clock that you can move up, down and side to side very smoothly, and that you can spin. The clock will show the current time. It should feel like a celestial clock or being, and when you zoom all the way in, that’s when you can start implementing your goals.', '<b>How should it feel?</b> It should feel like you are looking at the constellations, and each star or constellation is the goal you are trying to achieve.'], 'This gave me versions 8 to 13: the golden clock, the hourglass, the sundial and the coloured constellations that became Lodestar.'),
 ('Refining by saying what was wrong', None, 'After the two main prompts I improved it with short notes on what I saw: finished goals got their own sky, a new step grows in as a star, the type changed to a Greek typeface, and it got the name Lodestar.'),
]
def step(i, x):
    t, pr, ch = x
    p = '<div class="prompt"><span>My prompt</span>%s</div><p class="chg"><b>What came out</b>%s</p>' % (''.join('<p>%s</p>' % q for q in pr), ch) if pr else '<p>%s</p>' % ch
    return '<li class="rv"><svg class="node" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg><div class="slab"><p class="sn">%02d</p><h3>%s</h3>%s</div></li>' % (st(12, 12, 11, 2), i + 1, t, p)

shots = [('home.jpg', 'The sky with the sundial and three goal constellations.', 'The sky', 'The sundial, and your goals as constellations.'),
         ('goal.jpg', 'A goal opened, with its steps listed beside its constellation.', 'A goal', 'Every step is a star that fills as you give it time.'),
         ('begin.jpg', 'The panel for starting a session: pick a goal, a step, and how long.', 'Starting a session', 'Which goal, which step, how long.'),
         ('session.jpg', 'A session running, with a small timer bar at the bottom of the sky.', 'Working', 'A quiet bar keeps the time you planned in view.')]
explore = [('icon-sketch-1.jpg', 'Sketch 1', 'A star caught in orbit rings, with a trail.'), ('icon-sketch-3.jpg', 'Sketch 2', 'Light streaking from a circle to a star.'), ('icon-sketch-2.jpg', 'Sketch 3', 'A star on a clock face, with two small stars and a moon.'), ('icon-256.png', 'Final', 'Sketch 3, redrawn in the app’s colours.')]
flow = [
 ('Open Lodestar', 'The sundial shows how much of today is still yours. Press Enter your sky.', 'The opening screen with the sundial and the Enter your sky button.'),
 ('See how it works', 'A short guide explains goals, sessions and stars. Press Add my first goal.', 'A guide panel titled Your goals, as stars in the sky.'),
 ('Add a goal and its steps', 'Name the goal, say why it matters, and list the steps to get there.', 'The Add a goal panel filled in with Learn the cello and three steps.'),
 ('It becomes a constellation', 'The goal appears in the sky. Each step is a star, and the goal is the brightest one.', 'The new constellation in the sky beside its goal panel listing three steps.'),
 ('Add a step, and a star grows', 'Type a new step in the goal panel. A thread grows out and a new star lights.', 'The constellation with a fourth step, Find a teacher, added.'),
 ('Start a session', 'Pick the goal, pick the step you will work on, and choose how long to give it.', 'The Start a session panel with a step chosen and 25 minutes set.'),
 ('Work while it counts', 'A quiet bar keeps the time and the plan in view. Press I’m done when you stop.', 'The sky during a session, with the timer bar reading 19 minutes.'),
 ('See planned beside spent', 'Lodestar shows the time you planned next to the time you really spent.', 'A card titled Nice work comparing 25 minutes planned with 19 minutes spent.'),
 ('The time is logged', 'The minutes are saved on that step, and its star begins to fill.', 'The goal panel showing 19 minutes logged on the step Learn the scales.'),
]
flow2 = [
 ('b1', 'Say you reached the step', 'When you stop a session, tick the box if that step is finished, then save.', 'The result card with the box ticked: Yes, Edit the cut is reached.'),
 ('b2', 'Its star turns gold', 'The step is marked done in the goal panel and its star lights up gold in the sky.', 'The goal panel showing three steps done in gold, with a note that a new star is lit.'),
 ('b3', 'Mark the whole goal reached', 'At the bottom of the goal panel, press I reached this goal.', 'The bottom of the goal panel with the button I reached this goal.'),
 ('b4', 'Celebrate', 'Lodestar shows how many days it took and how much real work went in.', 'A card reading Goal reached: Finish my first short film.'),
 ('b5', 'It rests in the reached sky', 'Finished goals move to their own sky, so the main sky only shows what is ahead.', 'A sky titled Reached goals with two finished constellations.'),
]
flow3 = [
 ('c1', 'Pause and resume', 'Pause the timer if you step away. The bar tells you when you pass the time you planned.', 'A session paused at 34 minutes with a Resume button.'),
 ('c2', 'Log a session you did earlier', 'Forgot to start the timer? Add what you did, the time you planned and the time you spent.', 'A form for adding an earlier session: Easy run by the river, 30 planned, 42 spent.'),
 ('c3', 'See your averages', 'Each kind of work shows planned beside spent, and what to plan next time.', 'A sessions table and averages with bars for planned and spent time.'),
 ('c4', 'Explore the sky', 'Drag to move, zoom in and out, or turn the sundial by hand.', 'The sky with two constellations and the zoom and turn buttons.'),
 ('c5', 'Tap for a shooting star', 'Tap any empty part of the sky and a shooting star crosses it.', 'A shooting star crossing the sky below a constellation.'),
 ('c6', 'Remove a goal', 'Remove a goal and its log from the bottom of its panel. Lodestar asks first.', 'The goal panel asking: Remove it and its log? with Yes, remove it and Keep it.'),
]
def flowlist(items, img):
    return '<ol class="flow">%s</ol>' % ''.join('<li class="rv"><figure><img src="assets/flow/%s.jpg" alt="%s" loading="lazy" width="1040" height="699"></figure><p class="fn">%s<span>%d</span></p><h3>%s</h3><p>%s</p></li>' % (img(i, x), x[-1], STAR, i + 1, x[-3], x[-2]) for i, x in enumerate(items))
iters = [
 ('A paper goal board', 'One big goal drawn on paper, a log for sessions, and a plan for the next one. Guess the time first, then see how long it really took.', 'A hand-drawn style page with a stick figure holding a sign that says My big goal, above a session log.'),
 ('Drawn in crayon', 'I wanted a nostalgic, kid-drawing feel. You type the goal and it is written out in crayon, with doodles around the page.', 'A paper page titled If not now, when? with a crayon My big goal card.'),
 ('The climb', 'The goal became a mountain, with checkpoints on the trail up to a flag at the summit.', 'A cartoon mountain with a winding trail of checkpoints leading to a summit flag.'),
 ('The board at night', 'The same board after dark, with planets, rockets and stars doodled around it.', 'The goal board on a dark blue page with chalk doodles of planets and rockets.'),
 ('The goal wall', 'A cork board of sticky notes, so I could keep several big goals in view at once.', 'A cork board titled My big goals with four sticky notes, each a goal with its steps.'),
 ('Launch', 'Each goal became a planet to fly to, with a mission control screen.', 'A dark screen titled Mission control with four planets, one for each goal.'),
 ('One goal board app', 'The wall and the planner joined into one app, with every goal and its time on one page.', 'A page of sticky-note goals with a weekly total of time worked.'),
 ('The celestial clock', 'A new direction: goals as constellations around a golden clock in a night sky.', 'A night sky with a golden clock in the middle and goals as small constellations around it.'),
 ('A clock you can turn', 'The clock became a 3D object, with an hourglass inside showing how much of today is left.', 'A 3D clock face with an hourglass across it, surrounded by constellations.'),
 ('The sundial', 'The clock turned into a sundial, with turning rings inside and rays of light around it.', 'A purple sundial with rays of light, with constellations around it.'),
 ('Easier to understand', 'A How it works guide and plainer labels, so someone opening it for the first time knows what to do.', 'The sundial sky with a How it works button and labels such as New goal and Start a session.'),
 ('A colour for every goal', 'Each constellation got its own colour and glow, and gold was kept for goals that are finished.', 'The sky with constellations glowing in green, pink, orange and blue around the sundial.'),
 ('Lodestar today', 'A name, a Greek typeface, a sky for reached goals, and steps that grow in as new stars.', 'The current app: the Lodestar title, the sundial, and three coloured constellations.'),
]
rail = [('top', 'Lodestar'), ('question', 'The question'), ('research', 'Research'), ('ideas', 'Ideas'), ('process', 'Process'), ('app', 'The app'), ('reflection', 'Reflection')]
rx = [22, 40, 16, 42, 20, 38, 24]
rpts = [(rx[i], 16 + i * 56) for i in range(7)]

CSS = open('/home/claude/site/site.css').read()
JS = open('/home/claude/site/site.js').read()

H = []
H.append('''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lodestar: turn your goals into constellations</title>
<meta name="description" content="Lodestar is a goal app built from research on how cultures understand time. DES 112 final project by Justin Soungpanya.">
<link rel="icon" href="assets/icon-256.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700&family=GFS+Neohellenic:ital,wght@0,400;0,700;1,400;1,700&display=swap" rel="stylesheet">
<script>document.documentElement.className = 'js';</script>
<style>
%s
</style>
</head>
<body>
<canvas id="sky" aria-hidden="true"></canvas>
<a class="skip" href="#question">Skip to the project</a>
<header class="bar">
<div class="wrap">
<a class="name" href="#top"><img src="assets/icon-256.png" alt="" width="34" height="34">Lodestar</a>
<nav aria-label="Sections"><a href="#question">Question</a><a href="#research">Research</a><a href="#ideas">Ideas</a><a href="#process">Process</a><a href="#app">The app</a><a href="#reflection">Reflection</a></nav>
<a class="go sm" href="app/">Live demo</a>
</div>
<div class="prog" aria-hidden="true"><i></i>%s</div>
</header>
''' % (CSS, STAR))

H.append('<nav class="rail" aria-label="Sections, as a constellation"><svg viewBox="0 0 60 368" aria-hidden="true"><path d="M%s"/></svg>%s</nav>' % (' L'.join('%d %d' % p for p in rpts), ''.join('<a href="#%s" data-sec="%s" style="left:%dpx;top:%dpx">%s<span>%s</span></a>' % (k, k, x, y, STAR, t) for (k, t), (x, y) in zip(rail, rpts))))

H.append('''<main>
<section class="hero" id="top">
<div class="wrap hero-grid">
<div class="hero-copy">
<p class="who">Justin Soungpanya <i>·</i> DES 112 <i>·</i> UC Davis <i>·</i> Fall 2026</p>
<h1><img class="wm" src="assets/wordmark-plain.svg" alt="Lodestar" width="700" height="190"></h1>
<p class="motto">If not now, when?</p>
<p class="pitch">Lodestar turns your goals into constellations and shows you where your time really goes.</p>
<div class="cta"><a class="go" href="app/">%s Open the live demo</a><a class="go ghost" href="%s">GitHub repo</a></div>
<p class="today"><b id="pct">Some</b> of today is still yours.</p>
</div>
<div class="hero-art">
<img class="dial" src="assets/dial.jpg" alt="The sundial at the centre of Lodestar: a ring of Roman numerals around turning rings, glowing against a night sky." width="1100" height="1100">
<img class="ic" src="assets/icon-256.png" alt="Lodestar app icon: a clock face with one big star at its centre." width="128" height="128">
<span class="tw t1">%s</span><span class="tw t2">%s</span><span class="tw t3">%s</span>
</div>
</div>
<a class="down" href="#question">Start with the question<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M6 13l6 6 6-6"/></svg></a>
</section>
''' % (STAR, REPO, STAR, STAR, STAR))

H.append('''<section id="question">
<div class="wrap">
%s
<div class="duo">
<div class="slab chronos rv">
<p class="tag">Chronos</p>
<p class="big clock" id="clock" aria-hidden="true">00:00:00</p>
<h3>Time you count</h3>
<p>Seconds, minutes, hours. Everyone I interviewed reads this off a phone, a watch or a planner, and still feels it slip away.</p>
</div>
<div class="join" aria-hidden="true">%s</div>
<div class="slab kairos rv">
<p class="tag">Kairos</p>
<p class="big when">If not now, when?</p>
<h3>The right moment</h3>
<p>The Greeks kept a second word for the moment worth acting in. Most time apps only handle the first kind. Lodestar tries to hold both.</p>
</div>
</div>
<div class="who-for rv">
<p class="eyebrow sm">Who it is for</p>
<p class="lead">Students and people early in their careers who have real goals, plan their time in good faith, and then lose track of it. Everyone I interviewed was in that group.</p>
</div>
</div>
</section>
''' % (head('01', 'The question', 'How do people understand time, and what do they do with it?', 'Every culture has its own way of reading time: by the sun, by the stars, by the seasons coming round again.'), STAR))

H.append('<section id="research"><div class="wrap">%s' % head('02', 'Research', 'Six conversations about time', 'I interviewed six people from Chinese, Vietnamese and Laotian backgrounds. Each card ends with the part of the app their answers shaped.'))
H.append('<div class="asked rv"><p class="eyebrow sm">What I asked</p><ol>%s</ol></div>' % ''.join('<li><span>%d</span>%s</li>' % (i + 1, q) for i, q in enumerate(asked)))
H.append('<div class="people">%s</div>' % ''.join(person(i, p) for i, p in enumerate(people)))
H.append('<div class="subh rv"><h3>Five examples of cultural time</h3><p>What I found when I looked at how other cultures tell, mark and use time.</p></div>')
H.append('<div class="arches">%s</div>' % ''.join(example(i, x) for i, x in enumerate(examples)))
apts = [(22, 164), (112, 120), (198, 146), (288, 86), (374, 114), (458, 62)]
ad = 'M' + ' L'.join('%d %d' % q for q in apts)
H.append('<a class="arena rv" href="%s"><span class="atext"><span class="tag">Are.na</span><strong>The images behind the research</strong><span class="asub">Everything I collected on cultural time lives on my Are.na board. Follow the stars to see it.</span></span><span class="aright"><svg class="acon" viewBox="0 0 560 200" aria-hidden="true"><path class="th" d="%s"/><path class="th lit" pathLength="100" d="%s"/>%s<path class="big" d="%s"/><path class="st c1" d="%s"/><path class="st c2" d="%s"/></svg><span class="go">Open my Are.na board<svg class="ar" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></span></a></div></section>' % (ARENA, ad, ad, ''.join('<path class="st" style="animation-delay:-%.1fs" d="%s"/>' % (k * .7, st(x, y, 8)) for k, (x, y) in enumerate(apts[:-1])), st(458, 62, 46, 6.5), st(520, 26, 9), st(528, 112, 6)))

sketches = [
 ('Habit ring', 'Cycles that return', 'sketch-1.jpg', 1005, 1077, 'Hand-drawn sketch titled Habit ring: a ring with habits such as sleep, workout, cook and finish homework placed around it, a beam marking the current time, and a moon and a sun inside.'),
 ('Moon clock', 'Moon phases', 'sketch-2.jpg', 925, 1396, 'Hand-drawn sketch titled Moon clock: eight phases of the moon arranged in a circle around a centre moon, like the numbers on a clock, with the time 9:35 pm written below.'),
 ('Rocket goals', 'Laos · rocket festival', 'sketch-3.jpg', 1058, 1299, 'Hand-drawn sketch of a rocket rising through rain from a flag marked Start toward flags marked Goal 1 and Goal 2.'),
 ('Celestial goals', 'Polynesia · steering by stars', 'sketch-4.jpg', 1060, 1392, 'Hand-drawn sketch of the chosen idea: a spinning clock, a line of stars labelled celestial goals rising to one circled star, a goals panel with a Log button, and a timer bar.'),
 ('Two kinds of time', 'Greece · chronos and kairos', 'sketch-5.jpg', 1067, 1319, 'Hand-drawn sketch titled Two kinds of time: an hourglass between a chronos clock and a kairos clock, above two buttons, Tell time and Log the moment.'),
]
CHOSEN = 3
DESC = {
 4: 'This sketch came from the ancient Greeks, who had two words for time, chronos and kairos. The chronos clock on the left tells the regular time, and the kairos clock on the right is for the moments that matter. The clocks circle around the hourglass in the middle, which connects them, because both kinds of time run out. With the two options you can see what time it is as well as log the time something important happened, with a photo or message.',
 2: 'This sketch came from the rocket festival in Laos, where rockets are launched to ask the sky for rain. The rocket starts at the bottom and each goal is a flag it passes on the way up. The more time I put into a goal, the higher the rocket goes. When you are close to achieving your goal it begins to sprinkle and then to rain, showing that the gods have given you rain for the crops, and when you achieve a goal the crops begin to grow.',
 1: 'The moon clock is the idea of telling time by the moon phases rather than a traditional clock. It could use multiple moon phases, or just one moon that changes with the phase, to tell time. Users are able to learn about what occurs spiritually during the moon phases and learn more about what they indicate. As a plus, users can look into the sky to get a sense of what time it is.',
 0: 'The habit ring is the idea of how time is a cycle and on repeat. It starts from when you get up and goes to when you go to sleep. It keeps going, and throughout the circle are your habits that are recorded to show how your daily and nightly routine is. A beam of light will travel around and hover over those habits, and if habits are missed it’s okay because the ring will come again the next day.',
}
def sketch(i, x):
    t, frm, f, w, h, alt = x
    body = '<p>%s</p>' % DESC[i] if DESC.get(i) else '<p class="ph">[My four sentences about this sketch.]</p>'
    fig = '<figure class="sk hand"><img src="assets/sketches/%s" alt="%s" width="%d" height="%d" loading="lazy"></figure>' % (f, alt, w, h)
    if i == CHOSEN:
        return '<article class="sketch chosen rv"><p class="badge">%s Chosen</p>%s<div class="stx"><p class="sn">%02d</p><h3>%s</h3><p class="from">%s</p><p>My goal was to create a product that can show progress. From my interviews there was an issue with not being able to realize how much time is spent on something, like when Quan planned to leave at 11:30 and stayed until 12:30. This led me to sketch a product that keeps track of your goals, with a spinning clock, a list of goals and a timer. I wanted to reference reaching for the stars, so each goal is a star and the constellation is the stepping stones that get you there.</p></div><p class="why"><b>Why this one</b>I chose this sketch because I feel like users are more open to using apps or products that have a familiar feeling. Many people use a goal tracking app, and while that is one of its features, I also wanted to implement the point of tracking how time was spent during their activity.</p></article>' % (STAR, fig, i + 1, t, frm)
    return '<article class="sketch rv">%s<p class="sn">%02d</p><h3>%s</h3><p class="from">%s</p>%s</article>' % (fig, i + 1, t, frm, body)
H.append('<section id="ideas"><div class="wrap">%s' % head('03', 'Ideas', 'Five sketches, one chosen', 'Five ways the research could become an interface, drawn by hand.'))
order = [CHOSEN] + [k for k in range(5) if k != CHOSEN]
H.append('<div class="sketches">%s</div></div></section>' % ''.join(sketch(k, sketches[k]) for k in order))

H.append('<section id="process"><div class="wrap">%s' % head('04', 'Process', 'Designing by writing', 'I built Lodestar by describing what I wanted, looking at what came back, and saying what was wrong with it.'))
H.append('<div class="subh rv" style="margin-top:0"><h3>Thirteen versions</h3><p>From a paper goal board to a sky of constellations.</p></div>')
H.append('<ol class="flow iters">%s</ol>' % ''.join('<li class="rv"><figure><img src="assets/iter/%02d.jpg" alt="%s" loading="lazy" width="1040" height="693"></figure><p class="fn">%s<span>%d</span></p><h3>%s</h3><p>%s</p></li>' % (i + 1, alt, STAR, i + 1, t, d) for i, (t, d, alt) in enumerate(iters)))
H.append('<div class="subh rv"><h3>The two prompts behind it</h3></div>')
H.append('<ol class="tl">%s</ol>' % ''.join(step(i, x) for i, x in enumerate(steps)))
H.append('</div></section>')

H.append('''<section id="app"><div class="wrap">
%s
<div class="screen rv"><video controls playsinline preload="metadata" poster="assets/demo-poster.jpg" src="assets/demo.mp4" aria-label="Screen recording of Lodestar: adding a goal, adding a step, running a session and finishing the goal"></video></div>
<div class="cta mid rv"><a class="go" href="app/">%s Open the live demo</a><a class="go ghost" href="%s">GitHub repo</a></div>
<div class="subh rv"><h3>User flows</h3><p>Everything you can do in Lodestar, step by step.</p></div>
<h4 class="fh rv"><span>Flow 1</span>From opening the app to a logged session</h4>
%s
<h4 class="fh rv"><span>Flow 2</span>Finishing a step, then the whole goal</h4>
%s
<h4 class="fh rv"><span>Flow 3</span>More you can do</h4>
%s
<div class="subh rv"><h3>Identity</h3><p>A name, a wordmark and an icon that belong to the research.</p></div>
<div class="ident">
<div class="wmbox rv"><img src="assets/wordmark.svg" alt="The Lodestar wordmark, with a small star inside the letter O, above the line: If not now, when?" width="760" height="250" loading="lazy"></div>
<div class="phone rv" aria-label="The Lodestar icon as it would sit on a phone home screen"><i></i><i></i><i></i><i></i><i></i><span><img src="assets/icon-256.png" alt="" width="256" height="256" loading="lazy"><em>Lodestar</em></span><i></i><i></i></div>
<div class="idtext rv">
<p><b>Name.</b> A lodestar is a star you steer by. It comes from the Polynesian navigators in my research: the goal is the star, and the steps are how you get there.</p>
<p><b>Wordmark.</b> Decorative capitals that feel carved, like the numerals on a sundial, with a four-point star set inside the O.</p>
<p><b>Icon.</b> A clock face with one big star at its centre, two small stars and a crescent moon. I sketched it by hand, and Claude redrew it in the app’s colours.</p>
</div>
</div>
<div class="subh rv"><h3>Explorations</h3></div>
<div class="explore">%s</div>
<p class="whyicon rv"><b>Why this one</b>I chose this icon as I felt it most represented the product as a whole. It’s a clock that uses stars and constellations, what more would I need?</p>
</div></section>
''' % (head('05', 'The app', 'One complete flow', 'Add a goal, give it a step, run a session, and see the time you planned beside the time you spent.'), STAR, REPO,
       flowlist(flow, lambda i, x: 'step-%d' % (i + 1)), flowlist(flow2, lambda i, x: x[0]), flowlist(flow3, lambda i, x: x[0]),
       ''.join('<figure class="rv%s"><img src="assets/%s" alt="Icon exploration: %s. %s" loading="lazy" width="600" height="600"><figcaption><b>%s</b>%s</figcaption></figure>' % (' final' if n == 'Final' else '', f, n, c, n, c) for f, n, c in explore)))

H.append('''<section id="reflection"><div class="wrap">
%s
<div class="three">
<div class="slab c-teal rv"><p class="tag">What worked</p><p>What I feel like worked during my process was getting my initial references across to Claude. I provided Claude with references from my Are.na board and it created a product that was a combination of whatever I sent it.</p></div>
<div class="slab c-rose rv"><p class="tag">What did not</p><p>What I feel like didn’t work as much was when I would give it commands that didn’t have much of a prompt. I wouldn’t get as much progress as I would if I clearly stated what I wanted, rather than having it do what it wanted.</p></div>
<div class="slab c-lime rv"><p class="tag">What I would do next</p><p>What I would do next is get feedback from other users. Throughout the process of creating the project I would ask Claude at times to let me know if something was off, when I should have realized nothing is better than real human feedback.</p></div>
</div>
<div class="two">
<div class="rv"><h3>How I used AI</h3><p>I designed Lodestar by writing prompts to Claude. Claude wrote the code for the app, drew the wordmark and redrew the icon from my hand sketch, looked up sources for three of my cultural examples, and built this website from my research. The interviews, the choice of examples, the direction of the design and the decisions about what to keep were mine.</p></div>
<div class="rv"><h3>Links and credits</h3><p class="links"><a href="app/">Live demo</a><a href="%s">GitHub repo</a><a href="%s">Are.na board</a></p><p>Thank you to Kirsten Nalangan, Quan Nguyen, Connor Kuang, Nathan Thongpasith, Jonathan Ung and Anthony Nguyen for their time. Typefaces: GFS Neohellenic and Cinzel Decorative, from Google Fonts.</p></div>
</div>
</div></section>
</main>
<dialog class="zoom" aria-label="Larger image"><button type="button" class="zx" aria-label="Close the larger image"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><img alt=""><p class="zc"></p></dialog>
<footer><div class="wrap"><img src="assets/wordmark-plain.svg" alt="" width="700" height="190" loading="lazy"><p class="motto">If not now, when?</p><p class="fine">Lodestar · Justin Soungpanya · DES 112, UC Davis · Fall 2026</p></div></footer>
<script>
%s
</script>
</body>
</html>
''' % (head('06', 'Reflection and credits', 'What worked, what did not'), REPO, ARENA, JS))
open(OUT, 'w').write('\n'.join(H))
print('wrote', OUT, sum(len(x) for x in H))
