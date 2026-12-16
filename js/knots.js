// The knots of the Craft House's guide shelf (the stopper knots, the square knot, the bowline),
// drawn and checked by ropekit.js (its top says how a knot is written). Every knot here must pass
// checkKnot; test/ropekit.test.js sees to it. Before a knot goes on the shelf a person ties it
// from the printed page: no code can do that check.
//
// Both stopper knots start alike (the long part of the rope comes in from far off the left edge,
// so it leaves the picture on the tablet's wide screen too; the loop is made to the right; the
// end crosses over the rope), so the figure-eight reads as "the overhand, with one more trip
// around the back".

import { ropeGuide } from './ropekit.js';

export const OVERHAND = {
  id: 'overhand', name: 'Overhand knot', box: [200, 140], crossings: 3, det: 3,
  ropes: [{
    marks: 'UOUOUO',
    pts: [[-70, 88], [24, 88], [60, 90], [100, 94], [140, 88], [160, 64], [150, 38], [116, 22], [78, 29], [58, 56], [56, 94], [64, 119], [88, 126], [104, 108], [117, 73], [154, 31], [173, 10]],
    snug: [[-70, 87], [30, 87], [65, 89], [93, 91], [121, 87], [135, 70], [128, 52], [104, 41], [78, 46], [64, 65], [62, 91], [69, 108], [85, 111], [94, 98], [104, 76], [131, 47], [164, 12]],
  }],
  steps: [
    { to: 3.5, title: 'Overhand knot', words: 'Lay your rope flat. You will move the end with the red tip.' },
    { to: 10.8, title: 'Make a loop', words: 'Curl the end up and around. Cross it over the rope.' },
    { title: 'Tuck it through', words: 'Bring the end under the rope, then up and out through the loop.' },
    { snug: true, title: 'Pull it snug', words: 'Pull both ends. You tied an overhand knot!' },
  ],
};

export const FIGURE_EIGHT = {
  id: 'figure-eight', name: 'Figure-eight knot', box: [200, 140], crossings: 4, det: 5,
  ropes: [{
    marks: 'OUOUOUOU',
    pts: [[-70, 86], [10, 86], [48, 86], [90, 88], [130, 84], [152, 54], [128, 22], [96, 30], [88, 60], [86, 92], [78, 116], [58, 122], [42, 106], [40, 84], [43, 58], [58, 43], [84, 43], [124, 52], [154, 54], [192, 52]],
    snug: [[-70, 82], [30, 82], [65, 82], [94, 83], [121, 80], [136, 60], [120, 38], [98, 43], [93, 64], [91, 86], [86, 102], [72, 106], [61, 95], [60, 80], [62, 62], [72, 52], [90, 52], [117, 58], [137, 60], [188, 58]],
  }],
  steps: [
    { to: 10, title: 'Figure-eight knot', words: 'Untie your knot. Make the same loop: the end crosses over the rope.' },
    { to: 14.1, title: 'Around the back', words: 'Take the end under the rope and back up, around it.' },
    { title: 'Into the loop', words: 'Poke the end into the loop: over its near side, under its far side.' },
    { snug: true, title: 'Pull it snug', words: 'Pull both ends. It looks like an 8: a figure-eight knot!' },
  ],
};

// The square knot (reef knot) joins two ropes: two half knots, the second the other way round.
// How it is tied, worked out before it was drawn: the green end is the busy one both times. First
// half ("right over left and under"): green, coming from the right, goes over yellow, under it,
// and comes up over it again on the left: over, under, over, three crossings in a row. Second
// half ("left over right and under"): green, now on the left, does the same going back to the
// right. So green meets yellow O U O O U O and yellow meets green U O U U O U; done right, the
// knot is two bights hooked through each other, each rope's two parts side by side on one side.
// Tie the second half like the first (green going under, over, under: U O U) and it is a granny.
// The check: linkSum is 0 for the square knot and 6 for the granny (ropekit.js says why).
// In the picture the first half is the bottom row of crossings and the second half the top row;
// yellow is laid in two goes (a curl, then back over the top), so each move is one end's.
export const SQUARE = {
  id: 'square', name: 'Square knot', box: [200, 140], crossings: 6, link: 0,
  seq: '1U 2O 3U 4U 5O 6U | 3O 2U 1O 6O 5U 4O +++---',
  ropes: [{
    marks: 'UOUUOU',
    pts: [[-70, 87], [20, 87], [50, 87], [80, 88], [100, 99], [120, 109], [138, 107], [150, 93], [152, 70], [150, 47], [138, 33], [120, 31], [100, 41], [80, 52], [50, 53], [12, 53]],
    snug: [[-70, 86], [36, 86], [64, 86], [86, 87], [100, 97], [114, 107], [127, 105], [136, 92], [137, 70], [136, 48], [127, 35], [114, 33], [100, 43], [86, 53], [64, 54], [24, 54]],
  }, {
    marks: 'OUOOUO', color: '#5fae7e', look: 'dots', ink: '#e4f6ea',
    pts: [[270, 87], [180, 87], [150, 87], [120, 88], [100.4, 98.8], [80, 109], [62, 107], [50, 93], [48, 70], [50, 47], [62, 33], [80, 31], [100.4, 41.2], [120, 52], [150, 53], [188, 53]],
    snug: [[270, 86], [164, 86], [136, 86], [114, 87], [100.4, 96.8], [86, 107], [73, 105], [64, 92], [63, 70], [64, 48], [73, 35], [86, 33], [100.4, 43.2], [114, 53], [136, 54], [176, 54]],
  }],
  steps: [
    { to: [8.6, 1.1], title: 'Square knot', words: 'Two ropes. Curl the yellow end up. The green end comes from the right.' },
    { to: [8.6, 5.85], title: 'Right over left', words: 'Green goes over the yellow end, then under yellow.' },
    { to: [15, 5.85], title: 'Bend yellow back', words: 'Bend the yellow end back over the top, out to the left.' },
    { to: [15, 9.9], title: 'Left over right', words: 'Green comes up over both yellow parts.' },
    { title: 'And under', words: 'Tuck green under yellow, then out over the yellow curve.' },
    { snug: true, title: 'Pull it snug', words: 'Pull all four ends. Each rope\'s two parts lie side by side. Square knot!' },
  ],
};

// The bowline: a loop at the end of one rope that does not slip. How it is tied, worked out before
// it was drawn (the rabbit story): a small hole is made in the rope with the long part (the tree)
// underneath, so where the hole closes the long part goes under; the end (the rabbit) comes up out
// of the hole (under the hole's near side, over its far side), runs around behind the tree (under
// it) and goes back down the hole (over the rope beside the tree, over the hole's side, under its
// near side again). It stops inside the big loop, beside the loop's own side. Along the rope that
// is the sequence below: seven crossings. The same thing seen as a sheet bend, as a second proof:
// the last strand of the hole runs under one leg of the end, over the tree and under the other
// leg; the hole's far side lies over both legs. The checks: the sequence (`seq`), and the end
// shut inside the loop (`inside`). The picture stands the way the story is told: the long part (the
// tree) comes down from the top of a taller picture, the hole is beside its foot and the big loop
// hangs below, so the rabbit's up, around and down are up, around and down on the page. The hole
// cannot be drawn smaller: two strands pass through it, a rope's width apart.
export const BOWLINE = {
  id: 'bowline', name: 'Bowline', box: [180, 235], crossings: 7, inside: true,
  seq: '1O 2U 3U 4O 5O 6U 2O 7U 5U 6O 1U 7O 3O 4U +-++--+',
  ropes: [{
    marks: 'OUUOOUOUUOUOOU',
    pts: [[65, -80], [65, -10], [65, 18], [65, 48], [65, 76], [65, 112], [68, 128], [81, 138], [101, 141], [123, 137], [135, 122], [138, 104], [132, 86], [116, 76], [93, 73], [65, 77], [36, 85], [21, 99], [15, 125], [15, 160], [31, 196], [65, 218], [108, 222], [145, 208], [162, 187], [154, 165], [135, 151], [117, 140], [109, 118], [102, 96], [97, 74], [91, 52], [87, 34], [78, 19], [65, 13], [51, 19], [41, 34], [37, 54], [35, 70], [37, 86], [47, 104], [65, 112], [77, 118], [82, 128], [83, 140], [86, 165], [90, 186]],
    snug: [[65, -80], [65, -10], [65, 24], [65, 52], [65, 78], [65, 111], [68, 127], [80, 138], [99, 141], [119, 137], [130, 122], [133, 105], [128, 89], [114, 79], [93, 76], [65, 79], [37, 86], [23, 99], [17, 124], [17, 156], [32, 190], [65, 211], [107, 215], [142, 202], [159, 183], [151, 163], [133, 151], [115, 140], [108, 118], [102, 97], [97, 77], [90, 60], [85, 48], [77, 37], [65, 33], [53, 37], [45, 48], [40, 62], [37, 74], [38, 87], [48, 103], [65, 111], [76, 116], [81, 127], [82, 140], [85, 160], [89, 178]],
  }],
  steps: [
    { to: 25.5, title: 'Bowline', words: 'Make a hole: the rope crosses over the long part. Then a big loop.' },
    { to: 31.3, title: 'Up the hole', words: 'The rabbit, your red end, comes up out of the hole.' },
    { to: 37, title: 'Around the tree', words: 'It runs around behind the tree: the long part of the rope.' },
    { title: 'Back down the hole', words: 'Then it hops back down the hole, next to itself.' },
    { snug: true, title: 'Pull it snug', words: 'Hold the end and the loop. Pull the long part. A bowline!' },
  ],
};

/** The guide "Overhand and figure-eight": two stopper knots, the second built on the first. */
export const stopperKnotsGuide = () => ropeGuide({ id: 'stopper-knots', title: 'Overhand and figure-eight', icon: '🪢', knots: [OVERHAND, FIGURE_EIGHT] });

/** The guide "Square knot": two ropes joined, right over left, then left over right. */
export const squareKnotGuide = () => ropeGuide({ id: 'square-knot', title: 'Square knot', icon: '🪢', knots: [SQUARE], need: 'Two ropes or thick cords, best in two colors.', label: 'two ropes or thick cords', note: 'best in two colors', second: SQUARE.ropes[1] });

/** The guide "Bowline": a loop that does not slip, by the rabbit, the hole and the tree. */
export const bowlineGuide = () => ropeGuide({ id: 'bowline', title: 'Bowline', icon: '🪢', knots: [BOWLINE], need: 'A piece of rope or thick cord, about as long as both your arms.', note: 'about as long as both your arms' });
