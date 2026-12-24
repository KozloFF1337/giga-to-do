// Hand-drawn parts of the staff heads: skulls, hair, beards, glasses and accessories. The proportions
// and some of the hair follow the Pixel Agents base sprites: big hair, a small low face, no forehead.
// Every part is a small picture of text rows, 16 pixels wide. `at` is the first row in the standing
// frame of a character (32 rows high, eyes on rows 14-16, chin on row 17). '.' keeps what is below.
//   o d s l L - skin: outline, shadow, middle, light, shine
//   E w e m   - eye: lash and pupil, white, iris               m - mouth
//   k j h H   - hair: outline, shade, middle, light            f F - shaved hair, its light
//   B D t     - beard, its shade, stubble
//   g r       - glasses: frame, thin wire
//   1 2 3 4   - colours of the accessory
const art = (at, text) => ({ at, rows: text.trim().split(/\s+/) });

export const SKULL = {
  down: art(7, `
    .....oooooo.....
    ...oosllllsoo...
    ..osslLLllssso..
    ..ossllllsssso..
    ..osssssssssso..
    ..osssssssssso..
    ..odssssssssdo..
    ..odsEEssEEsdo..
    ...oswEssEwso...
    ...oswellewso...
    ....odsmmsdo....`),
  right: art(7, `
    .....oooooo.....
    ...oosssllsoo...
    ..osssslLLlsso..
    ..ossssslllsso..
    ..osssssssssso..
    ..osssssssssso..
    ..osssddssssso..
    ..ossdssdssEEo..
    ...osdsdssEwElo.
    ....ossssssweso.
    .....oodsssmdo..`),
  up: art(7, `
    .....oooooo.....
    ...oossssssoo...
    ..ossssslllsso..
    ..osssssslssso..
    ..osssssssssso..
    ..osssssssssso..
    ..osssssssssso..
    ..odssssssssdo..
    ...osssssssso...
    ...odssssssdo...
    ....oddddddo....`)
};

export const HAIR = {
  // Thick hair combed aside (from a base sprite).
  combed: {
    down: art(3, `
      ....kkkkkkk.....
      ...kHHHhkhjkkk..
      ..kjjjhjkHhjjjk.
      .kjHhhjjhkHhhhk.
      .kjHhhjhhjkjjhk.
      .kjHhhhhhhkhhhk.
      .kjHhhhhhhkhhhk.
      .kjHhhhhhhkhhhk.
      .kjhjjHHHhkHHjk.
      .kjhjjkkhkkhhhk.
      .khjkk..k..kkjk.
      ..kk.........k..`),
    right: art(3, `
      ................
      .....kkkkkkk....
      ...kkjhkhHHHk...
      ..kjjhHkjhjjjk..
      ..khhHkhjjhhHjk.
      ..khjkjhhhhhHjk.
      ..khhkhhhhhhHjk.
      ..khhkhhhhhhHjk.
      ..khhkhhhhhhHjk.
      ..kjHkhHHHjjhjk.
      ..khhhkhhhjjhjk.
      ..kjjhhhjjj...k.
      ...kjjjjj.......
      .....jjjj.......
      ......jj........`),
    up: art(3, `
      .....kkkkkkk....
      ..kkkjhkhHHHk...
      .kjjjhHkjhjjjk..
      .khhhHkhjjhhHjk.
      .khjjkjhhjhhHjk.
      .khhhkhhhhhhHjk.
      .khhhkhhhhhhHjk.
      .khhhkhhhhhhHjk.
      .kjHHkhHHHjjhjk.
      .khhhkkhkkjjhjk.
      .kjjjjjjjjjjjhk.
      ..kjjjjjjjjjkk..
      .....jjjjjj.....
      ......jjjj......`)
  },
  // High side parting (from a base sprite).
  side: {
    down: art(3, `
      ....kkkkkkk.....
      ...kkkhHHHHkk...
      ..kHhhkHhhhHHk..
      ..kHhhkHhhhHHk..
      .kHhhhkHhhhhhHk.
      .kHhhhkHhhhhhHk.
      .kHhhhkHhhhhhHk.
      .kHhkkkkjjjhhHk.
      .kHk....kkkjjHk.
      .kHk.......kkHk.
      .kHk.......kkHk.
      ..k..........k..`),
    right: art(3, `
      ......kkkkkkk...
      ....kkHHHHhkkk..
      ...kHHhhhHkhhHk.
      ...kHHhhhHkhhHk.
      ..kHhhhhhkhhhhHk
      ..kHhhhhkHhhhhHk
      ..kHhhhkhHhhhhHk
      ..kHhhhkhhhhhhHk
      ..kHjjhkhhhhhhHk
      ..kHjjj.....hhk.
      ..kHjjj......k..
      ...kjjjj........
      .....jjj........
      .....kjj........`),
    up: art(3, `
      .....kkkkkkk....
      ...kkHHHHhkkk...
      ..kHHhhhHkhhHk..
      ..kHHhhhHkhhHk..
      .kHhhhhhHkhhhHk.
      .kHhhhhhHkhhhHk.
      .kHhhhhhHkhhhHk.
      .kHhhhhhkhkhhHk.
      .kHhhhhhhhhhhHk.
      .kHjjjjjjjjjjHk.
      .kHjjjjjjjjjkHk.
      ..kjjjjjjjjjjk..
      ....jjjjjjjj....
      ....jjjjjjjj....
      .......jj.......`)
  },
  // Messy hair standing up (from a base sprite).
  tousled: {
    down: art(3, `
      ....kHhhkhk.....
      ...kkhkkhhjkk...
      ..kHkhhhhhhHHk..
      .kHhkhjjjjjhhhk.
      kHhhkhjjjjjhhhk.
      kHhhkhjjjjhhhhk.
      kHhhkhjjjjhhhhk.
      kHhhhjjjjjhhhjkk
      Hhhjjjkkjkkhhjk.
      kjjkjk..k..kkkk.
      .kk.kk.......kk.
      ..k.k........k..`),
    right: art(3, `
      .........k.kk...
      .....kkkkHhHjk..
      ....kjhjjhkhhjk.
      ...kHjjjjhkhhhk.
      ..kHhkhjjkjjhhk.
      ..kHhhjjjjjhhjk.
      ..kHhjjjjjjhhjk.
      ..kHhjjjjjjhhjk.
      ..khjjjkkjkkhjk.
      ..kjkjk..k..kkk.
      ...kkjkk....k...
      ...kkhk.........
      ....jhk.........
      ....kk..........`),
    up: art(3, `
      .....khkhhHk....
      ...kkjhhkkhkk...
      ..kHHhhhhhhhHk..
      .khhhjjhhhhhhHk.
      .khhhjjjhhhhhhHk
      .khhhhjjjhhhhhHk
      .khhhhjjjjhhhhHk
      kkjhhhjjjjjhhhHk
      .kjhjjjjjjjjjhhH
      .kjjjjjjjjjjjjjk
      .kkjjjjjjjjjjkk.
      ..kjjjjjjjjjjk..
      ...kjjjjjjjjk...
      ....kjjjjjjk....`)
  },
  // Short, even crop.
  crop: {
    down: art(4, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHhhhhhhhk..
      ..khHhhhhhhhjk..
      ..khhhhhhhhhjk..
      ..khhhhhhhhjjk..
      ..kjhjhhjhhjjk..
      ..kjjjjjjjjjjk..
      ..kj........jk..
      ..kf........fk..`),
    right: art(4, `
      ......kkkkkk....
      ....kkhHHhhhkk..
      ...khHHhhhhhhhk.
      ..khHHhhhhhhhjk.
      ..khHhhhhhhhhjk.
      ..khhhhhhhhhjjk.
      ..khhhhhhhhjjk..
      ..kjhhhhjjjjjk..
      ..kjjhhj........
      ..kjjjf.........
      ..kkjjf.........
      ...kjf..........
      ....k...........`),
    up: art(4, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHHhhhhhhk..
      ..khHHhhhhhhjk..
      ..khHhhhhhhhjk..
      ..khhhhhhhhhjk..
      ..khhhhhhhhjjk..
      ..khhhhhhhhjjk..
      ..kjhhhhhhjjjk..
      ..kjjjhhjjjjjk..
      ..kkjjjjjjjjkk..
      ...kjfjffjfjk...
      ...kffffffffk...`)
  },
  // Short hair with a swept front.
  short: {
    down: art(4, `
      .....kkkkkkk....
      ...kkHHHhhhhkk..
      ..kHHHhhhjhhhk..
      ..kHhhhhjhhhjk..
      ..khhhhjhhhhjk..
      ..khhhjhhhhjjk..
      ..kjhjhhhjjjjk..
      ..kjj.jjj..jjk..
      ..kj........jk..
      ..kf........fk..`),
    right: art(4, `
      .......kkkkkkk..
      ....kkkHHHhhhhk.
      ...kHHHhhhjhhhk.
      ..khHHhhhjhhhhk.
      ..kHHhhhjhhhhjk.
      ..khhhhjhhhhjjk.
      ..khhhhjhhhjjk..
      ..kjhhhhjjj.....
      ..kjjhhj........
      ..kjjjf.........
      ..kkjjf.........
      ...kjf..........
      ....k...........`),
    up: art(4, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHHhhhhhhk..
      ..khHHhhhhhhjk..
      ..khHhhhhhhhjk..
      ..khhhhhhhhhjk..
      ..khhhhhhhhjjk..
      ..khhhhhhhhjjk..
      ..kjhhhhhhjjjk..
      ..kjjjhhjjjjjk..
      ..kkjjjjjjjjkk..
      ...kjfjffjfjk...
      ...kffffffffk...`)
  },
  // Volume combed up and aside, shaved temples.
  quiff: {
    down: art(3, `
      ......kkkkkk....
      ....kkHHHHhhkk..
      ...kHHHhhhhhhjk.
      ..kHHhhhjhhhhjk.
      ..kHhhhjhhhhhjk.
      ..khhhjhhhhhjjk.
      ..kjhhjhhhhhjk..
      ..kfjjhhhhjjfk..
      ..kff.jjjj.ffk..
      ..kf........fk..
      ..f..........f..`),
    right: art(3, `
      .......kkkkkk...
      .....kkHHHhhhk..
      ...kkHHHhhhhhhk.
      ..kHHHhhhjhhhhjk
      ..khHhhhjhhhhhjk
      ..khhhhjhhhhhjk.
      ..kjhhhjhhhhjjk.
      ..kffjjjhhjjjk..
      ..kfffffjjj.....
      ..kffff.........
      ..kfff..........
      ..kkff..........
      ...kf...........
      ....k...........`),
    up: art(3, `
      .....kkkkkk.....
      ...kkHHHhhhkk...
      ..kHHHhhhjhhhk..
      ..kHHhhhjhhhjk..
      ..khhhhjhhhhjk..
      ..khhhjhhhhjjk..
      ..kjhhjhhjjjjk..
      ..kfjjhhhjjffk..
      ..kfffjjjffffk..
      ..kffffffffffk..
      ..kffffffffffk..
      ..kffffffffffk..
      ...kffffffffk...
      ...kkffffffkk...`)
  },
  // A sharp tuft in the middle, shaved temples.
  peak: {
    down: art(2, `
      .......kk.......
      ......kHhk......
      ....kkHHhhk.....
      ...kHHHhhhhkk...
      ..kHHhhhjhhhhk..
      ..kHhhhjhhhhjk..
      ..khhhjhhhhhjk..
      ..kjhhjhhhjjjk..
      ..kfjjhhjjjffk..
      ..kff.jjj..ffk..
      ..kf........fk..
      ..f..........f..`),
    right: art(2, `
      ..........kk....
      .........kHhk...
      ......kkkHhhhk..
      ....kkHHHhhhhhk.
      ...kHHHhhjhhhhk.
      ..khHhhhjhhhhjk.
      ..khhhhjhhhhhjk.
      ..kjhhhjhhhjjk..
      ..kffjjjhjjjk...
      ..kfffffjj......
      ..kffff.........
      ..kfff..........
      ..kkff..........
      ...kf...........
      ....k...........`),
    up: art(3, `
      .....kkkkkk.....
      ...kkHHHhhhkk...
      ..kHHHhhhjhhhk..
      ..kHHhhhjhhhjk..
      ..khhhhjhhhhjk..
      ..khhhjhhhhjjk..
      ..kjhhjhhjjjjk..
      ..kfjjhhhjjffk..
      ..kfffjjjffffk..
      ..kffffffffffk..
      ..kffffffffffk..
      ..kffffffffffk..
      ...kffffffffk...
      ...kkffffffkk...`)
  },
  // Short spikes, shaved temples.
  spiky: {
    down: art(2, `
      ....k..kk..k....
      ...khkkHhkkhk...
      ..kHHhHHhhhhhk..
      ..kHhhHhhhjhhjk.
      .khHhhhhhjhhhjk.
      ..khhhjhhhhhjk..
      ..khhjhhhhhhjk..
      ..kjhjhhjhhjjk..
      ..kfjjjhjjjjfk..
      ..kf.jjj.jj.fk..
      ..kf........fk..
      ..f..........f..`),
    right: art(2, `
      ......k..kk.k...
      ....kkhkkHhkhk..
      ...kHHhHHhhhhhk.
      ..kHHhhHhhjhhhk.
      ..kHhhhhhjhhhhjk
      ..khhhhhjhhhhjk.
      ..khhhhhjhhhhjk.
      ..kjhhhhhhhjjk..
      ..kffjhhhjjjk...
      ..kffffjjj......
      ..kffff.........
      ..kfff..........
      ..kkff..........
      ...kf...........
      ....k...........`),
    up: art(3, `
      .....kkkkkk.....
      ...kkHHHhhhkk...
      ..kHHHhhhjhhhk..
      ..kHHhhhjhhhjk..
      ..khhhhjhhhhjk..
      ..khhhjhhhhjjk..
      ..kjhhjhhjjjjk..
      ..kfjjhhhjjffk..
      ..kfffjjjffffk..
      ..kffffffffffk..
      ..kffffffffffk..
      ..kffffffffffk..
      ...kffffffffk...
      ...kkffffffkk...`)
  },
  // Straight light hair with a fringe.
  bowl: {
    down: art(3, `
      .....kkkkkk.....
      ...kkHHHHhhkk...
      ..kHHHHhhhhhhk..
      .khHHhhHhhhhhjk.
      .kHHhhHhhhhhhjk.
      .kHhhhHhhjhhhjk.
      .khhhHhhhjhhhjk.
      .khhhhhhjhhhjjk.
      .khhjhhhjhhjhjk.
      ..kjjjjhjjjjjk..
      ..kj..j..j..jk..
      ..k..........k..`),
    right: art(3, `
      ......kkkkkk....
      ....kkHHHhhhkk..
      ...kHHHHhhhhhhk.
      ..kHHHhhhHhhhhjk
      ..kHHhhhHhhhhhjk
      ..kHhhhhHhhjhhjk
      ..khhhhHhhhjhhjk
      ..khhhhhhhjhhjk.
      ..khhhhhhjhhjjk.
      ..kjhhhhjjjjj...
      ..kjjhhj..j.....
      ..kkjjjj........
      ...kkjj.........
      ....kk..........`),
    up: art(4, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHHhhhhhhk..
      ..khHHhhhhhhjk..
      ..khHhhhhhhhjk..
      ..khhhhhhhhhjk..
      ..khhhhhhhhjjk..
      ..khhhhhhhhjjk..
      ..kjhhhhhhjjjk..
      ..kjjjhhjjjjjk..
      ..kkjjjjjjjjkk..
      ...kjfjffjfjk...
      ...kffffffffk...`)
  },
  // Thick hair over the forehead and the ears.
  mop: {
    down: art(3, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHhhhjhhhk..
      .khHHhhhjhhHhjk.
      .kHHhhhjhhHhhjk.
      .kHhhhjhhhHhhjk.
      .khhhhjhhHhhhjk.
      .khhhjhhhhhhjjk.
      .khhjhhhjhhhjjk.
      .kjhjhhjj.jhjjk.
      .kjjjjj....jjjk.
      ..kjj........k..
      ...k............`),
    right: art(3, `
      ......kkkkkk....
      ....kkHHHhhhkk..
      ...khHHhhhjhhhk.
      ..khHHhhhjhhhhjk
      ..kHHhhhjhhhhhjk
      .khHhhhjhhhhhhjk
      .khhhhhjhhhhhhjk
      .khhhhjhhhhhhjk.
      .khhhhjhhhjhhjk.
      .kjhhhjhhjjjjk..
      .kjjhhhjjj..j...
      ..kjjhhj........
      ..kkjjj.........
      ...kkjj.........
      ....kk..........`),
    up: art(3, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHhhhjhhhk..
      .khHHhhhhjhhhjk.
      .kHHhhhhhjhhhjk.
      .kHhhhhhhjhhhjk.
      .khhhhjhhhhhhjk.
      .khhhhjhhhhhjjk.
      .khhhhjhhhjhjjk.
      .kjhhhhhhhjhjjk.
      .kjjhhjhhhjjjjk.
      ..kjjhjhhjjjjk..
      ..kkjjjjjjjjkk..
      ...kkjkjjkjkk...
      ....k.kkkk.k....`)
  },
  // Ragged fringe.
  jagged: {
    down: art(3, `
      ....k.kkkk.k....
      ...kkkHHhhkkk...
      ..khHHHhhhhhhk..
      ..kHHhhhjhhhhjk.
      .khHhhhjhhhhhjk.
      .khhhhjhhhjhhjk.
      .khhhjhhhjhhhjk.
      .kjhhjhhjhhhjjk.
      .kjhjhhjjjhhjjk.
      ..kjj.jj.jj.jk..
      ..kj..j...j.jk..
      ..k..........k..`),
    right: art(3, `
      .....k.kkkk.k...
      ....kkHHHhhkkk..
      ...kHHHhhhhhhhk.
      ..khHHhhhjhhhhjk
      ..kHHhhhjhhhhhjk
      ..khhhhjhhhjhhjk
      ..khhhhjhhjhhjk.
      ..kjhhhhhjhhjjk.
      ..kjhhhhjjjjjj..
      ..kjjhhjj.j.j...
      ..kjjhj...j.....
      ..kkjjj.........
      ...kjj..........
      ....kk..........`),
    up: art(3, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHhhhjhhhk..
      .khHHhhhhjhhhjk.
      .kHHhhhhhjhhhjk.
      .kHhhhhhhjhhhjk.
      .khhhhjhhhhhhjk.
      .khhhhjhhhhhjjk.
      .khhhhjhhhjhjjk.
      .kjhhhhhhhjhjjk.
      .kjjhhjhhhjjjjk.
      ..kjjhjhhjjjjk..
      ..kkjjjjjjjjkk..
      ...kkjkjjkjkk...
      ....k.kkkk.k....`)
  },
  // Pulled back into a tail, shaved temples.
  tail: {
    down: art(4, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHhhHhhjhhk..
      ..kHhhHhhhhjhk..
      ..khhHhhhhjhjk..
      ..kjhhhhhhhjjk..
      ..kfjjjhhjjjfk..
      ..kff.jjjj.ffk..
      ..kf........fk..
      ..f..........f..`),
    right: art(4, `
      ......kkkkkk....
      ....kkhHHhhhkk..
      ...khHHhhhhhhhk.
      .kkkHhhhjjhhhjk.
      khhkhhjjhhhhjjk.
      khHkjhhhhhjjjk..
      khHkfjjjjjjjk...
      khhkfffffj......
      khhkffff........
      .khkfff.........
      .kjkff..........
      .kjkf...........
      ..k.k...........`),
    up: art(4, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHhhhhhhhk..
      ..kHhhhjjhhhjk..
      ..khhhjkkjhhjk..
      ..kjhjkHhkjjjk..
      ..kfjjkHhkjjfk..
      ..kfffkhhkfffk..
      ..kfffkhhkfffk..
      ..kfffkhhkfffk..
      ..kfffkhjkfffk..
      ...kffkjjkffk...
      ...kkffkkffkk...`)
  },
  // Long loose hair over the shoulders.
  long: {
    down: art(3, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHHhhhhhhk..
      .khHHhhhjhhhhjk.
      .kHHhhhjjhhhhjk.
      .kHhhhhjhjhhhhk.
      .kHhhhjhhhjhhhk.
      .khhhhjhhhhjhhk.
      .khhhjhjjhhjhhk.
      .khhhjj..jjhhhk.
      .khhj......jhhk.
      .khj........jhk.
      .khj........jhk.
      .khhj......jhhk.
      .khhj......jhhk.
      khhhjk....kjhhhk
      khHhjk....kjhHhk
      khHhhk....khhHhk
      .khhjk....kjhhk.
      ..kkk......kkk..`),
    right: art(3, `
      ......kkkkkk....
      ....kkHHHhhhkk..
      ...khHHHhhhhhhk.
      ..khHHhhhhjhhhjk
      ..kHHhhhhjhhhhjk
      .khHhhhhjhhhhhjk
      .kHhhhhhjhhhhhjk
      .kHhhhhjhhhhhjk.
      .khhhhhjhhhjjjk.
      .khhhhjhhhjj.j..
      .khHhhjhhj......
      .khHhhjhhj......
      .khHhhjhj.......
      .khhhhjhj.......
      .khhhjhhj.......
      khhhhjhj........
      khHhhjhk........
      khHhhjhk........
      .khhjjk.........
      ..kkkk..........`),
    up: art(3, `
      .....kkkkkk.....
      ...kkhHHhhhkk...
      ..khHHHjhhhhhk..
      .khHHhhjhhhhhjk.
      .kHHhhhjhhhhhjk.
      .kHhhhjhhhhhhjk.
      .kHhhhjhhhjhhjk.
      .khhhhjhhhjhhjk.
      .khhhjhhhhjhhjk.
      .khhhjhhhhhjhjk.
      .khHhjhhhhhjhjk.
      .khHhjhhjhhjhjk.
      .khHhhjhjhhjhjk.
      .khHhhjhhjhhjjk.
      .khhhhjhhjhhjjk.
      khhhhjhhhjhhhjjk
      khHhhjhhjhhjhhjk
      khhhjhhhjhhjhjjk
      .kjhjkhjkjhkjjk.
      ..kkk.kk.kk.kk..`)
  }
};
// A bald head: a crown as big as a head with hair, a shine, the brows and a shadow of shaved hair.
HAIR.bald = {
  down: art(5, `
    .....oooooo.....
    ...oosllllsoo...
    ..osslLLLllsso..
    ..osslLLlllsso..
    ..ossllllsssso..
    ..osssssssssso..
    ..ofssssssssfo..
    ..ofkkksskkkfo..
    ..offssssssffo..
    ..of........fo..`),
  right: art(5, `
    ......oooooo....
    ....oosslllsoo..
    ...osssslLLLlso.
    ..ossssslLLllso.
    ..osssssslllsso.
    ..offfsssssssso.
    ..offfffssssso..
    ..offfffsskkko..
    ..offfddssssso..
    ..off...........
    ...of...........`),
  up: art(5, `
    .....oooooo.....
    ...oosllllsoo...
    ..osslLLLllsso..
    ..osslLLllssso..
    ..ossllllsssso..
    ..osssssssssso..
    ..offssssssffo..
    ..offffffffffo..
    ..offffffffffo..
    ..offffffffffo..
    ...offffffffo...
    ...odffffffdo...`)
};
HAIR.hooded = {
  down: art(6, `
    .....hhhhhh.....
    ....hHHhhhhh....
    ....hHhhhjhh....
    ....hhhhjhhj....
    ....hhjhhhjj....
    ....hj.hjhhj....
    ....j...j..j....`),
  right: art(6, `
    .........hhhh...
    ........hHhhhj..
    ........hHhhhj..
    ........hhhjhj..
    ........hhjhhj..
    ........hj.hj...
    ........j...j...`),
  up: null
};
// The same long hair, but only down to the shoulders.
const cut = (part, end) => ({ at: part.at, rows: [...part.rows.slice(0, 15), end] });
HAIR.shoulder = { down: cut(HAIR.long.down, '..kkk......kkk..'), right: cut(HAIR.long.right, '..kkkkkk........'), up: cut(HAIR.long.up, '..kkkkkkkkkkkk..') };

export const BEARD = {
  stubble: {
    down: art(16, `
      ...t........t...
      ....tttmmttt....`),
    right: art(16, `
      ......ttt.......
      .......ttttmt...`)
  },
  moustache: {
    down: art(16, `
      ...t........t...
      ....tBBBBBBt....`),
    right: art(16, `
      ......tt........
      .......tttBBB...`)
  },
  full: {
    down: art(14, `
      ...B........B...
      ...B........B...
      ...BB......BB...
      ...BBBBmmBBBB...
      ....DBBBBBBD....`),
    right: art(14, `
      ......B.........
      ......BB........
      ......BBBB......
      ......BBBBBBmB..
      .......DBBBBD...`)
  },
  goatee: {
    down: art(16, `
      ...t........t...
      ....tBBmmBBt....
      .....DBBBBD.....`),
    right: art(16, `
      ......tt........
      .......ttBBBmB..
      .........DBBD...`)
  },
  // A strip along the jaw, clean cheeks.
  strap: {
    down: art(14, `
      ...B........B...
      ...B........B...
      ...B........B...
      ....BB.mm.BB....
      .....BBBBBB.....`),
    right: art(14, `
      ......B.........
      ......B.........
      ......BB........
      .......BBB..m...
      ........BBBBB...`)
  }
};

export const GLASSES = {
  // Whole round rims with the eye inside.
  round: {
    down: art(13, `
      .....gg..gg.....
      ...rgwEggEwgr...
      ....gwerrewg....
      .....gg..gg.....`),
    right: art(13, `
      ...........gg...
      ......rrrrgwEg..
      ..........gweg..
      ...........gg...`)
  },
  // Wider rims with corners.
  square: {
    down: art(13, `
      ....ggg..ggg....
      ...rgwEggEwgr...
      ....gwe..ewg....
      ....rgg..ggr....`),
    right: art(13, `
      ..........gggg..
      ......rrrrgwEg..
      ..........gweg..
      ..........rggr..`)
  },
  // The same rims in fine wire.
  thin: {
    down: art(13, `
      .....rr..rr.....
      ....rwErrEwr....
      ....rwe..ewr....
      .....rr..rr.....`),
    right: art(13, `
      ...........rr...
      .......rrrrwEr..
      ..........rwer..
      ...........rr...`)
  }
};

// Accessories: drawn over the head and the shoulders.
export const EXTRA = {
  ruff: { // a big pleated collar
    down: art(16, `
      ..12........21..
      .1212......2121.
      1212121221212121
      .12121212121212.
      ..222121212222..`),
    right: art(17, `
      ..12121221212...
      .1212121212121..
      ..212121212122..
      ....22222222....`),
    up: art(15, `
      ...1212121212...
      .11212121212121.
      1212121212121212
      .12121212121212.
      ..222222222222..`)
  },
  horns: {
    down: art(0, `
      1..1........1..1
      .111........111.
      ..11........11..
      ...1........1...`),
    right: art(0, `
      .....1..1.......
      .....111........
      .....11.........
      .....1..........`),
    up: art(0, `
      1..1........1..1
      .111........111.
      ..11........11..
      ...1........1...`)
  },
  scarf: {
    down: art(17, `
      ....12211221....
      ...1221122112...
      ..221122112211..
      ...1122112211...`),
    right: art(17, `
      ....1221122.....
      ....22112211....
      ....11221122....
      .....2211221....`),
    up: null
  },
  hood: { // worn on the head
    down: art(2, `
      .....333333.....
      ...3322222233...
      ..322111111223..
      .3211111111123..
      .32111....11123.
      .3211......1123.
      .321........123.
      .321........123.
      .321........123.
      .321........123.
      .321........123.
      .321........123.
      .321........123.
      .321........123.
      .3211......1123.
      .32111....11123.
      ..321111111123..
      ...3221331223...
      .....311113.....
      ......3..3......`),
    right: art(2, `
      .....333333.....
      ...3322222233...
      ..322111111123..
      .3211111111113..
      .3211111111.....
      .32111111.......
      .3211111........
      .3211111........
      .3211111........
      .3211111........
      .3211111........
      .3211111........
      .3211111........
      .3211111........
      .32111111.......
      .3211111111.....
      ..321111111113..
      ...32221111133..
      .....33333......`),
    up: art(2, `
      .....333333.....
      ...3322222233...
      ..322111111223..
      .32211111111223.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      .32111111111123.
      ..321111111123..
      ...3221111223...
      .....333333.....`)
  },
  hoodie: { // strings and a pocket
    down: art(20, `
      ......1..1......
      ......1..1......
      .....222222.....
      ....2......2....`)
  },
  hoodDown: { // lies on the shoulders
    down: art(17, `
      ...11......11...
      ..1221....1221..
      ...22......22...`),
    right: art(17, `
      ....111.........
      ...12221........
      ....222.........`),
    up: art(17, `
      ...1111111111...
      ..122222222221..
      ...1222222221...
      ....11222211....`)
  },
  collar: { // an open shirt collar
    down: art(17, `
      ....1......1....
      ...111....111...
      ....111..111....`),
    right: art(17, `
      .....111........
      ......1111......
      ........111.....`),
    up: art(17, `
      ....11111111....
      ...1111111111...`)
  },
  chain: { down: art(18, `
      .....1....1.....
      ......1111......`) },
  earring: { down: art(16, '..1.............'), right: art(16, '......1.........') },
  bud: { down: art(13, `
      ..1.............
      ..1.............
      ..11............`), up: art(13, `
      .............1..
      .............1..`) },
  mole: { down: art(16, '....1...........') },
  teeth: { down: art(17, '.......11.......'), right: art(17, '...........11...') },
  lanyard: { down: art(18, `
      ..........1.....
      .........1......
      .........1......
      .........1......
      .........2......`), right: art(18, `
      .........1......
      .........1......`) },
  logo: { down: art(20, `
      ...........1....
      ...........1....`) },
  tattoo: { down: art(21, `
      ..11............
      ..1.............`) },
  watch: { down: art(21, '............1...') },
  backpack: {
    down: art(18, `
      ...1........1...
      ...1........1...
      ...1........1...
      ...1........1...`),
    right: art(18, `
      ...1112.........
      ..11112.........
      ..11112.........
      ..11112.........
      ...111..........`),
    up: art(18, `
      ....11111111....
      ...1122222211...
      ...1211111121...
      ...1211111121...
      ...1222222221...
      ...1111111111...`)
  },
  trim: { // gold braid down the coat
    down: art(20, `
      ....1......1....
      ....2......2....
      ....1......1....
      .....2....2.....
      .....1....1.....`),
    right: art(21, `
      ........2.......
      ........1.......
      ........2.......`)
  }
};
EXTRA.scarf.up = EXTRA.scarf.down;
