// 12 nations of the 2026 Nations Championship. Line-ups are real 2026 starting XVs (sources in CREDITS.md).
// Player line: no|name|height cm|weight kg|skin|hair style+colour|beard|extras
//   skin: L light, F freckled, T tanned, J east asian, M polynesian brown, B brown, D dark
//   beard: 0 none, 1 stubble, 2 short, 3 full, m moustache
//   extras: C captain, cap=<colour> scrum cap, star, boots=<colour>
const W = '#f4f5f2', K = '#101114';

const RAW = {
  RSA: { name: 'South Africa', nick: 'Springboks', short: 'RSA', rating: 93, colors: ['#0b5d3b', '#f2b51c'],
    kit: { style: 'plain', main: '#0a5a38', trim: '#f0b21a', num: '#f6d873', shorts: W, socks: '#0a5a38', sockTop: '#f0b21a' },
    alt: { style: 'plain', main: W, trim: '#0a5a38', num: '#0a5a38', shorts: '#0a5a38', socks: W, sockTop: '#0a5a38' },
    xv: `1|Gerhard Steenekamp|188|122|L|wavy brown|3|
2|Jan-Hendrik Wessels|190|118|L|neat lbrown|2|
3|Thomas du Toit|189|131|L|crop brown|3|
4|Salmaan Moerat|198|118|B|crop black|2|
5|Lood de Jager|206|125|F|crew ginger|3|
6|Siya Kolisi|187|105|D|buzz black|2|C star boots=#f4f4f0
7|Paul de Villiers|186|102|L|neat lbrown|1|
8|Cameron Hanekom|190|108|L|wavy brown|1|star
9|Cobus Reinach|175|85|L|quiff blond|2|star
10|Manie Libbok|184|86|B|afro black|m|star
11|Ethan Hooker|191|102|L|neat brown|1|
12|Damian de Allende|189|105|T|wavy dbrown|3|star
13|Jesse Kriel|186|96|L|quiff blond|1|star
14|Kurt-Lee Arendse|180|80|B|buzz black|1|star
15|Sacha Feinberg-Mngomezulu|187|92|M|curly dbrown|1|star` },

  FRA: { name: 'France', nick: 'Les Bleus', short: 'FRA', rating: 93, colors: ['#1f3f94', '#e4002b'],
    kit: { style: 'plain', main: '#1c3f94', trim: '#e23a44', num: W, shorts: W, socks: '#d1283a', sockTop: W },
    alt: { style: 'plain', main: W, trim: '#1c3f94', num: '#1c3f94', shorts: '#1c3f94', socks: '#d1283a', sockTop: W },
    xv: `1|Jefferson Poirot|181|117|T|buzz dbrown|2|
2|Maxime Lamothe|184|107|L|neat brown|1|
3|Sipili Falatea|184|122|M|curly black|2|
4|Florian Verhaeghe|202|119|L|crop brown|2|
5|Mickaël Guillard|196|121|L|neat dbrown|2|
6|François Cros|190|106|L|crop brown|2|
7|Cameron Woki|196|109|D|tousled black|2|star
8|Anthony Jelonch|193|111|T|crop dbrown|2|
9|Antoine Dupont|174|85|T|neat dbrown|2|C star boots=#f5f5f0
10|Matthieu Jalibert|183|84|L|quiff brown|1|star
11|Louis Bielle-Biarrey|184|82|L|neat brown|0|star cap=#c8202f
12|Yoram Moefana|182|96|M|curly black|1|
13|Kalvin Gourgues|187|95|L|wavy brown|0|
14|Théo Attissogbe|185|88|B|afro black|1|
15|Thomas Ramos|177|84|T|crew dbrown|2|star` },

  NZL: { name: 'New Zealand', nick: 'All Blacks', short: 'NZL', rating: 92, colors: ['#0b0b0d', '#d9dcdf'],
    kit: { style: 'plain', main: '#0d0e10', trim: '#e6e7e8', num: '#f1f1f1', shorts: '#0d0e10', socks: '#0d0e10', sockTop: '#e8e8e8' },
    alt: { style: 'plain', main: W, trim: '#0d0e10', num: '#0d0e10', shorts: '#0d0e10', socks: W, sockTop: '#0d0e10' },
    xv: `1|Ethan de Groot|190|126|T|wavy dbrown|m|
2|Asafo Aumua|177|108|M|curly black|1|
3|Fletcher Newell|186|121|L|crop brown|2|
4|Scott Barrett|197|118|L|neat lbrown|2|star
5|Fabian Holland|204|124|L|wavy blond|0|
6|Anton Segner|192|108|L|crew blond|1|
7|Peter Lakai|186|107|M|curly black|1|
8|Wallace Sititi|187|109|M|bun black|m|star
9|Cortez Ratima|178|84|M|crew black|0|
10|Richie Mo'unga|176|84|M|crew black|2|star
11|Josh Moorby|186|90|L|quiff blond|0|
12|Jordie Barrett|196|102|L|crew blond|1|C star
13|Leicester Fainga'anuku|188|110|M|curly black|2|star
14|Rieko Ioane|189|103|M|crop black|m|star
15|Damian McKenzie|177|81|F|tousled blond|0|star` },

  ENG: { name: 'England', nick: 'Red Roses', short: 'ENG', rating: 89, colors: ['#ffffff', '#ce1124'],
    kit: { style: 'plain', main: '#f7f7f5', trim: '#ce1124', num: '#ce1124', shorts: '#f7f7f5', socks: '#14213d', sockTop: '#f7f7f5' },
    alt: { style: 'plain', main: '#14213d', trim: '#ce1124', num: W, shorts: '#14213d', socks: '#14213d', sockTop: '#ce1124' },
    xv: `1|Ellis Genge|187|118|M|buzz black|3|star
2|Luke Cowan-Dickie|184|112|L|wavy brown|m|
3|Joe Heyes|190|126|F|crop ginger|2|
4|Maro Itoje|195|118|D|curly black|2|C star
5|Alex Coles|202|116|L|neat lbrown|1|
6|Ollie Chessum|201|118|L|crew lbrown|1|
7|Greg Fisilau|190|113|M|curly black|1|
8|Ben Earl|185|103|L|wavy dbrown|1|star
9|Jack van Poortvliet|183|89|L|neat blond|0|
10|Fin Smith|178|83|L|neat brown|0|star
11|Will Joseph|183|92|B|afro black|1|
12|Seb Atkinson|188|97|L|crew brown|1|
13|Henry Slade|188|96|L|wavy lbrown|2|star
14|Tommy Freeman|188|98|T|tousled dbrown|0|star
15|Freddie Steward|196|106|L|quiff dbrown|0|` },

  IRE: { name: 'Ireland', nick: 'Ireland', short: 'IRE', rating: 90, colors: ['#0f8a4e', '#ffffff'],
    kit: { style: 'plain', main: '#0b8a4b', trim: '#e9f3ec', num: W, shorts: W, socks: '#0b8a4b', sockTop: W },
    alt: { style: 'plain', main: '#f3f4f0', trim: '#0b8a4b', num: '#0b7a43', shorts: '#0b5c36', socks: '#f3f4f0', sockTop: '#0b8a4b' },
    xv: `1|Andrew Porter|184|117|T|buzz dbrown|2|star
2|Rónan Kelleher|183|110|L|crop brown|2|
3|Tadhg Furlong|185|125|L|neat brown|2|star
4|Joe McCarthy|198|124|L|wavy blond|1|star
5|Tadhg Beirne|198|113|L|crop dbrown|2|C star
6|Ryan Baird|198|112|L|wavy lbrown|0|
7|Josh van der Flier|185|103|L|neat brown|1|star cap=#c3202c
8|Nick Timoney|188|106|L|crop lbrown|1|
9|Jamison Gibson-Park|176|80|M|crew black|2|star
10|Sam Prendergast|194|91|L|wavy dbrown|0|
11|Jacob Stockdale|190|103|L|quiff blond|1|
12|Stuart McCloskey|193|110|L|crew brown|3|
13|Robbie Henshaw|191|102|L|neat brown|2|
14|Rob Baloucoune|191|95|B|afro black|1|
15|Hugo Keenan|186|92|L|crew brown|0|` },

  ARG: { name: 'Argentina', nick: 'Los Pumas', short: 'ARG', rating: 87, colors: ['#75aadb', '#ffffff'],
    kit: { style: 'hoops', main: '#74b2e2', second: '#f7f8f8', trim: '#f7f8f8', num: '#12233f', shorts: '#f4f5f5', socks: '#74b2e2', sockTop: W },
    alt: { style: 'plain', main: '#152a52', trim: '#74b2e2', num: W, shorts: '#152a52', socks: '#152a52', sockTop: '#74b2e2' },
    xv: `1|Boris Wenger|184|118|T|crop brown|2|
2|Julián Montoya|184|108|T|crew dbrown|3|C star
3|Tomás Rapetti|187|122|T|buzz dbrown|2|
4|Guido Petti|194|112|L|neat lbrown|1|
5|Matías Alemanno|198|117|T|crop brown|3|
6|Santiago Grondona|191|108|T|wavy dbrown|1|
7|Marcos Kremer|196|116|F|crew ginger|2|star
8|Joaquín Oviedo|190|112|T|curly black|2|
9|Gonzalo García|178|82|T|neat dbrown|1|
10|Tomás Albornoz|178|84|T|crew dbrown|2|star
11|Mateo Carreras|174|80|T|pony dbrown|1|star
12|Justo Piccardo|188|98|T|neat brown|1|
13|Lucio Cinti|190|94|L|wavy brown|2|
14|Bautista Delguy|180|83|L|long lbrown|0|
15|Santiago Carreras|183|86|T|wavy brown|1|star` },

  AUS: { name: 'Australia', nick: 'Wallabies', short: 'AUS', rating: 86, colors: ['#f5b700', '#0b5a3c'],
    kit: { style: 'plain', main: '#f2b705', trim: '#0b5a3c', num: '#0b5a3c', shorts: '#0b4a34', socks: '#0b4a34', sockTop: '#f2b705' },
    alt: { style: 'plain', main: '#0b4a34', trim: '#f2b705', num: '#f2b705', shorts: '#0b4a34', socks: '#0b4a34', sockTop: '#f2b705' },
    xv: `1|Isaac Kailea|187|124|M|curly black|1|
2|Brandon Paenga-Amosa|186|116|M|crop black|2|
3|Allan Alaalatoa|186|122|M|crew black|2|C star
4|Josh Canham|201|117|L|neat brown|1|
5|Jeremy Williams|196|114|L|crew lbrown|0|
6|Tom Hooper|199|119|F|long blond|2|star
7|Carlo Tizzano|180|102|T|crop dbrown|1|
8|Rob Valetini|193|113|M|curly black|2|star
9|Kalani Thomas|177|81|T|neat brown|0|
10|Carter Gordon|189|93|F|wavy blond|m|
11|James Ramm|187|95|L|crew brown|m|
12|Len Ikitau|184|100|M|buzz black|2|star
13|Joseph-Aukuso Suaalii|196|101|M|tousled black|1|star
14|Max Jorgensen|183|88|L|tousled lbrown|0|star
15|Tom Wright|187|93|L|neat brown|1|` },

  SCO: { name: 'Scotland', nick: 'Scotland', short: 'SCO', rating: 87, colors: ['#10244c', '#ffffff'],
    kit: { style: 'plain', main: '#12264f', trim: '#5b7fc0', num: W, shorts: W, socks: '#12264f', sockTop: W },
    alt: { style: 'plain', main: '#f1f3f5', trim: '#12264f', num: '#12264f', shorts: '#12264f', socks: '#f1f3f5', sockTop: '#12264f' },
    xv: `1|Rory Sutherland|183|113|L|buzz brown|3|
2|Ewan Ashman|183|107|L|wavy lbrown|2|
3|D'arcy Rae|187|120|L|crop brown|2|
4|Gregor Brown|193|111|L|neat lbrown|0|
5|Jonny Gray|198|117|L|crop brown|2|
6|Josh Bayliss|190|106|L|crew blond|1|
7|Rory Darge|185|100|L|curly dbrown|1|C star
8|Magnus Bradbury|193|114|L|long brown|2|
9|Jamie Dobie|183|88|F|neat ginger|0|
10|Finn Russell|182|86|L|crew brown|2|star
11|Darcy Graham|176|80|L|quiff brown|1|star
12|Rory Hutchinson|186|92|L|neat dbrown|1|
13|Huw Jones|187|98|L|crew lbrown|1|star
14|Kyle Steyn|188|96|L|neat lbrown|1|
15|Blair Kinghorn|196|102|F|wavy ginger|1|star` },

  WAL: { name: 'Wales', nick: 'Wales', short: 'WAL', rating: 84, colors: ['#c8102e', '#ffffff'],
    kit: { style: 'plain', main: '#c3122f', trim: '#f4f4f2', num: W, shorts: W, socks: '#c3122f', sockTop: W },
    alt: { style: 'plain', main: '#17181b', trim: '#c3122f', num: W, shorts: '#17181b', socks: '#17181b', sockTop: '#c3122f' },
    xv: `1|Nicky Smith|181|116|L|crop brown|3|
2|Dewi Lake|188|116|L|curly dbrown|2|C star
3|Archie Griffin|183|117|L|tousled brown|m|
4|Dafydd Jenkins|201|118|L|neat brown|1|
5|Ben Carter|199|113|L|crew lbrown|1|
6|Alex Mann|189|106|L|crop brown|0|
7|Jac Morgan|183|103|L|neat dbrown|1|star
8|Aaron Wainwright|188|108|L|wavy lbrown|2|star
9|Tomos Williams|180|84|L|quiff lbrown|1|star
10|Sam Costelow|180|84|L|neat brown|0|
11|Josh Adams|187|95|L|crew lbrown|2|
12|Max Llewellyn|196|106|L|wavy blond|0|
13|Eddie James|190|103|L|curly dbrown|1|
14|Louis Rees-Zammit|191|90|T|tousled black|1|star
15|Blair Murray|173|80|T|tousled brown|0|` },

  ITA: { name: 'Italy', nick: 'Gli Azzurri', short: 'ITA', rating: 83, colors: ['#1f6fc4', '#ffffff'],
    kit: { style: 'plain', main: '#1b6ac0', trim: '#f4f5f6', num: W, shorts: W, socks: '#1b6ac0', sockTop: W },
    alt: { style: 'plain', main: '#f4f5f6', trim: '#1b6ac0', num: '#154f93', shorts: '#154f93', socks: '#f4f5f6', sockTop: '#1b6ac0' },
    xv: `1|Danilo Fischetti|183|112|T|crop black|3|star
2|Tommaso Di Bartolomeo|181|105|T|neat black|1|
3|Marco Riccioni|187|122|T|crew dbrown|2|
4|Niccolò Cannone|197|118|T|curly dbrown|2|C star
5|Federico Ruzza|198|111|L|neat lbrown|2|
6|Ross Vintcent|190|107|L|crew brown|1|
7|Manuel Zuliani|187|103|T|crop brown|1|
8|Enoch Opoku-Gyamfi|188|112|D|curly black|1|
9|Stephen Varney|178|81|L|wavy brown|0|
10|Paolo Garbisi|184|87|T|quiff dbrown|1|star
11|Monty Ioane|180|95|M|bun black|2|star
12|Leonardo Marin|184|92|T|neat brown|1|
13|Federico Mori|190|102|T|crew dbrown|1|
14|Ange Capuozzo|177|76|L|wavy brown|1|star
15|Tommaso Allan|185|88|L|neat brown|1|` },

  FIJ: { name: 'Fiji', nick: 'Flying Fijians', short: 'FIJ', rating: 84, colors: ['#ffffff', '#111111'],
    kit: { style: 'plain', main: '#f8f8f6', trim: '#17181b', num: '#17181b', shorts: '#141518', socks: '#141518', sockTop: W },
    alt: { style: 'plain', main: '#6fb9e6', trim: '#17181b', num: '#17181b', shorts: '#141518', socks: '#141518', sockTop: '#6fb9e6' },
    xv: `1|Vilikesa Nairau|183|118|D|curly black|2|
2|Peniami Narisia|182|110|B|buzz black|1|
3|Inoke Ravuiwasa|186|125|D|crop black|3|
4|Setareki Turagacoke|197|116|B|afro black|2|
5|Isoa Nasilasila|196|118|D|curly black|3|C star
6|Mesake Vocevoce|195|114|D|afro black|1|
7|Elia Canakaivata|188|108|B|curly black|2|
8|Kitione Salawa|190|108|D|tousled black|1|star
9|Terio Tamani|176|82|B|crew black|1|
10|Caleb Muntz|183|90|M|neat dbrown|1|star
11|Peniasi Dakuwaqa|184|92|B|afro black|0|
12|Vinaya Habosi|196|104|D|tousled black|1|star
13|Iosefo Masi|185|98|D|buzz black|2|star
14|Jiuta Wainiqolo|183|92|B|curly black|1|star
15|Ponipate Loganimasi|190|96|D|afro black|1|` },

  JPN: { name: 'Japan', nick: 'Brave Blossoms', short: 'JPN', rating: 82, colors: ['#c8102e', '#ffffff'],
    kit: { style: 'hoops', main: '#c4142f', second: '#f7f6f4', trim: '#c4142f', num: '#16181d', shorts: '#f4f4f2', socks: '#c4142f', sockTop: W },
    alt: { style: 'plain', main: '#16284e', trim: '#c4142f', num: W, shorts: '#16284e', socks: '#16284e', sockTop: '#c4142f' },
    xv: `1|Yota Kamimori|179|112|J|buzz black|1|
2|Mamoru Harada|176|102|J|crop black|1|
3|Shuhei Takeuchi|183|116|J|crew black|2|
4|Harry Hockings|206|122|L|crew blond|2|
5|Warner Dearns|202|122|L|wavy lbrown|1|C star
6|Ben Gunter|195|118|T|crop dbrown|2|
7|Kanji Shimokawa|188|105|J|neat black|1|
8|Jack Cornelsen|195|110|L|crop brown|2|
9|Naoto Saito|165|75|J|neat black|0|star
10|Riku Kitahara|177|84|J|quiff black|0|
11|Riku Tokito|180|86|J|tousled dbrown|0|
12|Samisoni Tua|183|101|M|curly black|1|
13|Dylan Riley|187|102|L|crew lbrown|1|star
14|Kippei Ishida|170|77|J|quiff lbrown|0|star
15|Kazuma Ueda|181|86|J|neat black|0|` },
};

export const POS = ['', 'Prop', 'Hooker', 'Prop', 'Lock', 'Lock', 'Flanker', 'Flanker', 'Number 8', 'Scrum-half', 'Fly-half', 'Wing', 'Centre', 'Centre', 'Wing', 'Full-back'];
//               1    2    3    4    5    6    7    8    9    10   11   12   13   14   15
const SPD = [0, .62, .68, .60, .68, .68, .76, .80, .78, .86, .85, .97, .87, .92, .97, .93];
const STR = [0, .95, .92, .97, .90, .90, .88, .85, .93, .58, .60, .66, .80, .76, .66, .68];
const SKL = [0, .50, .56, .48, .55, .55, .62, .66, .68, .92, .94, .74, .80, .78, .74, .82];

function parse(id, t) {
  const players = t.xv.trim().split('\n').map(line => {
    const [no, name, cm, kg, skin, hair, beard, ex = ''] = line.split('|');
    const n = +no, star = ex.includes('star'), k = (t.rating - 88) * .004 + (star ? .05 : 0);
    const [style, color] = hair.split(' ');
    const cap = /cap=(\S+)/.exec(ex), boots = /boots=(\S+)/.exec(ex);
    const last = name.split(' ').slice(name.split(' ').length > 2 && /^(de|du|van|Di|le)$/i.test(name.split(' ')[1]) ? 1 : -1).join(' ');
    return { no: n, name, last, cm: +cm, kg: +kg, skin, hair: style, hairColor: color, beard, star,
      captain: /(^| )C( |$)/.test(ex), cap: cap && cap[1], boots: boots && boots[1], pos: POS[n],
      speed: SPD[n] + k, strength: STR[n] + k, skill: SKL[n] + k };
  });
  return { id, ...t, players, xv: undefined };
}

export const TEAMS = Object.entries(RAW).map(([id, t]) => parse(id, t));
export const teamById = id => TEAMS.find(t => t.id === id);

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export function colorDistance(a, b) {
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot((x[0] - y[0]) * .9, (x[1] - y[1]) * 1.2, (x[2] - y[2]) * .7);
}
const shirt = k => k.style === 'hoops' ? mix(k.main, k.second) : k.main;
const mix = (a, b) => '#' + rgb(a).map((v, i) => Math.round((v + rgb(b)[i]) * 127.5).toString(16).padStart(2, '0')).join('');

/** Home side always wears its first kit; the other side changes if the shirts are too close. */
export function pickKits(home, away) {
  const gap = (a, b) => Math.min(colorDistance(shirt(a), shirt(b)), colorDistance(a.main, b.main) + .05);
  const d1 = gap(home.kit, away.kit), d2 = gap(home.kit, away.alt);
  return [home.kit, d1 < .42 && d2 > d1 ? away.alt : away.kit];
}
