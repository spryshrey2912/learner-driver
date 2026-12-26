// The upgrade tree as data: what every upgrade is called, where it stands, what it needs and what it does. No DOM, and no other file is needed.
// One line for each upgrade: id | name | parent | row | column | levels | effect amount | where its levels lie in price. A choice has two effects: "First: effect amount / Second: effect amount".
// The row decides the licence that opens it and, together with the last part, the price. Effects marked * are built into the engine.
(function (root) {
'use strict';
const T = { I: `
tickets|Ticket price||0|0|0|*
crowd|Crowd||0|2|0|*
land|More land|tickets|1|0|11|*|1.05 1.75 2.4 3.1 3.9 4.7 5.6 6.6 7.7 8.9 10.2
cars|More cars|tickets|1|1|12|*|1.05 1.8 2.6 3.4 4.2 5 5.9 6.8 7.8 8.8 9.8 10.8
snack|Snack bar|crowd|1|2|3|fans .5
flyer|Flyers|crowd|1|3|3|cheer 1
bargain|Bulk order|land|2|0|4|cutplot .05
sponsor|First sponsor|cars|2|1|3|pay .25
bus|Fan bus|snack|2|2|3|fans .5
tips|Tip jar|flyer|2|3|3|goal .5
print|Print shop|bargain|3|0|4|cuttick .04
clock|Fast clock|sponsor|3|1|6|*|3.1 4.6 6.1 7.6 9.1 10.6
merch|Fan shop|bus|3|2|3|fans .75
stall|Balloon stall|tips|3|3|3|ball .5
lease|Long lease|print|4|0|4|cutplot .05
radio|Radio show|clock|4|1|3|pay .3
season|Season tickets|merch|4|2|3|streak .02
bank|Savings bank|lease|5|0|3|away .05
tv|TV deal|radio|5|1|3|pay .35
choir|Fan choir|season|5|2|3|fans 1
raffle|Raffle|stall|5|3|3|ball .5
factory|Ticket factory|bank|6|0|4|cuttick .04
laps|Endurance|tv|6|1|3|*|6.3 8.3 10.3
hotel|Hotel|choir|6|2|1|Suites: fans 3 / Long stays: awayh 4
shelf|Trophy shelf|raffle|6|3|3|tro .01
stocks|Stock market|factory|7|0|3|pay .4
tour|World tour|laps|7|1|3|world .15
arena|Arena|hotel|7|2|4|fans 1
market|Night market|stocks|8|0|3|away .05
league|Own league|tour|8|1|3|pay .5
anthem|Anthem|arena|8|2|4|fans 1
hall|Hall of fame|shelf|8|3|3|tro .01
mint|The mint|market|9|0|4|cuttick .05
airline|Airline|league|9|1|3|world .2
dome|Dome|anthem|9|2|4|fans 1.5
office|Moon office|mint|10|0|4|cutplot .06
empire|Empire|airline|10|1|4|pay .75
legend|Living legend|dome|10|2|4|fans 2
machine|Time machine|office|11|0|3|speed .1
galinc|Galaxy Inc.|empire|11|1|5|pay 1`,
D: `
teach|Teacher||0|0|1|*
notes|Notebook||0|2|3|idea .2
hard|Hard spot|teach|1|0|1|*
skill|Skill slot|teach|1|1|5|*|1 2.3 4.3 6.3 8.3
gloves|Driving gloves|notes|1|2|3|wheel .5
memo2|Good memory|notes|1|3|3|study 20
nerve|Nerve|hard|2|0|1|*
coach|Coaching|skill|2|1|4|*|2 3.5 5 7
evening|Evening class|gloves|2|2|2|sims 1
replay|Replay room|memo2|2|3|3|idea .2
rewind|Rewind|nerve|3|0|1|*
showoff|Show-off|coach|3|1|3|skill .3
mates|Team mates|evening|3|2|3|vets 1
textbook|Textbook|replay|3|3|3|idea .25
chance|Second chance|rewind|4|0|3|retry 1
family|Family book|showoff|4|1|1|*
calm|Calm nerves|mates|4|2|2|exam 1
seat|Racing seat|textbook|4|3|3|wheel .5
home|Homework|chance|5|0|1|*
breed|Breeding|family|5|1|1|*
grades|Good grades|calm|5|2|3|lic .01
partner|Lab partner|seat|5|3|3|cutpart .04
pep|Pep talk|home|6|0|3|points 1
style|House style|breed|6|1|1|Artist: skill 1 / Scholar: idea .6
night2|Night class|grades|6|2|2|sims 1
quiz|Quiz night|partner|6|3|3|idea .3
nine|Nine lives|pep|7|0|3|retry 1
stunt|Stunt school|style|7|1|3|skill .4
honours|Honours|night2|7|2|3|lic .01
prof|Professor|quiz|7|3|3|study 20
mentor|Mentors|nine|8|0|2|vets 1
filmsch|Film school|stunt|8|1|3|skill .5
uni|University|honours|8|2|3|idea .4
grant|Research grant|prof|8|3|3|cutpart .04
genius|Genius|filmsch|9|1|1|Daredevil: vmax .05 / Thinker: idea 1
dream|Dream driving|uni|9|2|2|sims 2
alloy|New alloys|grant|9|3|3|matter .05
sign|Signature move|genius|10|1|4|skill .75
master|Master class|dream|10|2|3|lic .02
hive|Hive mind|master|11|2|5|idea .5
nobel|Grand prize|alloy|11|3|3|matter .05`,
R: `
twist|Twisty roads||0|1|8|*|.55 1.7 2.9 4.1 5.4 6.8 8.2 9.8
cards|Postcards||0|2|3|view 1
tarmac|Fresh tarmac|twist|1|0|3|grip .03
cones|Practice cones|twist|1|1|3|hard .02
lookout|Lookout|cards|1|2|3|view 1
umbrella|Umbrellas|tarmac|2|0|3|haz .1
softwall|Soft walls|cones|2|1|3|fin .15
paintb|Painted bridges|lookout|2|2|3|view 2
atlas|Road atlas|lookout|2|3|3|streak .02
slots|Recipe slot|umbrella|3|0|5|*|3 5.2 7.2 8.8 10.4
drains|Drains|softwall|3|1|3|slip .05
cable|Cable car|paintb|3|2|3|view 2
toll|Toll booth|atlas|3|3|3|gate .3
wall|The wall|slots|4|0|1|*
gritter|Gritter|drains|4|1|3|slip .05
banked|Banked bends|cable|4|2|3|grip .03
reroll|New road|wall|5|0|1|*
lights|Street lights|gritter|5|1|3|night 8
scenic|Scenic route|banked|5|2|3|hard .03
mile|Milestones|toll|5|3|3|fin .2
luck3|Hat-trick|reroll|6|0|1|*
windb|Windbreaks|lights|6|1|3|steady .06
tunnel|Tunnels|scenic|6|2|3|view 3
dare|Pressure|luck3|7|0|1|*
storm|Storm chasers|windb|7|1|3|haz .15
archi|Architect|tunnel|7|2|1|Wild roads: hard .1 / Grand views: view 10
detour|Detours|mile|7|3|3|streak .03
length|Road length|dare|8|0|1|*
asphalt|Race asphalt|storm|8|1|3|grip .03
fest|Road festival|archi|8|2|3|haz .15
chaos|Chaos theory|length|9|0|3|haz .2
sky|Sky road|fest|9|2|3|view 5
record|Record books|detour|9|3|3|fin .3
expert|Experts only|asphalt|10|1|3|haz .25
wonder|World wonder|sky|10|2|3|hard .04
endless|Endless road|expert|11|1|4|hard .05
orbital|Orbital road|wonder|11|2|4|view 10`,
S: `
stand|Grandstand||0|1|1|*|.75
clap|Clappers||0|3|3|fill .15
gates|Golden gates|stand|1|0|3|gate .25
seats|Better seats|stand|1|1|3|stand .3
frenzy|Frenzy|stand|1|2|1|*|1.5
turn|Turnstiles|gates|2|0|3|gate .3
ring|Ring|seats|2|1|1|*
hype|Hype|frenzy|2|2|3|fpay .25
drums|Drums|clap|2|3|3|cheer 1
company|Good company|turn|3|0|3|pair .3
shiny|Polished rings|ring|3|1|3|ring .4
song|Long song|hype|3|2|3|ftime 1
screen|Big screen|drums|3|3|3|fill .15
chain1|Longer chains|company|4|0|4|chain .25
arch|Lucky arch|shiny|4|1|1|*
mood|Mood|song|4|2|1|*
rockets|Fireworks|screen|4|3|3|cheer 2
album|Rumours|chain1|5|0|1|*
charm|Lucky charm|arch|5|1|3|arch .4
confetti|Confetti|mood|5|2|3|fpay .3
breaks|Short breaks|rockets|5|3|3|rest .15
magnet|Magnet|album|6|0|1|*
bell|Bell|charm|6|1|1|*
stage|Main stage|confetti|6|2|1|Headliner: fpay 1.5 / Festival: ftime 5
strong|Strong magnet|magnet|7|0|3|magnet .5
echo|Echo|bell|7|1|3|pair .4
wave|Wave|stage|7|2|1|*
lasers|Lasers|breaks|7|3|3|fill .2
chain2|Golden chain|strong|8|0|4|chain .25
camera|Camera|echo|8|1|1|*
pyro|Pyro|wave|8|2|3|fpay .4
slowmo|Slow motion|chain2|9|0|3|camera .5
twin|Twin tunnel|camera|9|1|1|*
encore|Encore|pyro|9|2|1|*
mirror|Mirror world|slowmo|10|0|3|twin .75
wreck|Crash show|twin|10|1|1|*
finale|Finale|encore|10|2|4|fpay .5
chain3|Endless chain|mirror|11|0|4|chain .5
nova|Supernova|finale|11|2|3|ftime 2`,
G: `
oil|Fresh oil||0|1|3|accel .05
wash|Car wash||0|2|3|pay .1
tune|Tune-up|oil|1|1|3|vmax .02
sticker|Stickers|wash|1|2|3|pay .15
sport|Sport tyres|tune|2|1|3|grip .03
polish|Polish|sticker|2|2|3|pay .15
hubs|Hub caps|sticker|2|3|3|gold .2
rocket|Rocket|sport|3|0|1|*
exhaust|Exhaust|sport|3|1|3|accel .05
spoiler|Spoiler|polish|3|2|3|grip .03
pit|Pit stop|rocket|4|0|1|*
fuel|Rocket fuel|exhaust|4|1|3|rocket .4
tyres|Tyres|spoiler|4|2|1|*
leaf|Gold leaf|hubs|4|3|3|gold .3
crew|Pit crew|pit|5|0|3|pit .5
gears|Gearbox|fuel|5|1|3|vmax .02
engine|Engine|tyres|5|2|1|*
dish|Data dish|crew|6|0|1|*
nitro|Nitro|gears|6|1|3|rocket .5
roof|Roof|engine|6|2|1|*
chrome|Chrome|leaf|6|3|3|goldp .5
lamp|Lamp|dish|7|0|1|*
antenna|Antenna|dish|7|1|3|dish .6
body|Body kit|roof|7|2|1|Low rider: grip .08 / Long tail: vmax .06
neon|Neon tubes|lamp|8|0|3|lamp .6
turbo|Turbo|antenna|8|1|3|accel .08
bumper|Bumper|body|8|2|1|*
paint|Gold paint|chrome|8|3|1|*
plasma|Plasma engine|turbo|9|1|3|vmax .03
tow|Tow truck|bumper|9|2|1|*
museum|Car museum|paint|9|3|3|goldp .75
fusion|Fusion engine|plasma|10|1|4|pay .6
hover|Hover pads|tow|10|2|3|grip .04
warp|Warp drive|fusion|11|1|0|*
ion|Ion trail|hover|11|2|4|pay .75`,
P: `
fame|Fame||0|1|0|*
start|Head start|fame|1|0|3|*
mech|Mechanic|fame|1|1|1|*
wallet|Old wallet|fame|1|2|5|pay .25|1 2 4 7 11
night|Night shift|start|2|0|4|*
mason|Builder|mech|2|1|1|*
trainer|Coach|mech|2|2|1|*
frame|Framed licence|wallet|2|3|3|lic .01|3 6 10
old|Old notes|night|3|0|4|idea .25|3 6 10 16
ghost|Ghost|trainer|3|2|1|*
hands|Steady hands|frame|3|3|4|wheel .5|2 4 7 11
blood|Racing blood|ghost|4|2|4|grip .02|4 7 12 18
tools|Old tools|old|4|0|4|cutpart .05|5 8 13 20
dynasty|Dynasty|blood|5|2|5|pay .5|8 13 20 30 45
always|Eternal clock|dynasty|6|2|4|speed .05|15 25 40 60` };

// What an effect says, how its number reads, and how levels add up. m: multiplies, a: adds, c: makes cheaper.
const per = n => +(n * 100).toFixed(1) + '%', more = (d, k = 'm') => ({ k, d: a => d.replace('#', per(a)) }), add = (d, unit = '', one = unit) => ({ k: 'a', d: a => d.replace('#', a), unit, one });
const FX = {
  pay: more('Everything pays # more.'), fans: more('Fans pay # more for every lap.'), fin: more('The bonus for a finished run is # bigger.'), idea: more('Ideas come in # faster.'), cheer: more('Each cheer pays # more.'), fill: more('Cheers fill the ring # faster.'),
  fpay: { k: 'a', d: a => `A frenzy pays ${a} times more on top.`, pre: '+×' }, ftime: add('A frenzy lasts # seconds longer.', ' s'), rest: more('After a frenzy the crowd rests # less.', 'c'), skill: more('Skills pay # more.'), chain: add('A car\'s chain can grow # further.'),
  grip: more('Your cars hold the road # better.'), vmax: more('Your cars reach # more top speed.'), accel: more('Your cars pick up speed # faster.'), gold: { k: 'a', d: a => `${a} more cars in 100 are golden. Golden cars pay ×5.`, unit: ' in 100' }, goldp: more('Golden cars pay # more.'),
  cutplot: more('Raising plots costs # less.', 'c'), cuttick: more('Ticket price and crowd cost # less.', 'c'), cutpart: more('AI parts cost # less.', 'c'),
  haz: more('Every hazard adds # more pay.'), hard: { k: 'a', d: a => `Every step of road difficulty adds ${per(a)} more pay.`, per: 1 }, view: add('Every bridge, spiral, chicane and loop on the road pays # tickets more a lap.', ' tickets', ' ticket'), streak: { k: 'a', d: a => `${per(a)} more pay for each road in a row finished on the first run, up to 10.`, per: 1 },
  wheel: more('You earn # more when you drive yourself.'), study: add('The AI goes over your lap # more times when it studies.', ' times'), sims: add('# more hidden practice road after each run.', ' roads', ' road'), vets: add('Keeps # more of your best drivers.', ' drivers', ' driver'), retry: add('# more car a run gets a second try after a crash.', ' cars', ' car'), exam: add('# more try in every driving test.', ' tries', ' try'), points: add('# more coaching point.', ' points', ' point'), lic: { k: 'a', d: a => `Every licence star adds ${per(a)} more pay.`, per: 1 }, matter: { k: 'a', d: a => `Every new material in the lab adds ${per(a)} more pay.`, per: 1 },
  slip: more('Rain and ice take # less grip.', 'c'), night: add('Your cars see # steps further at night.', ' steps'), steady: more('Wind and black holes push # less.', 'c'), pair: more('Pairs of stops that work together pay # more.'), away: { k: 'a', d: a => `You earn ${per(a)} more of your income while you are away.`, per: 1 }, awayh: add('Your cars earn for # more hours while you are away.', ' hours'),
  ball: more('Balloons give # more.'), goal: more('Goals pay # more.'), tro: { k: 'a', d: a => `Every trophy adds ${per(a)} more pay.`, per: 1 }, world: { k: 'a', d: a => `Every world you have opened adds ${per(a)} more pay.`, per: 1 }, speed: more('Everything on the road happens # faster.'),
};
for (const [k, n] of Object.entries({ gate: 'Gates', stand: 'Grandstands', ring: 'Rings', rocket: 'Rockets', pit: 'Pit stops', arch: 'Lucky arches', dish: 'Data dishes', lamp: 'Lamps', magnet: 'Magnets', twin: 'Twin tunnels', camera: 'Cameras' })) FX[k] = more(n + ' pay # more.');
const says = (key, a, l) => { const f = FX[key], v = +(a * l).toFixed(3); return f.k === 'm' ? '+' + per(v) : f.k === 'c' ? '-' + per(1 - Math.pow(1 - a, l)) : (f.pre || '+') + (f.per ? per(v) : v + (v === 1 ? f.one ?? f.unit ?? '' : f.unit ?? '')); };
const ROWS = [], BY = {}; // BY: for each effect, the upgrades that give it: [id, amount, side of a choice or -1]
for (const b in T) for (const line of T[b].trim().split('\n')) {
  const [id, n, p, row, col, max, what, at] = line.split('|'), u = { id, n, b, p: p || null, row: +row, col: +col, max: +max || Infinity, at: at ? at.split(' ').map(Number) : null };
  if (what !== '*') { const side = t => { const m = t.match(/^(?:(.+): )?(\w+) ([\d.]+)$/); return { name: m[1], key: m[2], a: +m[3] }; }, L = what.split(' / ').map(side); u.fx = L; L.forEach((x, i) => (BY[x.key] = BY[x.key] || []).push([id, x.a, L.length > 1 ? i : -1])); }
  ROWS.push(u);
}
root.LDTree = { ROWS, BY, FX, says };
if (typeof module !== 'undefined') module.exports = root.LDTree;
})(typeof self !== 'undefined' ? self : globalThis);
