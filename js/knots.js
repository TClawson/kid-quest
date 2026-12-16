// The knots of the Craft House's guide shelf, drawn and checked by ropekit.js (its top says how a
// knot is written). Every knot here must pass checkKnot; test/ropekit.test.js sees to it. Before
// a knot goes on the shelf a person ties it from the printed page: no code can do that check.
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

/** The guide "Overhand and figure-eight": two stopper knots, the second built on the first. */
export const stopperKnotsGuide = () => ropeGuide({ id: 'stopper-knots', title: 'Overhand and figure-eight', icon: '🪢', knots: [OVERHAND, FIGURE_EIGHT] });
