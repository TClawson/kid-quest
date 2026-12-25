// Real fish facts for the fish book, and how much each fish weighs. Pure data and logic, no DOM.
//
// Taylor (2026-11-16): the fishing game should teach the kids about their fish. Every fish
// weighs what its real kind weighs, in pounds; the fish book says what's small, typical and a
// trophy for it, marks each catch, and has a few short paragraphs of true facts.
//
// How a catch gets its weight: the game gives each fish a hidden size (0 to 1, up to 1.6 for a
// trophy far out in deep water, see fishing.js maxSizeAt). That size still runs everything in the
// game (the bite, the fight, the points), so a swordfish isn't 500 times harder to land than a
// herring. weightFor turns it into pounds along the real fish's own range: a size of 0.4 is the
// typical weight, 0.15 is where small ends, 0.85 is where trophies start, and 1.6 is near the
// biggest ever caught. The game makes most fish typical, small ones near the shore and trophies
// rare and far out, about like real life (a regular rod lands a trophy about 1 time in 10).
//
// The fish on the Goo Crater, Lava Lake, Candy Pond and Star Lake maps are pretend. Each has a
// real cousin: it weighs what the cousin weighs, and its page teaches about the cousin.
//
// Sources: NOAA Fisheries species pages, FishBase, state wildlife agencies (Alaska ADF&G,
// Florida FWC, Minnesota DNR), the IGFA world records, Florida Museum, Georgia Aquarium.

/**
 * w: [smallest, small up to, typical, trophy from, near the biggest] in pounds.
 * biggest: the biggest ever caught on a rod (only where the record is well known).
 * where / eats / wow: a short paragraph each.
 */
export const REAL_FISH = {
  bluegill: {
    name: 'Bluegill', w: [0.06, 0.2, 0.4, 1, 4],
    biggest: '4 lb 12 oz, Alabama, 1950',
    where: 'Bluegills live in calm, warm lakes and ponds all over North America. They like shallow water near weeds, docks and fallen trees, where they can hide from bigger fish. They swim in groups called schools.',
    eats: 'Bugs! Bluegills eat insects, insect larvae, tiny shrimp-like animals, snails and fish eggs. They suck food in with a quick pop of their small mouths.',
    wow: 'In spring, the males sweep out round nests in the sand with their tails, side by side like a honeycomb. A dad bluegill guards the eggs and the babies, and chases away fish much bigger than himself.',
  },
  smallmouth: {
    name: 'Smallmouth bass', w: [0.3, 0.75, 1.5, 4, 10],
    biggest: '11 lb 15 oz, Dale Hollow Lake, Tennessee and Kentucky, 1955',
    where: 'Smallmouth bass like clear, cool water with rocks: rocky lakes, rivers and streams across much of North America. They hang around boulders and gravel where crayfish hide.',
    eats: 'Crayfish are their favorite food. They also eat small fish, insects and frogs.',
    wow: 'Anglers say a smallmouth fights harder for its size than almost any other fish. When it is hooked, it often jumps right out of the water and shakes its head. Their eyes can be bright red.',
  },
  largemouth: {
    name: 'Largemouth bass', w: [0.4, 1, 2.5, 8, 20],
    biggest: '22 lb 4 oz, Georgia, 1932 (tied in Japan, 2009)',
    where: 'Largemouth bass live in warm lakes, ponds and slow rivers all over the United States. They wait in weeds, lily pads and sunken logs to ambush prey.',
    eats: 'Almost anything that fits in their huge mouths: fish, crayfish, frogs, even mice, snakes and baby ducks.',
    wow: 'A largemouth can open its mouth so wide that it swallows prey nearly half as long as its own body. It is the most popular fish to catch in America, and the state fish of four states. The world record has stood since 1932!',
  },
  pike: {
    name: 'Northern pike', w: [0.8, 2, 5, 15, 45],
    biggest: '55 lb 1 oz, Germany, 1986',
    where: 'Northern pike live in cool lakes and rivers all around the top of the world: Canada, the northern United States, Europe and Asia. They hide in weeds, perfectly still, waiting.',
    eats: 'Mostly other fish, including smaller pike! They also grab frogs, mice and ducklings from the surface.',
    wow: 'A pike can shoot forward from a standstill faster than you can blink. Its mouth has hundreds of sharp teeth that point backward, so slippery prey can only go one way: down. People in England have called pike "water wolves".',
  },
  channelcat: {
    name: 'Channel catfish', w: [0.5, 1, 3, 15, 50],
    biggest: '58 lb, Santee-Cooper Reservoir, South Carolina, 1964',
    where: 'Channel catfish live in rivers, lakes and ponds across most of North America. They rest near the bottom by logs, rocks and holes in the bank, and come out to feed at night.',
    eats: 'Nearly anything: insects, snails, crayfish, small fish, seeds and plants, even dead things on the bottom. They are the cleanup crew of the lake.',
    wow: 'A catfish is like a swimming tongue! It has taste buds all over its skin, from its whiskers to its tail. That means it can taste food in muddy water in the dark, without seeing it at all.',
  },
  goldentrout: {
    name: 'Golden trout', w: [0.1, 0.25, 0.6, 2, 9],
    biggest: '11 lb, Cooks Lake, Wyoming, 1948',
    where: 'Golden trout first lived only in a few cold streams high in California\'s Sierra Nevada mountains, more than 2 miles above the sea. People carried them to high mountain lakes in other western states.',
    eats: 'Mostly insects: ants, beetles and the larvae of flies that live in mountain streams. The summer up there is short, so they eat a lot while they can.',
    wow: 'It is California\'s state fish. Because the high-mountain summer is so short, golden trout grow very slowly. A 6 year old golden trout may still be shorter than a pencil.',
  },
  roach: {
    name: 'Roach', w: [0.05, 0.15, 0.4, 1.5, 4],
    where: 'Roach live in lakes, slow rivers and canals all over Europe and into Asia. They swim in big schools and can live in water too murky for many other fish.',
    eats: 'Insect larvae, snails, tiny water animals and water plants.',
    wow: 'Roach are one of the most common fish in Europe and one of the first fish many kids there ever catch. You can tell a roach by its bright red eyes. Herons, otters and pike all love to eat them.',
  },
  perch: {
    name: 'European perch', w: [0.08, 0.25, 0.6, 2, 5],
    where: 'Perch live in lakes and rivers across Europe and northern Asia. Young perch swim in schools near weeds. Big ones are loners that hunt in deeper water.',
    eats: 'Young perch eat tiny water animals and insects. Bigger ones eat other fish, including small perch.',
    wow: 'Perch have a sharp, spiky fin on their backs that they raise when they are scared. The stripes on their sides work like camouflage, blending in with the stems of water weeds.',
  },
  tench: {
    name: 'Tench', w: [0.3, 1, 3, 7, 14],
    where: 'Tench live in still, weedy, muddy water in Europe and Asia: lakes, ponds and old moats. They stay near the bottom.',
    eats: 'Snails, worms, insect larvae and other small animals they dig out of the mud.',
    wow: 'Tench can live in water with very little oxygen that would kill most fish, and they can sleep through the winter buried in mud. Long ago people called it the "doctor fish" because they believed its slime could heal other fish. It can\'t, but the name stuck.',
  },
  eel: {
    name: 'European eel', w: [0.2, 0.5, 1.5, 4, 10],
    where: 'European eels grow up in rivers, lakes and even moats all over Europe. But they are all born in one faraway place: the Sargasso Sea, in the middle of the Atlantic Ocean.',
    eats: 'Worms, insects, snails, crabs and small fish. They hunt mostly at night.',
    wow: 'Baby eels drift across the Atlantic, thousands of miles, to reach Europe. Many years later the grown-ups swim all the way back to the Sargasso Sea to lay their eggs. Eels can even wriggle across wet grass to reach a new pond. Sadly, they are now critically endangered.',
  },
  carp: {
    name: 'Common carp (and koi)', w: [1, 3, 10, 25, 80],
    where: 'Carp first came from Europe and Asia and now live in lakes and slow rivers almost everywhere. Koi are carp that people in Japan bred for bright colors, like red, gold and white, to keep in garden ponds.',
    eats: 'Carp root around in the mud for insect larvae, snails, worms, seeds and plants. They stir up so much mud that the water gets cloudy.',
    wow: 'Carp can grow very big and live a very long time. Pet koi often live 25 to 35 years, and some much longer. People have kept carp in ponds for over 2,000 years, so a royal carp in a castle moat is just right.',
  },
  sergeantmajor: {
    name: 'Sergeant major', w: [0.03, 0.1, 0.3, 0.6, 1],
    where: 'Sergeant majors live on coral reefs and rocky shores in warm parts of the Atlantic Ocean, including the Caribbean and Florida. They swim in groups in shallow water.',
    eats: 'Tiny floating animals called plankton, algae, and small shrimp and crabs.',
    wow: 'They are named for their black stripes, which look like the stripes on an army sergeant\'s sleeve. When a dad guards his patch of purple eggs, he turns dark blue, and chases away fish (and divers!) much bigger than he is.',
  },
  snapper: {
    name: 'Red snapper', w: [0.5, 2, 6, 15, 45],
    where: 'Red snapper live in the warm Gulf of Mexico and along the Atlantic coast of the southern United States. They like the bottom near reefs, rocks, shipwrecks and oil rigs.',
    eats: 'Fish, shrimp, crabs, squid and worms.',
    wow: 'Red snapper can live for more than 50 years. Their name comes from the way they snap their jaws, and they have sharp teeth to match.',
  },
  bonefish: {
    name: 'Bonefish', w: [0.5, 2, 4, 10, 15],
    where: 'Bonefish live on shallow, sandy flats in warm seas, like the Bahamas and the Florida Keys. They come into water so shallow that their tails stick up into the air while they dig for food.',
    eats: 'Crabs, shrimp, clams and worms that they root out of the sand with their noses.',
    wow: 'Anglers call them "gray ghosts" because their silver sides reflect the water and make them almost invisible. When hooked, a bonefish races off so fast it can pull out 100 yards of fishing line in seconds. It is named for being very bony inside.',
  },
  barracuda: {
    name: 'Great barracuda', w: [1, 3, 10, 30, 80],
    biggest: '85 lb, Christmas Island, 1992',
    where: 'Great barracudas live in warm oceans all around the world, from coral reefs to open water. Young ones hide among mangrove roots and sea grass.',
    eats: 'Fish! They hunt by sight and pick out anything shiny or flashing.',
    wow: 'A barracuda can burst forward at about 35 miles an hour. It has two rows of fang-like teeth, and it often swims right up close to divers out of curiosity. It looks scary, but it almost never bothers people.',
  },
  grouper: {
    name: 'Goliath grouper', w: [5, 30, 150, 400, 650],
    biggest: '680 lb, Fernandina Beach, Florida, 1961',
    where: 'Goliath groupers live in warm Atlantic water, from Florida and the Gulf of Mexico to Brazil. Young ones grow up in mangrove lagoons for about five years before moving out to reefs and shipwrecks.',
    eats: 'Crabs, lobsters, fish, octopus, and sometimes small sea turtles. They swallow their food whole.',
    wow: 'A goliath grouper can grow longer than a grown-up is tall and weigh as much as a small piano. It opens its giant mouth so fast that it sucks prey right in. It even makes a deep booming sound with its body to warn other fish away. In the U.S. they are protected, so any caught must be let go.',
  },
  puffer: {
    name: 'Pufferfish', w: [0.1, 0.3, 1, 3, 10],
    where: 'There are more than 100 kinds of pufferfish. Most live in warm oceans, around reefs, lagoons and sea grass. A few live in fresh water.',
    eats: 'Snails, clams, crabs, sea urchins and coral. Their teeth grow together into a beak strong enough to crack shells.',
    wow: 'When a pufferfish is scared, it gulps water fast and blows up into a ball two or three times its size, too big and prickly to swallow. Most kinds are also poisonous. Their beak never stops growing, so they have to keep crunching hard food to wear it down.',
  },
  bluetang: {
    name: 'Regal blue tang', w: [0.05, 0.2, 0.5, 1, 1.5],
    where: 'Regal blue tangs live on coral reefs in the warm Indian and Pacific Oceans. They swim in open water above the reef and dart into cracks in the coral when danger comes.',
    eats: 'Mostly plankton, plus some algae nibbled off the reef.',
    wow: 'Dory from the movies is a regal blue tang! Tangs are a kind of surgeonfish: each one has a razor-sharp spine near its tail, like a doctor\'s scalpel. When scared, a tang may wedge into the coral and lie on its side as if it were dead.',
  },
  parrotfish: {
    name: 'Parrotfish', w: [0.3, 1, 3, 10, 40],
    where: 'Parrotfish live on coral reefs in warm oceans around the world. There are about 90 kinds, many of them painted in bright greens, blues and pinks.',
    eats: 'Algae that grows on coral and rocks. Their teeth are fused into a beak like a parrot\'s, which they use to scrape and chomp the reef.',
    wow: 'Parrotfish grind up the coral they bite and poop it out as fine white sand. One big parrotfish can make hundreds of pounds of sand a year, so a lot of the white sand on tropical beaches came out of a parrotfish! At night, some sleep inside a bubble of slime they blow around themselves.',
  },
  angelfish: {
    name: 'Queen angelfish', w: [0.1, 0.4, 1.5, 3, 4],
    where: 'Queen angelfish live on coral reefs in the warm western Atlantic, from Florida and the Bahamas through the Caribbean to Brazil.',
    eats: 'Mostly sponges! They also nibble algae, jellyfish and coral.',
    wow: 'A queen angelfish has a blue spot on its forehead with tiny bright dots around it, like a crown. Young queen angelfish set up "cleaning stations" where they pick the pests off bigger fish.',
  },
  moray: {
    name: 'Green moray eel', w: [2, 6, 15, 35, 60],
    where: 'Green morays live in the warm Atlantic, in coral reefs, rocks and mangroves from Florida and the Caribbean to Brazil. They spend the day hiding in holes with just their heads poking out.',
    eats: 'Fish, octopus, shrimp and crabs. They hunt at night by smell.',
    wow: 'A green moray isn\'t really green! Its skin is dark brown, and it is covered in a coat of yellow slime that protects it from parasites. Brown under yellow looks green. Morays also have a second set of jaws in their throats that shoots forward to grab food and pull it down. Opening and closing the mouth is how they breathe.',
  },
  nurseshark: {
    name: 'Nurse shark', w: [10, 40, 150, 250, 330],
    where: 'Nurse sharks live in warm, shallow Atlantic and eastern Pacific water, around reefs, rocks and mangroves. In the daytime they often rest in piles on the sea floor or in caves.',
    eats: 'Lobsters, crabs, shrimp, octopus, sea urchins and small fish. They find food with the two whisker-like barbels on their noses.',
    wow: 'A nurse shark sucks its food in like a vacuum cleaner, with a slurping sound that may have given it its name. Unlike many sharks, it can rest on the bottom without swimming, because it pumps water over its gills. Nurse sharks are slow and calm, but they have a strong bite, so always leave them alone.',
  },
  swordfish: {
    name: 'Swordfish', w: [20, 50, 120, 400, 1100],
    biggest: '1,182 lb, Chile, 1953',
    where: 'Swordfish roam the open oceans of the whole world, from warm tropical seas to cooler water. In the daytime they dive deep, more than 1,000 feet down into the cold and dark, and come up at night.',
    eats: 'Squid and fish, like mackerel and herring.',
    wow: 'A swordfish has a special heater beside its eyes that keeps its eyes and brain warm, so it can see well even in icy deep water. It uses its sword to slash at prey, not to stab it. Grown-up swordfish have no scales and no teeth at all.',
  },
  piranha: {
    name: 'Red-bellied piranha', w: [0.1, 0.4, 1, 2.5, 7],
    where: 'Red-bellied piranhas live in rivers, lakes and flooded forests of South America, including the Amazon. They swim in groups called shoals.',
    eats: 'Insects, worms, small fish, fruit and seeds, and dead animals. They are more scavengers than hunters.',
    wow: 'Piranhas have a scary name, but they mostly swim in groups to keep from being eaten themselves, by river dolphins, caimans and big birds. They talk to each other with barking and drumming sounds. When a piranha loses teeth, it grows a whole new row on one side of its jaw at once.',
  },
  pacu: {
    name: 'Tambaqui (pacu)', w: [1, 4, 12, 30, 60],
    where: 'Tambaqui live in the Amazon and Orinoco rivers of South America. When the rivers flood every year, they swim right into the drowned forest.',
    eats: 'Fruits, nuts and seeds that drop from the trees into the water, plus insects and plankton.',
    wow: 'Pacu are close cousins of piranhas, but they have flat, square teeth a lot like your back teeth (molars)! They crack open hard nuts and seeds. The seeds they swallow come out in their poop far away, so they help plant new trees in the forest.',
  },
  oscar: {
    name: 'Oscar', w: [0.2, 0.6, 1.5, 2.5, 3.5],
    where: 'Oscars live in slow rivers, lakes and flooded forests of the Amazon in South America. Many people also keep them as pets in big aquariums.',
    eats: 'Small fish, insects, crayfish, worms, and sometimes fruit.',
    wow: 'Oscars have a black spot ringed in orange near their tails that looks like a big eye. It may trick a hungry fish into biting the wrong end. Pet oscars learn to know their owners and beg for food at the glass, so people call them "water puppies".',
  },
  payara: {
    name: 'Payara (vampire fish)', w: [0.5, 1.5, 4, 12, 30],
    where: 'Payara live in fast, rocky parts of rivers in the Amazon and Orinoco basins of South America. They wait near rapids for prey to be swept past.',
    eats: 'Other fish, including piranhas! They hunt by speeding out to grab fish passing in the current.',
    wow: 'A payara has two giant fangs that stick up from its bottom jaw. They are so long that when it closes its mouth, they slide into sockets in its upper jaw. It uses them to stab fish before swallowing them.',
  },
  redtail: {
    name: 'Redtail catfish', w: [3, 10, 25, 70, 140],
    biggest: '123 lb 7 oz, Brazil, 2010',
    where: 'Redtail catfish live in big rivers in the Amazon and Orinoco basins of South America. They stay near the bottom of deep channels and in flooded forest.',
    eats: 'Fish, crabs, fruit and seeds that fall in the water, and dead animals on the bottom.',
    wow: 'Redtails are easy to spot: a dark back, a white stripe along the side, and a bright red-orange tail. Pet stores sometimes sell baby redtails, but they grow longer than a grown-up is tall, way too big for a home aquarium. Public aquariums get asked to take so many that they often have to say no.',
  },
  peacockbass: {
    name: 'Speckled peacock bass', w: [0.5, 2, 5, 15, 27],
    where: 'Peacock bass live in warm rivers and lakes of the Amazon and Orinoco basins in South America. A smaller kind was brought to south Florida, where they live in canals.',
    eats: 'Other fish. They are fierce hunters that chase prey through the water.',
    wow: 'A peacock bass has a spot on its tail ringed in gold, like the eyes on a peacock\'s feathers. Both parents guard their babies together, and a peacock bass hits a lure so hard that anglers say it is like being hit by a train. It is not really a bass at all: it is a cichlid, a cousin of the oscar.',
  },
  herring: {
    name: 'Pacific herring', w: [0.05, 0.12, 0.25, 0.5, 1],
    where: 'Pacific herring live in the cold north Pacific Ocean, from California to Alaska and across to Japan. They swim in giant schools that can hold millions of fish.',
    eats: 'Plankton: tiny shrimp-like animals and fish eggs drifting in the water.',
    wow: 'Scientists found that herring make little ticking sounds by letting bubbles out of their bottoms! They may use the sound to keep their school together in the dark. In spring, herring lay so many sticky eggs on kelp and eelgrass that the sea along the shore turns milky white. Whales, seals, eagles and salmon all feast on them.',
  },
  dollyvarden: {
    name: 'Dolly Varden', w: [0.2, 0.6, 1.5, 5, 20],
    where: 'Dolly Varden live in cold, clear streams, lakes and coastal waters of Alaska and the north Pacific. Some live their whole lives in streams. Others go out to sea and come back.',
    eats: 'Insects, small fish, and salmon eggs. They follow the salmon upstream to eat the eggs that drift loose.',
    wow: 'Dolly Varden are named after a character in a Charles Dickens book who wore a dress with bright pink spots. The fish has pink and red spots on its sides, just like her dress. It is a char, a close cousin of trout.',
  },
  sockeye: {
    name: 'Sockeye salmon', w: [2, 4, 6, 10, 15],
    biggest: '15 lb 3 oz, Kenai River, Alaska, 1987',
    where: 'Sockeye salmon hatch in rivers and lakes in Alaska and the north Pacific, spend a few years in the ocean, then swim all the way back to the very stream where they were born. Bristol Bay in Alaska has the biggest sockeye run in the world.',
    eats: 'Plankton, tiny shrimp-like animals. They strain food from the water with combs on their gills.',
    wow: 'Sockeye find their way home by smell! When they head upstream to lay eggs, their silver bodies turn bright red and their heads turn green. They lay their eggs and then die, and their bodies feed bears, eagles, and even the trees by the river.',
  },
  lingcod: {
    name: 'Lingcod', w: [2, 6, 12, 30, 75],
    where: 'Lingcod live along the rocky Pacific coast, from Baja California to Alaska. They sit on the bottom among rocks and kelp, waiting for prey.',
    eats: 'Fish, squid, octopus and crabs. Big lingcod even eat smaller lingcod.',
    wow: 'A lingcod is not a real cod at all: it\'s a greenling. Some lingcod have meat that is bright blue-green, which turns white when it\'s cooked. The dads guard their eggs for weeks, fighting off anything that comes near.',
  },
  halibut: {
    name: 'Pacific halibut', w: [5, 15, 30, 100, 450],
    biggest: '459 lb, Dutch Harbor, Alaska, 1996',
    where: 'Pacific halibut live on the sea floor in the cold north Pacific, from California to Alaska and Japan. They lie flat on the bottom with their dark side up so they blend in.',
    eats: 'Fish, crabs, octopus and clams. They surprise prey from where they lie on the sand.',
    wow: 'A baby halibut swims upright like other fish, with an eye on each side. As it grows, its left eye slowly moves across the top of its head to the right side! Then it lies flat for the rest of its life. Big halibut are called "barn doors" and can be longer than a grown-up is tall. The really big ones are almost all females.',
  },
  kingsalmon: {
    name: 'King salmon (Chinook)', w: [5, 12, 20, 40, 95],
    biggest: '97 lb 4 oz, Kenai River, Alaska, 1985',
    where: 'King salmon are born in rivers around the north Pacific, from California to Alaska and Russia. They live in the ocean for several years, then swim back up their home river to lay eggs.',
    eats: 'In the ocean they eat herring, squid and other fish. Babies in the river eat insects.',
    wow: 'Kings are the biggest salmon in the world, and Alaska\'s state fish. Some kings in Alaska\'s Yukon River swim almost 2,000 miles upstream, farther than from Alaska to California, without eating along the way.',
  },
  rainbowtrout: {
    name: 'Rainbow trout', w: [0.3, 0.8, 2, 6, 25],
    where: 'Rainbow trout first lived in the cold rivers of the American West, from Mexico up to Alaska. Today they swim in cool streams and lakes all over the world.',
    eats: 'Insects that fall on the water or crawl along the bottom, little crayfish, and small fish.',
    wow: 'A rainbow trout has a pink stripe down its side that shines like a rainbow. Some rainbow trout swim out to the ocean, grow huge and silver, and come back up the river: those are called steelhead. Trout can leap up small waterfalls to get upstream.',
  },
  roundtail: {
    name: 'Roundtail chub', w: [0.2, 0.5, 1, 2, 5],
    where: 'Roundtail chubs live in the rocky, fast rivers of the Colorado River country: Arizona, Utah, Colorado, New Mexico and Wyoming.',
    eats: 'Insects, snails, algae and small fish. They hunt in the swirling water behind big rocks.',
    wow: 'Roundtail chubs are minnows, but big ones are as long as your arm. In spring the males turn orange-red on their fins and bellies. They have lived in the canyons for millions of years, long before trout came to the West.',
  },
  cutthroat: {
    name: 'Cutthroat trout', w: [0.3, 0.8, 2, 5, 41],
    biggest: '41 lb, Pyramid Lake, Nevada, 1925',
    where: 'Cutthroat trout live in cold, clear streams and lakes of the Rocky Mountains and the American West. There are many kinds, each from its own river.',
    eats: 'Insects, freshwater shrimp and small fish.',
    wow: 'Cutthroat trout are named for the bright red-orange slash under their jaw. They are the state fish of six western states, more than any other fish! The Lewis and Clark explorers wrote about them in 1805.',
  },
  longnosegar: {
    name: 'Longnose gar', w: [0.5, 2, 5, 15, 50],
    where: 'Longnose gar live in slow rivers and lakes across much of North America, from Canada down to the Rio Grande in Texas.',
    eats: 'Small fish. A gar floats very still like a stick, then snaps sideways with its long, toothy snout.',
    wow: 'Gar are living fossils: fish like them swam with the dinosaurs! Their scales are so hard that people once used them as arrowheads. A gar can gulp air from the top of the water, so it can live in warm, muddy water other fish can\'t.',
  },
  pikeminnow: {
    name: 'Colorado pikeminnow', w: [1, 3, 8, 20, 80],
    where: 'Colorado pikeminnows live only in the Colorado River and its big canyon rivers, like the Green River and the San Juan, in the American Southwest.',
    eats: 'Other fish. It is the top hunter of its river.',
    wow: 'The Colorado pikeminnow is the biggest minnow in North America. Long ago they grew as long as a person and swam hundreds of miles up the canyons to lay eggs. They are endangered now, so people who catch one let it go right away.',
  },
  flathead: {
    name: 'Flathead catfish', w: [3, 10, 25, 60, 123],
    biggest: '123 lb, Elk City Reservoir, Kansas, 1998',
    where: 'Flathead catfish live in big rivers in the middle of North America, from the Great Lakes down to Mexico. By day they hide in deep holes, under logs and in caves in the riverbank.',
    eats: 'Live fish, crayfish and frogs. Flatheads like their food alive, not old.',
    wow: 'A flathead has a wide, flat head like a shovel, and a big one can weigh more than a grown-up! Some people catch them by hand: they reach into a hole in the riverbank and let the catfish bite their arm. That\'s called noodling.',
  },
  // Zion Canyon: the Virgin River's own fish
  spinedace: {
    name: 'Virgin spinedace', w: [0.01, 0.02, 0.04, 0.07, 0.12],
    where: 'Virgin spinedace live only in the Virgin River and the streams that run into it, in Utah, Arizona and Nevada. They like cool pools under banks and rocks. You can see them flash by in the river in Zion National Park.',
    eats: 'Mostly insects. It darts up to grab bugs from the top of the water, like a tiny trout.',
    wow: 'It is named for the two sharp spines in the fin on its back. A spinedace is only about as long as your hand and lives about three years, but it is tough: its river can turn from a trickle to a roaring brown flood in one afternoon.',
  },
  virginchub: {
    name: 'Virgin River chub', w: [0.05, 0.2, 0.5, 1.2, 3],
    where: 'This chub lives in just one river system on Earth: the Virgin River and the Muddy River that joined it, in Utah, Arizona and Nevada. It hides in deep, fast water by big boulders.',
    eats: 'Almost anything: insects, bits of plants, algae and smaller fish. It is the top hunter among the river\'s own fish.',
    wow: 'It is built like a little torpedo, with a tail as thin as a pencil just before the fin, so the current slides right past it. In spring the dads turn bright orange on their fins and bellies. It is endangered, so people work hard to keep its river safe.',
  },
  bonneville: {
    name: 'Bonneville cutthroat trout', w: [0.2, 0.6, 1.5, 4, 16],
    where: 'Bonneville cutthroats live in cold, clear streams and lakes, most of them in Utah. A few swim in the streams of Zion National Park.',
    eats: 'Insects that drift by or fall in. Big ones eat smaller fish too.',
    wow: 'This is Utah\'s state fish! It is named after Lake Bonneville, a huge Ice Age lake that once covered much of Utah. Long ago people thought there were hardly any left. Then in the 1970s some were found hiding in small mountain streams, and now they are back in many rivers.',
  },
  browntrout: {
    name: 'Brown trout', w: [0.3, 0.8, 2, 7, 44],
    biggest: '44 lb 5 oz, New Zealand, 2020',
    where: 'Brown trout come from Europe and western Asia. People carried them to rivers all over the world, and a few live in the Virgin River in Zion. They hide under banks and logs and come out when it gets dark.',
    eats: 'Insects when they are small. Big ones hunt fish, crayfish, frogs and even mice that fall in!',
    wow: 'A trout\'s spots are like freckles: no two brown trout have the same ones. In fall the big males grow a hooked jaw called a kype, to show off and to push each other around.',
  },
  desertsucker: {
    name: 'Desert sucker', w: [0.1, 0.3, 0.7, 1.5, 3],
    where: 'Desert suckers live in rocky rivers of the American Southwest. In Utah they live only in the Virgin River and its streams, and there are lots of them in Zion.',
    eats: 'Algae, the green slime on rocks, and the little bugs in it. Its bottom lip has a hard edge like a spatula, and it scrapes its dinner right off the stones.',
    wow: 'A desert sucker brushes the river\'s rocks clean all day long. Its mouth is on the bottom of its head, so it can eat without ever looking up. In spring it puts on orange and black racing stripes!',
  },
  woundfin: {
    name: 'Woundfin', w: [0.01, 0.012, 0.016, 0.025, 0.045],
    where: 'Woundfins live in only one place in the whole world: a short piece of the Virgin River where Utah, Arizona and Nevada meet. They like shallow, fast, sandy, muddy water that other fish can\'t stand.',
    eats: 'Insects, algae, seeds and little bits of plants.',
    wow: 'This tiny silver fish is one of the rarest fish on Earth, and only about as long as a finger. It has no scales, just smooth, leathery skin, and a sharp spine in its back fin that gave it its name. Helpers raise baby woundfins and let them go in the river, so if you meet one, let it go gently!',
  },
  razorback: {
    name: 'Razorback sucker', w: [1, 2, 4, 8, 13],
    where: 'Razorback suckers live in the big rivers of the Colorado River country, and in Lake Mead, where the Virgin River ends. They have been there for more than 3 million years.',
    eats: 'Insects, plankton and bits of plants, picked up from the river bottom with a mouth that points down.',
    wow: 'It has a sharp hump behind its head, like the keel of a boat turned upside down. It can grow 3 feet long and live more than 40 years, so an old one may be older than your mom or dad! It is endangered, so people raise baby razorbacks and put them back in the rivers.',
  },
  yellowtail: {
    name: 'Yellowtail snapper', w: [0.2, 0.6, 1.5, 4, 9],
    where: 'Yellowtail snappers live around the coral reefs of Florida, the Bahamas and the Caribbean. Grown-ups swim in small groups above the reef. The little ones grow up in beds of seagrass close to the shore.',
    eats: 'Crabs, shrimp, worms, squid and small fish. They do most of their hunting at night.',
    wow: 'A bright yellow stripe runs from its nose all the way to its tail, and that is how it got its name. Most snappers stay down near the bottom, but yellowtails like to swim up in the open water over the reef.',
  },
  hogfish: {
    name: 'Hogfish', w: [0.3, 1, 3, 9, 20],
    where: 'Hogfish live around coral reefs and sandy sea floor in warm water, from the Carolinas and Bermuda to the Caribbean. Young ones hide in the seagrass of Florida Bay.',
    eats: 'Clams and snails, plus hermit crabs and sea urchins. It crushes their shells with a second set of jaws in its throat!',
    wow: 'It pokes its long snout into the sand and roots around for food just like a pig, so people call it a hogfish. Every hogfish starts life as a female, and some of them turn into males when they get bigger.',
  },
  permit: {
    name: 'Permit', w: [1, 5, 15, 30, 55],
    biggest: '60 lb, Ilha do Mel, Brazil, 2002',
    where: 'Permit swim over shallow sandy flats and around reefs and shipwrecks in the warm western Atlantic, from Florida to Brazil. The Florida Keys are one of the best places in the world to look for them.',
    eats: 'Crabs, clams, shrimp and sea urchins that they dig out of the sand.',
    wow: 'A permit is so tall and thin that its back fin and tail can stick out of the water while it eats with its head down. It has sharp eyes and gets scared easily, so catching one is a dream for many anglers.',
  },
  mahi: {
    name: 'Mahi-mahi', w: [1, 4, 12, 35, 75],
    biggest: '87 lb, Costa Rica, 1976',
    where: 'Mahi-mahi live near the top of warm oceans all around the world. They love shade, so they gather under floating seaweed, logs and even lost buckets.',
    eats: 'Mostly other fish, and flying fish are a favorite. They also eat squid and crabs.',
    wow: 'Mahi-mahi shine green, blue and gold, and they can change color in a flash. They are some of the fastest-growing fish in the sea: they start out smaller than a grain of rice, and can lay eggs when they are only four or five months old! They live about four years.',
  },
  goliath: {
    name: 'Goliath grouper', w: [15, 60, 180, 400, 700],
    biggest: '680 lb, Fernandina Beach, Florida, 1961',
    where: 'Goliath groupers live in warm, shallow water, and Florida has many of them. Grown-ups like caves, shipwrecks and the dark spaces under bridges. Young ones grow up between the roots of mangrove trees.',
    eats: 'Crabs, spiny lobsters, shrimp, octopus and slow fish. It opens its giant mouth so fast that the food gets sucked right in.',
    wow: 'It can weigh as much as a big grizzly bear! It makes a deep boom with its swim bladder, so loud that divers can feel it. Long ago people caught too many, so now they are protected, and nearly everyone who hooks one has to let it go.',
  },
  cowfish: {
    name: 'Scrawled cowfish', w: [0.05, 0.2, 0.6, 1.5, 3],
    where: 'Scrawled cowfish live in shallow beds of seagrass in the warm western Atlantic, from Florida and the Gulf down to Brazil.',
    eats: 'Sponges, sea squirts, anemones, hermit crabs and sea plants.',
    wow: 'It has two little horns over its eyes, just like a cow! Under its skin is a box of hard, six-sided plates, like a suit of armor. Its body can\'t bend, so it putters about by waving its small fins.',
  },
  opah: {
    name: 'Opah (moonfish)', w: [20, 40, 100, 150, 220],
    where: 'Opah live in the open ocean all around the world, in cool water hundreds of feet down. They are round and flat like a big dinner plate.',
    eats: 'Squid and small fish of the deep water.',
    wow: 'In 2015 scientists found that the opah is the first fish known to be warm-blooded through its whole body, like we are. Flapping its red fins all the time makes heat, and fatty tissue keeps it in. Being warm keeps its brain quick in cold, deep water.',
  },
  midshipman: {
    name: 'Plainfin midshipman', w: [0.03, 0.08, 0.2, 0.5, 1],
    where: 'Plainfin midshipman live along the Pacific coast of North America, from Alaska to Mexico. They spend the day buried in sand and mud, and come out at night.',
    eats: 'Shrimp, crabs, worms and little fish, snapped up in the dark.',
    wow: 'A midshipman has rows of tiny lights along its belly, like the shiny buttons on a sailor\'s coat, which is how it got its name. On summer nights the dads hum to call the moms, a buzzing drone so loud that people on houseboats in California once thought it was a machine, or even aliens!',
  },
  unicornfish: {
    name: 'Bluespine unicornfish', w: [0.3, 1, 3, 6, 10],
    where: 'Unicornfish live on coral reefs in the warm Indian and Pacific Oceans, from Africa to Hawaii.',
    eats: 'Seaweed and algae that grow on the reef.',
    wow: 'Grown-up unicornfish grow a horn on their foreheads, just like a unicorn! Nobody is sure what the horn is for. Like their cousins the tangs, they have sharp blades beside their tails, blue ones on this kind.',
  },
  // Skull Lagoon's fish (checked 2026-12-25): floridamuseum.ufl.edu/discover-fish/species-profiles/french-grunt,
  // /squirrelfish, /queen-triggerfish and /wahoo; tacklevillage.com/world-record-wahoo (184 lb);
  // tpwd.texas.gov/huntwild/wild/species/gafftop and en.wikipedia.org/wiki/Gafftopsail_catfish;
  // tpwd.texas.gov/huntwild/wild/species/cutlassfish and mexican-fish.com/atlantic-cutlassfish (record);
  // fishbase.se/summary/1004 and news.utexas.edu/2015/11/19/fish-skin-provides-invisibility-in-open-ocean (lookdown)
  frenchgrunt: {
    name: 'French grunt', w: [0.03, 0.1, 0.25, 0.5, 1],
    where: 'French grunts live on coral reefs in the warm western Atlantic, from Bermuda and Florida through the Caribbean to Brazil. By day they rest in big schools under ledges, sometimes thousands of fish together.',
    eats: 'Small shrimp and crabs, worms and shellfish. At night the school leaves the reef to hunt over sand and seagrass.',
    wow: 'It really grunts! It grinds its teeth together, and that makes a noise like a tiny pig. The inside of its mouth is bright red.',
  },
  squirrelfish: {
    name: 'Squirrelfish', w: [0.05, 0.15, 0.4, 1, 2.5],
    where: 'Squirrelfish live on coral reefs on both sides of the warm Atlantic, and all over the Caribbean. All day they hide in cracks and under ledges.',
    eats: 'Baby crabs, baby shrimp and other little animals that drift in the water at night.',
    wow: 'It got its name from its big, dark eyes, which look like a squirrel\'s. They help it see at night, when it comes out to eat. It can also talk! It makes sounds with its swim bladder, the bag of air inside it that helps it float.',
  },
  queentrigger: {
    name: 'Queen triggerfish', w: [0.3, 1, 2.5, 6, 12],
    where: 'Queen triggerfish live over reefs, rocks and sand in the warm Atlantic, from the United States to Brazil and across to Africa.',
    eats: 'Sea urchins are a favorite. It blows a jet of water to flip the urchin over, then bites the side where the spines are short. It also eats crabs, clams and starfish.',
    wow: 'It has a lock on its back! At night it squeezes into a crack in the reef and stands up a strong spine. A second spine locks the first one in place, so nothing can pull the fish out. The second spine works like a trigger: push it down and the lock opens.',
  },
  wahoo: {
    name: 'Wahoo', w: [3, 10, 25, 70, 160],
    biggest: '184 lb, Cabo San Lucas, Mexico, 2005',
    where: 'Wahoo swim in the open sea in warm water all around the world. They swim alone or in small groups, and like to wait near floating seaweed and logs.',
    eats: 'Squid and other fish, even fast ones like tuna and flying fish. Its teeth are like tiny saws.',
    wow: 'It is one of the fastest fish in the sea. In a short burst it can swim about 47 miles an hour, faster than cars drive in town! It has 24 or more wavy blue stripes down its sides, like a tiger of the sea.',
  },
  gafftopsail: {
    name: 'Gafftopsail catfish', w: [0.3, 1, 2.5, 6, 10],
    where: 'Gafftopsail catfish live in the sea! They swim along the coast from Cape Cod to Brazil, in bays, lagoons and river mouths.',
    eats: 'Mostly crabs and shrimp, plus worms and small fish.',
    wow: 'It is named after a sail. The tall fin on its back looks like the gaff topsail, a sail high up on an old ship. The dad keeps up to 55 eggs safe in his mouth until they hatch. That can take two months, and he does not eat the whole time!',
  },
  cutlassfish: {
    name: 'Atlantic cutlassfish', w: [0.1, 0.4, 1, 3.5, 8],
    biggest: '8 lb 1 oz, Rio de Janeiro, Brazil, 1997',
    where: 'Atlantic cutlassfish live in warm seas around the world. They swim near the top of the water and as deep as 2,000 feet.',
    eats: 'Small fish, shrimp and squid.',
    wow: 'It is long, flat and silver, like a pirate\'s sword. A cutlass is a short sword that sailors used. It has no tail fin at all: its body just ends in a point! It hangs in the water with its head up and its tail down, then shoots up to grab its food with sharp, hooked teeth.',
  },
  lookdown: {
    name: 'Lookdown', w: [0.05, 0.2, 0.6, 2, 4.5],
    where: 'Lookdowns live near the shore in the western Atlantic, from Canada to Uruguay. They swim in groups over sand and hard sea floor. Young ones grow up in bays.',
    eats: 'Small crabs, shrimp, fish and worms.',
    wow: 'It is as round, thin and shiny as a coin. Its shine hides it! Scientists found that its skin bends light in a special way, so it blends into the open sea even better than a mirror would.',
  },
  // the deep water's giants (fishing.js DEEP_FISH), one for each lake, only reached from the boat
  sturgeon: {
    name: 'Lake sturgeon', w: [5, 15, 40, 100, 200],
    where: 'Lake sturgeon live in big lakes and rivers in the middle of North America, from the Great Lakes and the Mississippi River up to Hudson Bay. They cruise slowly along the bottom of the deepest water.',
    eats: 'Snails, clams, crayfish, insect larvae and worms from the mud. A sturgeon has no teeth: it feels for food with four whiskers called barbels, then shoots its mouth out and sucks the food up like a vacuum cleaner.',
    wow: 'Sturgeon have been around since the time of the dinosaurs, and lake sturgeon can live longer than people: one caught in 1953 was about 152 years old! Instead of scales, they wear rows of bony plates called scutes, like armor. Sometimes they leap right out of the water, and nobody is sure why.',
  },
  wels: {
    name: 'Wels catfish', w: [5, 15, 40, 110, 250],
    where: 'Wels catfish live in big, slow rivers and deep lakes across Europe and western Asia. In the daytime they hide in deep holes, under sunken trees and in the shadows of old walls and bridges.',
    eats: 'Fish, frogs, crayfish, mice and water birds. Big ones gulp down whole ducks.',
    wow: 'In France, scientists filmed wels catfish sliding up onto the riverbank to grab pigeons, then wriggling back into the water, a bit like killer whales catching seals on a beach! They are the biggest catfish in Europe and can grow over 8 feet long, longer than a grown-up lying down.',
  },
  tarpon: {
    name: 'Tarpon', w: [5, 20, 60, 120, 250],
    biggest: '286 lb 9 oz, Rubane, Guinea-Bissau, 2003',
    where: 'Tarpon live in warm water along the coasts of the Atlantic Ocean: lagoons, mangroves, river mouths and deep channels, from Florida and the Caribbean down to Brazil, and along West Africa.',
    eats: 'Fish like mullet and sardines, plus crabs and shrimp. They often hunt at night.',
    wow: 'Tarpon can breathe air! They swim up and gulp it at the surface, so they can live in warm water that has very little oxygen. Anglers call them "silver kings": they leap high out of the water when hooked, and their scales can be as big as your hand. They can live more than 50 years.',
  },
  hammerhead: {
    name: 'Great hammerhead shark', w: [50, 150, 300, 600, 1000],
    biggest: '1,280 lb, Boca Grande, Florida, 2006',
    where: 'Great hammerheads swim in warm oceans all around the world: along coral reefs, over sandy flats, and out in the deep blue water past the edge of the reef.',
    eats: 'Their favorite food is stingrays! They also eat fish, squid, crabs and even other sharks.',
    wow: 'A hammerhead\'s wide head is packed with tiny sensors that feel the electricity of living animals, so it can find a stingray hiding under the sand. Then it pins the ray down with its hammer! With an eye at each end of its head, it can see above and below itself at the same time.',
  },
  arapaima: {
    name: 'Arapaima (pirarucu)', w: [10, 40, 100, 220, 440],
    where: 'Arapaima live in the Amazon River basin in South America, in slow rivers, lakes and the forest that floods every rainy season.',
    eats: 'Mostly fish, plus fruit, seeds, insects, and now and then a bird or small animal at the water\'s surface.',
    wow: 'An arapaima has to breathe air! It comes up every 5 to 20 minutes to gulp a breath, with a loud cough people can hear far away. It has teeth on its tongue, and its scales are so tough that piranhas can hardly bite through them. Scientists study those scales to design better armor.',
  },
  greenlandshark: {
    name: 'Greenland shark', w: [150, 400, 700, 1500, 2500],
    where: 'Greenland sharks live in the icy, deep water of the north Atlantic and Arctic Oceans, around Greenland, Iceland, Canada and Norway. They sometimes swim up into the deep fjords.',
    eats: 'Fish, squid, seals, and whatever sinks to the sea floor. Scientists have found pieces of reindeer, a horse and even a polar bear in their stomachs!',
    wow: 'Greenland sharks may be the longest-living animals with a backbone: scientists found one that was at least 270 years old, and maybe close to 400! They swim slower than you walk, and they grow only about a centimeter a year, about the width of your fingernail.',
  },
  oarfish: {
    name: 'Giant oarfish', w: [20, 50, 100, 250, 500],
    where: 'Giant oarfish live in the open ocean all around the world, deep down where sunlight barely reaches. People hardly ever see one alive.',
    eats: 'Tiny shrimp-like krill, little fish and squid. It has no teeth, so it strains its food out of the water.',
    wow: 'The giant oarfish is the longest bony fish in the world: it can grow over 26 feet long, longer than a giraffe is tall! It swims standing straight up, waving the long red fin along its back. Sailors who saw one probably started the old stories about sea serpents.',
  },
  coelacanth: {
    name: 'Coelacanth', w: [20, 45, 80, 130, 200],
    where: 'Coelacanths live in deep, dark water by steep underwater cliffs and caves, near the Comoro Islands off Africa and near Indonesia.',
    eats: 'Fish, squid and octopus that drift past the cliffs at night.',
    wow: 'Scientists thought coelacanths died out with the dinosaurs, 66 million years ago, because they only knew them from fossils. Then in 1938 a fishing boat in South Africa caught a live one! Its fins have bones inside, a bit like little legs, and it can live to be 100 years old.',
  },
  mola: {
    name: 'Ocean sunfish (mola)', w: [100, 300, 600, 2000, 5000],
    where: 'Ocean sunfish swim in warm and mild oceans all around the world. They dive deep to hunt, then float on their side at the surface to warm up in the sun.',
    eats: 'Mostly jellyfish, lots and lots of them, plus squid, small fish and other soft sea animals.',
    wow: 'Ocean sunfish are the heaviest bony fish in the world: the biggest one ever found weighed more than a car! A sunfish has almost no tail, just a wavy flap. A mom sunfish can carry 300 million eggs, more than any other animal with a backbone.',
  },
  whaleshark: {
    name: 'Whale shark', w: [1000, 5000, 15000, 30000, 45000],
    where: 'Whale sharks swim in warm oceans all around the world. They feed near the surface where tiny food is thick, but can dive more than a mile down.',
    eats: 'Plankton, tiny fish and fish eggs. It swims along with its huge mouth wide open and strains the food from the water.',
    wow: 'The whale shark is the biggest fish in the world, about as long as a school bus! Every whale shark has its own pattern of white spots, like a fingerprint. Scientists tell them apart with a computer program first made by astronomers to match patterns of stars in the sky.',
  },
};

/** Each real kind of fish: [species id, its REAL_FISH key]. */
const REAL_OF = {
  'meadow-bluegill': 'bluegill', 'meadow-smallmouth': 'smallmouth', 'meadow-largemouth': 'largemouth', 'meadow-pike': 'pike', 'meadow-catfish': 'channelcat', 'meadow-trout': 'goldentrout',
  'castle-bluegill': 'roach', 'castle-smallmouth': 'perch', 'castle-largemouth': 'tench', 'castle-pike': 'pike', 'castle-catfish': 'eel', 'castle-crown': 'carp',
  'sunset-bluegill': 'sergeantmajor', 'sunset-smallmouth': 'snapper', 'sunset-largemouth': 'bonefish', 'sunset-pike': 'barracuda', 'sunset-catfish': 'grouper', 'sunset-puffer': 'puffer',
  'ocean-bluegill': 'bluetang', 'ocean-smallmouth': 'parrotfish', 'ocean-largemouth': 'angelfish', 'ocean-pike': 'moray', 'ocean-catfish': 'nurseshark', 'ocean-sword': 'swordfish',
  'rainforest-bluegill': 'piranha', 'rainforest-smallmouth': 'pacu', 'rainforest-largemouth': 'oscar', 'rainforest-pike': 'payara', 'rainforest-catfish': 'redtail', 'rainforest-peacock': 'peacockbass',
  'west-bluegill': 'rainbowtrout', 'west-smallmouth': 'roundtail', 'west-largemouth': 'cutthroat', 'west-pike': 'longnosegar', 'west-catfish': 'channelcat', 'west-pikeminnow': 'pikeminnow',
  'zion-bluegill': 'spinedace', 'zion-smallmouth': 'virginchub', 'zion-largemouth': 'bonneville', 'zion-pike': 'browntrout', 'zion-catfish': 'desertsucker', 'zion-woundfin': 'woundfin',
  'keys-bluegill': 'yellowtail', 'keys-smallmouth': 'hogfish', 'keys-largemouth': 'permit', 'keys-pike': 'mahi', 'keys-catfish': 'bonefish', 'keys-tarpon': 'tarpon',
  'pirate-bluegill': 'frenchgrunt', 'pirate-smallmouth': 'squirrelfish', 'pirate-largemouth': 'queentrigger', 'pirate-pike': 'wahoo', 'pirate-catfish': 'gafftopsail', 'pirate-cutlass': 'cutlassfish',
  'fjord-bluegill': 'herring', 'fjord-smallmouth': 'dollyvarden', 'fjord-largemouth': 'sockeye', 'fjord-pike': 'lingcod', 'fjord-catfish': 'halibut', 'fjord-king': 'kingsalmon',
  // the deep water's giants
  'meadow-sturgeon': 'sturgeon', 'castle-wels': 'wels', 'sunset-tarpon': 'tarpon', 'ocean-hammerhead': 'hammerhead', 'rainforest-arapaima': 'arapaima', 'fjord-greenland': 'greenlandshark', 'west-flathead': 'flathead', 'zion-razorback': 'razorback', 'keys-goliath': 'goliath', 'pirate-oarfish': 'oarfish',
};
/** The pretend maps' fish take after a real cousin: the same kind of fish at Forest Lake, but for these. */
const COUSIN_OF = {
  'space-moon': 'opah', 'rainbow-unicorn': 'unicornfish',
  // the December fish (fishing.js HOLIDAY_FISH) are all pretend, each with a real cousin
  'meadow-globe': 'bluegill', 'sunset-cane': 'moray', 'ocean-present': 'puffer', 'space-lights': 'midshipman', 'castle-jester': 'pike',
  'volcano-cocoa': 'carp', 'rainforest-poinsettia': 'piranha', 'fjord-aurora': 'dollyvarden', 'west-lantern': 'rainbowtrout', 'zion-choir': 'desertsucker', 'keys-parade': 'cowfish', 'pirate-coin': 'lookdown', 'rainbow-mint': 'puffer', 'galaxy-tree': 'angelfish',
  // the pretend lakes' deep water giants
  'space-serpent': 'oarfish', 'volcano-magma': 'coelacanth', 'rainbow-mallow': 'mola', 'galaxy-constellation': 'whaleshark',
};

/** A pretend giant's own pretend fact, for its page in the fish book (its real cousin's facts come after it); and Old One-Eye's, a real kind of fish with a tall tale. */
export const DEEP_FACTS = {
  'pirate-oarfish': 'The pirates call this one Old One-Eye. They gave it the eye patch as a birthday present.',
  'space-serpent': 'The goo serpent glows green in the darkest pit of the crater. Moon miners say that if you see its red crest waving, you should wave back: it is very shy.',
  'volcano-magma': 'Its spots glow like embers. It has swum in the deepest part of Lava Lake since before the volcano was even born, and it never, ever gets too hot.',
  'rainbow-mallow': 'It floats on its side at the top of Candy Pond to toast in the sun, like a marshmallow by a campfire, then sinks back down to the deep, sticky bottom.',
  'galaxy-constellation': 'Its spots are real stars! Star Lake\'s stargazers have named every pattern on its back, and one looks just like a fishing rod.',
};

/**
 * A December fish's own pretend fact, for its page in the fish book (its real cousin's facts
 * come after it).
 */
export const DECEMBER_FACTS = {
  'meadow-globe': 'Shake the lake and it snows inside it! Forest Lake ice fishers say a snow-globe fish only comes up when it hears sleigh bells, so ring yours on the way to the water.',
  'sunset-cane': 'Candy-cane eels hang by their crooks from the lagoon\'s mangrove roots to nap. They taste like peppermint, so even the barracudas leave them alone.',
  'ocean-present': 'Nobody knows what is inside a present boxfish. Every December it swims round the reef with its bow on, and the clownfish all try to guess.',
  'space-lights': 'Its lights blink on one bulb at a time when it is happy. On the moon, a whole crater of them twinkling is how you know it is nearly Christmas.',
  'castle-jester': 'The jester pike jingles when it swims, so the moat\'s fish always hear it coming. It does a somersault when it is caught, just to make the king laugh.',
  'volcano-cocoa': 'Lava Lake keeps it just the right warmth: not too hot, not too cold. Its marshmallows never melt, and it shares them with the ember minnows.',
  'rainforest-poinsettia': 'Its flower opens a little more each day of December and is all the way open on Christmas morning. It has piranha teeth, but it only nibbles fruit in December.',
  'west-lantern': 'It glows like a ranch lantern on the darkest December nights, so the cowboys camped by the gorge always know where the river bends.',
  'zion-choir': 'Three goblin rocks ride on its back and sing carols all December. They only know one word, and it is "Ooooo". Hum along on the bank and they sing louder.',
  'keys-parade': 'Every December the boats in the Keys put on lights and sail in a parade. This fish swims along at the very end and hopes nobody notices that it is not a boat.',
  'pirate-coin': 'Gold foil outside, chocolate inside. The pirates buried a chest of chocolate coins in the lagoon, and one morning the coins swam away. Do not leave it in the sun!',
  'fjord-aurora': 'On the longest nights its stripes glow just like the northern lights above the fjord. Eagles swoop down to look, thinking the sky fell into the water.',
  'rainbow-mint': 'When it puffs up, Candy Pond smells like peppermint for a whole day. Its tail is the twist of its own wrapper.',
  'galaxy-tree': 'It decorates itself! Every year it picks up a new bauble from the stars at Star Lake, and its star topper shines brightest on Christmas Eve.',
};
const ROLE_COUSIN = { bluegill: 'bluegill', smallmouth: 'smallmouth', largemouth: 'largemouth', pike: 'pike', catfish: 'channelcat' };
/** What the pretend maps' rare fish swim like (fishing.js SPOTS special.as), for their cousins. */
const RARE_ROLE = { 'volcano-dragon': 'pike', 'galaxy-comet': 'pike' };

/**
 * The real fish behind a species id: { key, ...REAL_FISH[key], pretend }. pretend: true for a
 * made-up fish (its facts and weights are its real cousin's). null for an unknown id.
 */
export function realFish(id) {
  const s = String(id || '');
  let key = REAL_OF[s];
  let pretend = false;
  if (!key) {
    const role = s.slice(s.indexOf('-') + 1);
    key = COUSIN_OF[s] || ROLE_COUSIN[role] || ROLE_COUSIN[RARE_ROLE[s]];
    pretend = true;
  }
  return key && REAL_FISH[key] ? { key, ...REAL_FISH[key], pretend, ...(DECEMBER_FACTS[s] ? { december: DECEMBER_FACTS[s] } : {}), ...(DEEP_FACTS[s] ? { deepFact: DEEP_FACTS[s] } : {}) } : null;
}

// where on the hidden size (0 to 1.6) each of a fish's five weights falls
const AT = [0, 0.15, 0.4, 0.85, 1.6];

/** A fish's weight in pounds from its size in the game (0-1, up to 1.6 out deep): along its real range. */
export function weightFor(id, size) {
  const w = realFish(id)?.w;
  if (!w) return 0;
  const s = Math.max(0, Math.min(AT[4], Number(size) || 0));
  let i = 0;
  while (i < 3 && s > AT[i + 1]) i += 1;
  const k = (s - AT[i]) / (AT[i + 1] - AT[i]);
  // weights grow like a curve, so step between them evenly on a log scale
  const lb = Math.exp(Math.log(w[i]) + (Math.log(w[i + 1]) - Math.log(w[i])) * k);
  return roundLb(lb);
}

/** Pounds kept to a sensible precision: hundredths under 10 lb, tenths above. */
export const roundLb = (lb) => (lb < 10 ? Math.round(lb * 100) / 100 : Math.round(lb * 10) / 10);

/** small, typical or trophy, for a fish of this species weighing lb. */
export function sizeClass(id, lb) {
  const w = realFish(id)?.w;
  if (!w || !(lb > 0)) return null;
  if (lb < w[1]) return 'small';
  if (lb >= w[3]) return 'trophy';
  return 'typical';
}

/** Each size class's badge. */
export const CLASSES = {
  small: { icon: '🐟', name: 'Small', color: '#4dabf7' },
  typical: { icon: '👍', name: 'Typical', color: '#40c057' },
  trophy: { icon: '🏆', name: 'Trophy', color: '#f59f00' },
};

/** A weight as a kid reads it: ounces under a pound, 2.4 lb under 10, 35 lb above, 1,100 lb. */
export function fmtWeight(lb) {
  const n = Number(lb) || 0;
  if (n < 1) return `${Math.max(1, Math.round(n * 16))} oz`;
  if (n < 10) return `${Math.round(n * 10) / 10} lb`;
  return `${Math.round(n).toLocaleString('en-US')} lb`;
}

/**
 * A species' weight ranges as the book shows them: { small, typical, trophy, typicalFrom,
 * typicalTo } as formatted weights (small: under it; trophy: it or more), or null.
 */
export function weightRanges(id) {
  const w = realFish(id)?.w;
  if (!w) return null;
  return { small: fmtWeight(w[1]), typical: fmtWeight(w[2]), trophy: fmtWeight(w[3]), w };
}
