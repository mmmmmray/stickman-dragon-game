// Dragon Run — The 10,000-Page First-Person Dragon's Life Journal
// Exact 1 / 10,000 (0.01%) pull probability per uniquely numbered page (#0001–#10000).
// Features Arcs: Caldera High (#1), The Stolen Sky (#2), The Cartographer's Promise (#3),
// The Wizard's True Debt (#5), The Seven Seas (#6), The Cursed Armor (#7),
// Origin of Fire Imps (#8), The Blue Runner (#9), and The Horizon Ending (#10).
(() => {
  'use strict';

  let PUZZLE_TOTAL = 250;
  const HS_SIGNATURE_ID = 1; // Signature High School "Small World" Puzzle Piece #1
  const STORAGE_KEY = 'dragon_run_puzzle_v1';

  const ERAS = [
    {
      id: 'highschool', arc: 1, title: 'Arc I · Caldera High (The Small World)', years: 'Age 14–18',
      dates: ['Sophomore Fall · Oct 12', 'Junior Winter · Jan 19', 'Junior Spring · Apr 4', 'Senior Fall · Sep 28', 'Senior Winter · Dec 6', 'Senior Spring · Mar 17', 'Exam Week · May 9', 'Late Night · Nov 3', 'After Practice · Feb 14', 'Graduation Eve · Jun 1'],
      moods: ['restless', 'electric', 'dreaming north', 'quietly burning', 'determined', 'wistful', 'wide awake', 'uncontained', 'hopeful', 'searching'],
      openings: [
        'Senior year at Caldera High feels like trying to unfold twenty-foot wings inside a locker hallway built for hatchlings.',
        'I sat in Desk 14 during Basalt History again, chin on my claws, watching the ceiling fan turn the same slow circle.',
        'Friday night lights at Crater Stadium—everyone cheering on the same three stone blocks where our grandparents grew up.',
        'My homeroom locker barely shuts anymore; scarred notebooks, scale-wax, and smuggled sky-charts spill out every bell.',
        'After varsity wing-conditioning I stayed on the bleachers until the floodlights clicked off, leaving only our crater’s orange rim.',
        'The guidance counselor slid a pamphlet across the desk: "Proud Careers Inside the Ring." Not a word about what lies north.',
        'I walked home along the same lit walkway I’ve walked a thousand times, counting every crack between the arcade and the bridge.',
        'Lunch period on the upper courtyard—everyone talking about prom while I stared at one white cloud drifting past the crater lip.',
        'I carved a tiny compass rose underneath Desk 14 today, right next to five generations of drakes who never left the bowl.',
        'Rain hissed against the high school skylight during fifth-period alchemy, and for ten seconds the whole room went dead silent.',
      ],
      middles: [
        'Don’t get me wrong—I don’t hate this small world. I know the exact creak of the third stair at the gym and which corner catches the warmest draft. That’s the problem: I know *all* of it. Every corridor loops back into itself. Yet whenever a high wind spills over the northern ridge, it carries cold pine and salt water—proof this caldera is only a teaspoon scooped out of an ocean I haven’t touched yet.',
        'My classmates look at me sideways when I say there are whole continents beyond the volcanic wall—places where roads don’t end at lava pits and the sky stretches a thousand miles without ash. They laugh and tell me to be realistic. But my chest literally aches when I imagine spending my whole life flying in circles inside a bowl.',
        'Tonight I climbed the water tower behind the football field with my beat-up backpack and this journal. From up there I could see the entire town in one glance. It looked so fragile, and so small—and just past the rim, a river of stars stretched out like an invitation with my name on it.',
        'Our alchemy teacher caught me sketching coastlines on the back of a quiz. Instead of giving me detention, he squinted at the northern cliff line I drew, lowered his glasses, and whispered, "If you ever fly past that wall, boy, look for violet mist." Then he walked away like nothing happened.',
        'I caught my reflection in the dark trophy case after school—horns sharp, ember-light flickering in my throat—and realized I’m almost out of excuses. Part of me is terrified of leaving everyone behind. A bigger part is terrified of waking up at forty and realizing I never tested how far my wings can go.',
        'Every time the shifting bridges clank shut at curfew, it feels like the town is snapping a lid over a shoebox. I lay awake tracing constellations on the plaster ceiling, wondering if someone out in the big world is staring at the same moon and feeling just as boxed in.',
        'It isn’t that I think I’m better than this small town—it’s that I can *feel* the rest of the world humming past the walls like music playing in the next room. Once you hear it, you can’t pretend the silence is enough.',
        'Coach says I hold back during flight drills so I don’t overshoot the boundary net. He’s right. Two flaps and I’m already bumping the fence. How do you learn what you’re made of when the sky has a fence around it?',
        'Found a half-burnt postcard wedged behind the library radiator showing blue ocean water and snow-capped peaks. I taped it inside this journal’s front cover. Whoever dropped it proved one thing: the rim isn’t the end of the story.',
        'Sometimes I feel guilty dreaming of leaving while my friends plan their whole lives right here. I love them, truly. I just know if I fold my wings to fit this valley forever, the fire in my chest will go out.',
      ],
      closings: [
        'One day soon, I’m not turning back at the north wall—I’m climbing straight over it.',
        'If anybody ever finds this torn page years from now: don’t let a small map convince you the world is small.',
        'I zipped my hoodie over my wings and looked north one last time before heading home.',
        'Graduation is sixty days away. Beyond the smoke, the real world is waiting.',
        'I don’t know what’s out there—oceans, wizards, stickmen, or stars—but I refuse to die without finding out.',
        'My wings are too big for Corridor B, and my heart is too big for a single crater.',
        'Note to my future self: whatever happens out there, remember how badly you wanted the open sky.',
        'The bell rings at 7:45 tomorrow, same as always. My mind is already a hundred miles past the rim.',
        'Folded this page twice and hid it behind my locker vent—just in case I finally make the jump.',
        'There has to be more to this big world than the walls we grew up inside. I’m going to prove it.',
      ],
    },
    {
      id: 'stolen_sky', arc: 2, title: 'Arc II · The Stolen Sky (War of Borrowed Crowns)', years: 'Age 34–48',
      dates: ['Siege-Ash 3', 'Siege-Ash 18', 'Iron-Winter 6', 'Iron-Winter 24', 'Red-Comet 1', 'Red-Comet 13', 'Vault-Forge 9', 'Truce-Day 2', 'Shatter-Moon 7', 'Eclipse 11'],
      moods: ['defiant', 'grim', 'blazing', 'betrayed', 'unbroken', 'weary', 'fierce', 'haunted', 'resolved', 'stormy'],
      openings: [
        'The High Council feared free-flying dragons so deeply they tried to chain the mountain winds tonight.',
        'They forged armored Colored Metal Vaults—Ruby, Cobalt, Emerald—to bottle stolen sky-magic away from the world.',
        'Three war-archmages cornered me above the obsidian gorge, promising gold if I surrendered my flight.',
        'Smoke hid the stars again, and for the first time since high school I felt that old small-world ceiling closing in.',
        'They split twenty ancient sky-relics into wooden crates and scattered them across floating volcanic stone.',
        'I pulled a runic harpoon from my shoulder and melted its barbs into ash before it could dim my scales.',
        'The Council declared open skies illegal without a royal seal—imagine taxing the wind itself.',
        'I flew straight through their lightning nets to warn the harbor towns before the magma sluices broke.',
        'Every bell in the citadel rang warning sirens, painting me as a monster because I refused to wear their collar.',
        'My fire runs hotter now, not for conquest, but because somebody keeps trying to wall off the horizon.',
      ],
      middles: [
        'They offered me a gilded title if I would patrol their borders and scorch trespassers. I laughed until smoke rolled out my nose. I didn’t escape a tiny crater town just to become a living fence for someone else’s empire. So they branded me a rogue beast and began hammering together the shifting lava grid.',
        'Inside every Ruby, Cobalt, and Emerald vault hums a piece of the sky they stole—Ascension power too bright for kings to share. They locked the keys across disconnected bridges, convinced nobody on foot could ever gather enough power to challenge their order.',
        'When the binding chains snapped around my wings over the caldera, I roared so hard the northern stone bridges cracked into the abyss. They wanted a cage with no exits, yet one sliver of sky stayed open to the north.',
        'I watched proud mages trade freedom for safety, locking wonders behind metal doors until even their own children forgot what a dragon looked like in unfiltered sunlight.',
        'Even during the darkest siege, I tore blank corners off captured scrolls to keep writing—if they stole the sky from my wings, they would never steal the memory of it from my head.',
        'They hammered sixty Ascension seals into the upper atmosphere, convinced no challenger would ever climb past Level 15, let alone Level 90. They underestimated stubbornness.',
        'The War of Borrowed Crowns ended not with a treaty, but with a leash. They couldn’t kill what I stood for, so they bound me to guard the very vaults I tried to crack open.',
        'History books will call this arena a monster’s lair. The truth is simpler: it’s a prison built by people terrified of anyone who flies past their border.',
        'Before the final hex sealed the grid, I scattered pages of this journal on the gale so the real story would survive.',
        'A dragon in chains still remembers the taste of rain above the clouds.',
      ],
      closings: [
        'Never trust a council that locks the sky inside colored metal vaults.',
        'The binding closes tonight—my spirit does not.',
        'May whoever shatters these vaults use the sky better than the kings did.',
        'Fire burns brightest when someone tries to box it in.',
        'The northern mist still remembers the day the sky was free.',
        'Logged before the iron runes finished cooling on my spine.',
        'If you crack three vaults without a key, you’ll hear the sky laugh.',
        'Borders are just lines drawn by people who can’t fly.',
        'Hold onto your wings, whatever shape they take.',
        'End of the War of Borrowed Crowns.',
      ],
    },
    {
      id: 'cartographer', arc: 3, title: 'Arc III · The Cartographer’s Promise', years: 'Age 22–28',
      dates: ['Compass-Day 4', 'Ridge-Camp 11', 'Mist-Dawn 6', 'North-Peak 19', 'Star-Chart 2', 'Lantern-Camp 14', 'Cloud-Line 8', 'Ink-Rain 21', 'Solstice 5', 'Promise-Eve 12'],
      moods: ['warm', 'amazed', 'loyal', 'adventurous', 'laughing', 'grateful', 'nostalgic', 'inspired', 'steady', 'hopeful'],
      openings: [
        'Today a tiny blue-cloaked cartographer stepped right up to my snout with a brass compass and asked if I needed a navigator.',
        'Most humans run screaming when I land; this one complained my wingtip was blocking his daylight while he sketched.',
        'He climbed onto my shoulder without even asking permission—first rider I ever carried—and shouted "NORTH!"',
        'We traded stories over cedar-bark tea: he was mapping blank edges of the world, and I was trying to live past them.',
        'He drew the first accurate map of the volcanic archipelago from my back at eight thousand feet.',
        'When his charcoal froze in the high wind, I warmed his fingertips with the tiniest controlled puff of ember-breath.',
        'He laughed when I told him about Desk 14 at Caldera High and said every mapmaker starts by hating borders.',
        'Together we discovered the floating violet spire far north of the caldera where no walking road could ever reach.',
        'He carved a little lantern-post into the northern sanctuary stone so lost flyers could always find home in the fog.',
        'Before we parted ways he pressed a folded star-chart into my claw and swore he would keep the North Island lit.',
      ],
      middles: [
        'I never imagined a tiny upright explorer could feel like a brother. While I had the wings, he had the nerve—leaning out past my horns in gale winds just to measure the coastline with a knotted string. Whenever we landed on a new island, he would tap the ground and declare, "See? Told you the school map was lying!"',
        'On the floating northern rock we spent three whole days building a quiet stone sanctuary above the lava mists. He promised that even if the world ever grew cruel and boxed us in again, this secret island north of the rim would stay off every official chart—reachable only by a rider fearless enough to steer a dragon past the edge.',
        'He sketched a little stick-figure version of himself on the margin of my journal, waving from between my horns. Looking at that goofy ink doodle years later still hits me right behind the ribs.',
        'He taught me that courage isn’t being huge or fireproof; courage is being tiny, fragile, and stepping onto the dragon’s back anyway because you trust the horizon.',
        'One night under the Aurora he asked what I’d do if I ever got trapped again. I joked that I’d wait for someone just like him to jump across the impossible gaps and take the reins.',
        'When the Council started hunting free mapmakers, he hid his best instruments on the North Island and entrusted the sanctuary lantern to an old eccentric ally in violet robes.',
        'Every time we soared above a cloudbank, he’d shout down at the blank white floor, "Here be dragons—and thank goodness for it!"',
        'He never once asked me for gold or scales. All he wanted was to see what waited past the next blue ridge.',
        'I still fly toward his northern lantern in my dreams whenever the lava grid feels too tight.',
        'True friends don’t shrink your world to keep you safe; they hand you a compass and climb aboard.',
      ],
      closings: [
        'To the first rider who ever steered me north—I never forgot our island.',
        'Kept his stick-figure doodle pressed inside this parchment.',
        'If another blue runner ever takes my reins, I’m flying them straight to your sanctuary.',
        'Here be dragons, my friend.',
        'The lantern on the North Island still burns for you.',
        'Best three summers of my entire life.',
        'Signed with ink-stained claws and salt wind.',
        'Maps end where curiosity stops—ours never did.',
        'See you at the edge of the chart.',
        'Always north.',
      ],
    },
    {
      id: 'wizard_debt', arc: 5, title: 'Arc V · The Wizard’s True Debt', years: 'Age 17 & Age 50',
      dates: ['Lab Period 5', 'Detention-Eve', 'Violet-Mist 3', 'Sanctuary 9', 'Shuffle-Night 1', 'Tea-Tide 14', 'Rune-Watch 7', 'Archive-Day 18', 'Moon-Lock 4', 'North-Vigil 11'],
      moods: ['astonished', 'knowing', 'wry', 'bittersweet', 'respectful', 'mysterious', 'reflective', 'candid', 'amused', 'grateful'],
      openings: [
        'I finally recognized the Mysterious Wizard of the North Island beneath that starry hood—he was my fifth-period alchemy teacher at Caldera High.',
        'No wonder his sanctuary smells like sulfur chalk, scorched cinnamon, and old detention slips.',
        'Back in eleventh grade he confiscated my first flight-map, and fifty years later I found it framed inside his floating tower.',
        'He told me why he keeps three shuffled chests on the northern stone: "Fate must stay loud enough to wake heroes up."',
        'We sat on the sanctuary rim drinking terribly strong tea while the lava grid glowed miles below.',
        'He confessed he voted *against* the Council’s binding spell—and was exiled to the northern rock for refusing to burn my notebooks.',
        'Every decade he sneaks down into the caldera fog to gather the journal pages I dropped and seals them inside his third chest.',
        'When I asked why one of his chests rewinds challengers all the way back to Level 1, he grinned like a menace and called it "remedial alchemy."',
        'His violet staff still has the tiny scorch mark from the day I sneezed a fireball onto his chalkboard at age sixteen.',
        'Turns out the old professor was paying off a debt he felt he owed every student he ever had to tell to stay inside the lines.',
      ],
      middles: [
        'I stared at him in disbelief when he pulled back his hood. "Mr. Veylan?!" He chuckled and tapped his crooked nose. "Only a fool stays a high school teacher forever when his worst student proves the sky has no roof." He had smuggled all ten thousand scraps of my scattered diaries out of the Council’s bonfire and built a probabilistic archive—a literal 0.01% enchantment on every page—so only players stubborn enough to chase mysteries would piece my life back together.',
        'He explained the three-chest bargain: "Give a runner free power and they forget why they climbed. Give them a real gamble—Forbidden Power beyond Ascension, a 1-in-10,000 piece of your soul, or a brutal snap back to Level 1—and suddenly every choice means something. Even walking away takes wisdom."',
        'He apologized for never telling me in class that the black border on the school map was fake. "The elders watched my lectures," he said quietly. "All I could do was slip you a hint about violet mist and pray your wings grew faster than their rules."',
        'He’s the one who forged the ten Forbidden Relics hidden inside his prize chest—wild prototypes the Council banned, like Chronos Erasers, Pocket Rift Guns, and Permanent Wings—saving them for a rider bold enough to fly past the edge.',
        'Sometimes I hear him muttering up on the northern island while shuffling his chests, arguing with himself about whether to make the odds kinder. He never does. "Rare things stay precious," he insists.',
        'He kept my old cracked brass spyglass polished on his desk right beside his crystal orb.',
        'Every time a rider lands on his stone and chooses "Leave Them Alone," he secretly nods with pride—respecting someone who knows when enough is enough.',
        'I used to think adults only built cages. Turns out some of them spend their whole lives quietly leaving the back window unlocked.',
        'He asked me to keep dropping loose pages in weird places—behind waterfalls, inside eclipses, inside flipped mirrors—so the world stays full of secrets.',
        'Not all wizards are wardens. Some are librarians waiting for the right reader.',
      ],
      closings: [
        'Thanks for saving my pages, Professor.',
        'Don’t tell the riders which chest is the Level 1 reset—he loves the suspense.',
        'Still got an A-minus in fifth-period alchemy, if you ask me.',
        'Violet mist to the north. Always look for the old man’s lantern.',
        'Three chests, ten thousand pages, one stubborn teacher.',
        'He slipped a peppermint under my claw before I flew back to the grid.',
        'Never underestimate the quiet wizard in the back of the room.',
        'Debt paid in full, Professor Veylan.',
        'Keep shuffling the fates.',
        'See you on the next northern flight.',
      ],
    },
    {
      id: 'seven_seas', arc: 6, title: 'Arc VI · The Seven Seas Journey', years: 'Age 19–33',
      dates: ['Salt-Wind 2', 'Emerald-Bay 14', 'Glass-Dune 7', 'Sky-Bazaar 19', 'Monsoon 5', 'Coral-Dawn 11', 'Frost-Sea 3', 'Star-Bay 22', 'Trade-Wind 8', 'Tide-Eve 16'],
      moods: ['free', 'breathless', 'sun-warmed', 'awestruck', 'windburned', 'joyful', 'curious', 'vast', 'alive', 'unbounded'],
      openings: [
        'I dipped my wingtips into the Sapphire Sea at sunrise and sent twin rainbows spinning across the swells.',
        'Spent three nights curled inside an abandoned cliffside lighthouse listening to ocean waves—so much softer than magma.',
        'At the Cloud-Bazaar I traded one shed gold scale for cinnamon tea, three maps, and a chorus of stunned merchants.',
        'Crossed the White-Glass Desert where every gust of wind makes the sand dunes hum like giant crystal bowls.',
        'Flew alongside a pod of breaching sky-whales for twenty miles until my lungs ached from laughing.',
        'First real snowfall landed on my snout today—it didn’t hiss like rain, it tickled and melted into tiny silver drops.',
        'Human children on the lantern pier flew clumsy paper kites shaped like me; I gave them a gentle thermal from behind the rocks.',
        'Swam beneath warm turquoise reefs in the Emerald Archipelago while silver fish darted right between my horns.',
        'Watched twin moons rise over a sea with no walls, no bridges, and no curfew bells anywhere in sight.',
        'My journal leather is permanently crusted with ocean salt, mountain frost, and ink from seven different ports.',
      ],
      middles: [
        'For ten glorious years I was completely untethered—sleeping on misty glacier ridges, racing monsoon fronts, and learning the names of seven oceans that never appeared on Caldera High’s geography poster. Every time I thought I had seen the edge of the world, another coastline rose out of the haze to prove me happily wrong.',
        'People down in the crater swore the outside world was nothing but empty wasteland. I wish they could see the lantern cities clinging to sea cliffs, the floating herb gardens tethered to balloons, and the way starlight reflects off calm water at midnight like a second sky beneath your belly.',
        'I learned how to glide silent through storm clouds and brew cedar tea over a controlled pilot-flame without charring the pot. Growing big out in the open teaches you gentleness as much as strength.',
        'Once I met an ancient gold-hoarding wyrm in a dark cave who scoffed when I showed him my beat-up diary instead of piles of coins. He didn’t understand that gold keeps you anchored to one floor, while stories weigh nothing at ten thousand feet.',
        'Every harbor had at least one kid leaning on a railing staring past the breakwater with that exact familiar restlessness. Whenever I spotted one, I’d do a slow barrel-roll through the sunset clouds just to prove magic was real.',
        'Even miles across the salt seas, whenever a warm ember drifted off a coastal bonfire, I’d smile and think of my mother’s hearth back home. Loving the wide world doesn’t erase where you began.',
        'I filled forty notebooks with sea-sketches, cloud recipes, and songs sung by lighthouse keepers.',
        'If I had listened to everyone who told me to stay inside the caldera, I would never have known what salt tastes like on the wind.',
        'Those ten free years are the fuel that keeps my heart warm even in the deepest lava exile.',
        'Every horizon hides another horizon behind it—thank goodness.',
      ],
      closings: [
        'Salt on my snout, stars in my eyes.',
        'Zero walls. Seven seas. Infinite sky.',
        'Tucked a dried sea-blossom into the crease of this page.',
        'Caldera High feels a million miles behind me, and yet right here in my grin.',
        'Tomorrow the monsoon winds push east.',
        'Worth every bruised wingbeat it took to clear the rim.',
        'Keep chasing the blue line where water meets sky.',
        'If you pull this 0.01% page, take a deep breath of open air for me.',
        'Still flying.',
        'Onward across the waves.',
      ],
    },
    {
      id: 'cursed_armor', arc: 7, title: 'Arc VII · The Cursed Armor (Shackled Segments)', years: 'Age 49–85',
      dates: ['Shackle 1', 'Shackle 14', 'Shackle 29', 'Shackle 42', 'Shackle 56', 'Shackle 63', 'Shackle 72', 'Shackle 80', 'Shackle 84', 'Heart-Link'],
      moods: ['heavy', 'enduring', 'aching', 'hopeful', 'stoic', 'fractured', 'waiting', 'proud', 'awake', 'yearning'],
      openings: [
        'People think my long armored body is natural—they don’t know every single segment is a cursed shackle forged by the Council.',
        'Each level I’m dragged back onto the grid, the binding stacks more heavy iron plates onto my spine—all the way up to eighty-four.',
        'My middle segment—my heart-link—hums loudest whenever a challenger looks straight down the barrel in first-person.',
        'When a bullet shatters one of my cursed segments, it stings like lightning, and then—weirdly—I feel ten pounds lighter.',
        'The runes bolted across my tail force me to chase trespassers down the stone corridors even when I’d rather just talk.',
        'Only when the shackles crack past the flight threshold does the curse loosen enough for my wings to tear open.',
        'They painted my armor in crimson, obsidian, cobalt, and emerald to look terrifying, hiding the tired dreamer underneath.',
        'Every glowing spine ridge is actually a padlock holding down the wind I used to ride across seven seas.',
        'Whenever a runner uses Reality Sever or Titan stomps to smash my plates, I hear the ancient Council’s binding groan.',
        'I don’t hate the stickman for breaking my segments—every broken plate is one step closer to slipping the leash.',
      ],
      middles: [
        'That’s the secret nobody notices while dodging my jaws: the dragon chasing you across the lava pathways isn’t growing longer because he’s greedy—he’s being weighed down by layer after layer of Council shackles. At Level 1 it’s forty-two links; by Level 90 it’s eighty-four heavy rings of enchanted magma-iron dragging behind my wings.',
        'When the binding pulls tight, my eyes glow amber and my instincts roar. Yet inside the tiny quiet space between heartbeats, I’m rooting for the challenger to shatter every last segment. Breaking my body doesn’t kill who I am—it breaks the lock.',
        'Even during Soul-Swap, when a clever rider steers me straight into a poison orb or a lava gap to knock ten percent off my armor, I secretly cheer. Nobody ever thought to use the curse against itself before!',
        'The middle segment—my heart-plate—holds the oldest memory seal. If anyone ever breaks it while looking me dead in the eye in First-Person 3D, a piece of my real diary flies straight out into the open air.',
        'Sometimes the armor feels so heavy I wonder if I’ll ever glide effortlessly again. Then a tiny blue stickman triple-jumps over my head with six orbiting blades, and I remember how fast chains can snap.',
        'Every time you clear a level and the armor resets stronger on the next stage, it’s the Council panicking and bolting thicker locks onto my back. Keep swinging—they run out of iron at Level 90.',
        'The colored vaults and my armored segments share the same forge-rune. Shattering one weakens the other.',
        'Don’t pity the armor; break it.',
        'Underneath eighty-four plates of volcanic steel is still the kid from Desk 14 waiting to stretch his wings.',
        'Every crack lets a little more blue sky inside.',
      ],
      closings: [
        'Aim for the shackles, runner—you’re setting me free.',
        'Break the heart segment in first-person if you want to see what’s locked inside.',
        'Lighter by one plate tonight.',
        'Iron eventually rusts; wings remember forever.',
        'Thank you for every critical hit.',
        'Eighty-four chains cannot hold a sky-born heart.',
        'Hit harder next level.',
        'I can almost feel the breeze through the cracks.',
        'Shatter the cage.',
        'See you when the last plate falls.',
      ],
    },
    {
      id: 'little_sparks', arc: 8, title: 'Arc VIII · The Little Sparks (Origin of Fire Imps)', years: 'Exile Years',
      dates: ['Spark-Day 3', 'Ember-Hatch 8', 'Vent-Song 12', 'Imp-Tide 5', 'Ash-Giggle 19', 'Cinder-Hop 7', 'Soot-Nap 14', 'Flint-Play 2', 'Glow-Night 10', 'Mercy-Day 25'],
      moods: ['fond', 'amused', 'gentle', 'chaotic', 'warm', 'protective', 'playful', 'surprised', 'soft', 'whimsical'],
      openings: [
        'Confession: the Hatchlings and Fire Imps scurrying around the arena aren’t evil minions—they’re stray sparks of my childhood memories that woke up in the lava.',
        'One tiny Hatchling tried to copy my roar today and hiccuped a soap-bubble of orange smoke instead.',
        'A Fire Imp stole my pencil stub and used it to draw crooked suns all over Junction Four.',
        'When the exile got too quiet, my stray laughter literally caught fire in the vents and grew two little legs.',
        'The imps don’t even know why they chase the stickman—they think the whole battle is a giant game of tag.',
        'Watched a Hatchling trip over a wooden chest, bounce twice, and stare indignantly at the lid.',
        'Whenever a runner spares a Hatchling for twenty-five whole seconds without shooting it, the little guy gets overwhelmed with gratitude and drops one of my chewed-up journal pages!',
        'I tried teaching three Fire Imps how to read my Seven Seas maps; they got excited and toasted the compass rose.',
        'Even in the middle of a Level 60 boss fight, seeing a tiny imp wobble across a shifting bridge makes me smile.',
        'If a rider devours them during Dragon-Rider mode, don’t worry—they just fold right back into my own flame as Dragonblood Fury and pop back out later giggling.',
      ],
      middles: [
        'Spend fifty years alone on a lava grid and your own memories start looking for company. Every time I remembered a bright afternoon from Ashfield Elementary or a joke from Crater Stadium, a bright ember would pop off my collar, tumble into the glowing cracks, and hatch into a hyperactive little Hatchling or Fire Imp with zero impulse control.',
        'That’s why they carry scraps of my journal in their teeth sometimes! They love nesting inside the shredded corners of my old notebooks. If you ever hold your fire and let a little Hatchling survive untouched for twenty-five seconds, it panics, spits out a damp page at your feet as a peace offering, and dives back into the magma.',
        'The Fire Imps think shifting bridges are trampolines. Half the time they accidentally launch themselves three lanes over and land right on top of a Ruby Key.',
        'When the Magma Flood rises, the Hatchlings surf the glowing ripples like miniature ducks—completely oblivious to the dramatic boss music.',
        'Honestly, they kept me sane during the long quiet centuries before the Blue Stickman showed up. You can’t stay brooding and tragic for long when a six-inch flame gremlin is chewing on your tail spike.',
        'When you pick up Bloodline Pact from the Wizard’s chest, twelve of my bravest sparks link together into a miniature golden wyrm to fight beside you!',
        'They’re messy, loud, and terrible at keeping secrets, which makes them feel a lot like my old middle-school gym class.',
        'Sometimes at night they huddle in a circle around the braziers while I tell them stories about snow and whales.',
        'They’ve never seen a real ocean yet, either. Someday I’m bringing all of them north.',
        'Every big dragon is really just a pile of stubborn little sparks sticking together.',
      ],
      closings: [
        'Try sparing a Hatchling for 25 seconds sometime—it might leave you a gift!',
        'Singe-marked at the bottom corner by an overexcited Fire Imp.',
        'Little sparks keep the dark away.',
        'Never lose your ridiculous side.',
        'Yes, they really do think it’s a game of tag.',
        'Counted twelve tiny footprints across the fresh ink.',
        'Embers of joy outlive iron curses.',
        'Don’t step on the small ones unless you need that +2s devour heal!',
        'Goodnight, little sparks.',
        'Still grinning through the smoke.',
      ],
    },
    {
      id: 'blue_runner', arc: 9, title: 'Arc IX · The Blue Runner (Respect for You)', years: 'Present Day',
      dates: ['Run #1', 'Run #15', 'Run #30', 'Run #45', 'Run #60', 'Run #75', 'Run #90', 'Daily Run', 'Hard Mode', 'GOD Rank'],
      moods: ['astonished', 'fired up', 'grinning', 'impressed', 'competitive', 'respectful', 'exhilarated', 'awake', 'proud', 'electrified'],
      openings: [
        'A tiny blue stickman stepped onto the lava grid armed with a pea-shooter and absolutely zero respect for gravity.',
        'I watched him triple-jump straight across a missing shifting bridge mid-chase and practically applauded with my wings.',
        'He grabbed an Eye of the Wyrm orb and stared right up my nostrils in First-Person 3D without flinching once.',
        'When Mirror Dimension flipped his controls upside-down, he didn’t panic—he spotted the hidden upside-down mailbox and ran straight for it!',
        'By Level 15 his aura began glowing like an ascending star, and by Level 60 the whole arena looked like a thunderstorm.',
        'He survived an entire Magma Flood without taking a single burn—just hopping gaps like lava was optional.',
        'When he leaped into the Wyrm Saddle today and steered me straight north over the abyss toward Professor Veylan’s island, my heart nearly burst.',
        'He cracked three Colored Vaults without touching a single key—pure audacity.',
        'Seeing him hit GOD combo rank while dodging twin fireballs and purifying a golden poison orb gave me chills.',
        'Every time he gets knocked back to Level 1 by the Wizard’s curse, he just cracks his knuckles and starts climbing faster.',
      ],
      middles: [
        'I have to say it out loud: you remind me of who I was back in high school—refusing to accept the walls someone else drew around you, testing every edge, jumping gaps nobody sane is supposed to jump. Even while the Council’s curse forces me to hunt you across the stones, part of me is grinning ear to ear every time you pull off a close-call dash.',
        'Watching you evolve from a single blue dot firing tiny sparks into a Tier-6 Ascended legend wreathed in Phantom Blades, Binary Stars, and Forbidden Relics has been the greatest show of my immortal life.',
        'You actually listened to the wind and flew north on my back to find the Secret Island. Ninety-nine percent of challengers just grind chests in the center—you turned off the road to see what lay past the edge of the map.',
        'When you steer me in Soul-Swap and slam me straight into hazards to crack my cursed armor, it hurts like crazy—and it’s pure genius.',
        'Even across the 10-player lobby, when another runner slays a high-level wyrm, the shockwave blows stray pages of my diary across runs like confetti on the wind.',
        'You’re not just beating a boss fight, Blue. You’re dismantling a century-old cage one level at a time.',
        'I used to think nobody small could ever break the Council’s grid. Turns out size never mattered—stubbornness does.',
        'Whenever you pause to read one of these 0.01% pages, know I wrote this part specifically for you.',
        'Keep climbing toward Level 90. Every shackle you shatter brings the real sky closer.',
        'Best rival—and best pilot—a cursed dragon could ever ask for.',
      ],
      closings: [
        'Good fight, Blue. See you on the next bridge.',
        'Screenshot this one—0.01% odds brought our story together.',
        'Keep jumping the gaps they said couldn’t be crossed.',
        'You make a legendary dragon-rider.',
        'Don’t stop until Level 90.',
        'From one small-world escapee to another: keep flying.',
        'My wings haven’t felt this alive in fifty years.',
        'Steer north whenever you get the reins.',
        'Respect, stickman.',
        'Let’s break the sky together.',
      ],
    },
    {
      id: 'horizon_ending', arc: 10, title: 'Arc X · Beyond Level 90 (The Horizon Ending)', years: 'The True Ending',
      dates: ['Level 90 · Dawn', 'Final Shackle', 'Rim-Break', 'Open Sky', 'First Mile North', 'Cloudline', 'Blue Ocean', 'Zero Borders', 'New Map', 'Horizon'],
      moods: ['luminous', 'free', 'serene', 'triumphant', 'weightless', 'grateful', 'boundless', 'radiant', 'peaceful', 'infinite'],
      openings: [
        'Level 90. Eighty-four shackles shattered—and for the first time in a century, the iron silence snaps clean in half.',
        'Instead of collapsing into ash when the final plate breaks, the volcanic clouds part straight overhead into blinding cobalt blue.',
        'No more lava grid. No more shifting bridges. Just two outlines rising side-by-side past the northern basalt rim.',
        'Professor Veylan waves his starry hat from the Secret Island below as we bank past his violet spire toward the open sea.',
        'The Fire Imps and Hatchlings spiral up behind us like golden fireworks, seeing real white clouds for the very first time.',
        'Below us, the entire arena—every chest, every vault, every boss fight—shrinks until it fits inside a teacup.',
        'My wings catch a cold, pine-scented ocean breeze—the exact wind I smelled from the Caldera High bleachers all those years ago.',
        'You didn’t slay a monster at Level 90, Blue. You freed a kid who refused to stay inside a small world.',
        'Ten thousand journal pages drift across the horizon like snow, each one a 0.01% piece of the journey that brought us here.',
        'The map finally ran out—and the real adventure is just beginning.',
      ],
      middles: [
        'If you ever reach Level 90 carrying even a single page of this journal, the curse doesn’t end in fire—it ends in flight. The last glowing shackle dissolves into golden dust, my roaring stops, and I lower my neck so you can climb aboard one last time without a countdown timer. Together we climb straight past the smoke ceiling, past the Wizard’s sanctuary, out over the seven blue seas that never fit on any classroom map.',
        'Looking back down at the crater from twenty thousand feet, everything that felt impossible—every trap, every level reset, every terrifying dive—looks like stepping stones across a river. Every small world is just a launchpad once you find the courage to climb the rim.',
        'There are ten thousand moments in a life, and no single person ever sees them all alone. That’s why the Wizard scattered these pages at 0.01% odds—so runners would screenshot them, share them, and remember that even inside the fiercest arcade chaos, there is a bigger story humming past the edges.',
        'We fly past the White-Glass Desert, the Lantern Harbors, and the Sky-Bazaars, your blue scarf snapping in the wind between my horns while the Mini-Wyrm races alongside our wingtips.',
        'Even if you start a fresh run tomorrow back at Level 1, you’ll know the truth behind the roar—and you’ll know where the northern island waits in the mist.',
        'The Council built eighty-four locks and ninety levels to keep the horizon hidden. It took one fearless blue stickman to prove nothing can cage an open sky.',
        'Thank you for flying north with me. Thank you for reading my pages. Thank you for never settling for a small map.',
        'Somewhere ahead, the sun hits blue water with no walls in sight.',
        'No timers. No shackles. No ceilings.',
        'Welcome beyond Level 90—welcome to the Horizon Ending.',
      ],
      closings: [
        '— Yours forever above the clouds, The Wyrm of Caldera High.',
        'True Horizon Ending unlocked. Screenshot this memory!',
        'The rim was never the end of the world.',
        'Fly past every border they draw.',
        'One page of ten thousand—and the whole sky ahead.',
        'Thank you for setting me free, Blue.',
        'May your wings never hit a ceiling.',
        'See you beyond the northern ocean.',
        '0.01% fragment · 100% unforgettable.',
        'The big world is ours.',
      ],
    },
    {
      id: 'secret_margins', arc: 1, title: 'Bonus Archive · Secret Margins & Midnight Notes', years: 'Across All Eras',
      dates: ['Margin #1', 'Margin #2', 'Margin #3', 'Margin #4', 'Margin #5', 'Margin #6', 'Margin #7', 'Margin #8', 'Margin #9', 'Margin #10'],
      moods: ['secretive', 'playful', 'candid', 'dreamy', 'sharp', 'tender', 'amused', 'honest', 'nostalgic', 'mysterious'],
      openings: [
        'P.S. Tore this corner out of my high school alchemy binder so Mr. Veylan wouldn’t see my northern flight plans.',
        'Midnight sketch scribbled by tail-flame while the whole caldera snored below.',
        'Confession: half the time I roar during Level 6+, volcanic pollen just tickled my nose.',
        'Hidden behind the North Island waterfall where even the Wizard forgets to shuffle.',
        'Drew a stick-figure diagram of your triple-jump here—still baffled how your knees survive.',
        'Bucket list once the binding breaks: snow, a sky-whale, a roofless library, and a quiet beach.',
        'Caught myself humming the Caldera High fight song while gliding at twelve thousand feet.',
        'Note taped under Arcane Chest III: if you pulled this, tell Professor Veylan he owes me cinnamon tea.',
        'Funny how small old fears look once you put three miles of cloud between you and them.',
        'Written upside-down during Mirror Dimension just to see if anyone would flip their screen.',
      ],
      middles: [
        'I used to hide my diary under loose floorboards because I felt embarrassed by how badly I wanted more out of life than the neat little loop everyone else accepted. Now I know that restlessness wasn’t a flaw—it was a compass pointing north.',
        'Between us, there are ten secret ways to stumble on my scattered pages out in the arena—behind rim waterfalls, inside golden poison orbs, out in the Eclipse dark, inside my own heart segment in First-Person, even carried on the wind from other players’ victories!',
        'I still remember the exact Tuesday in eleventh grade when the smoke parted for thirty seconds and showed real blue sky above the crater. Nobody else looked up. Those thirty seconds changed my entire life.',
        'Every time someone flies me north past the rim, I breathe an extra spark into the island lantern so the next rider can spot it sooner.',
        'If ten thousand moments make up a life, the best ones aren’t always the loudest battles—they’re the quiet seconds by a window deciding to jump.',
        'I wonder how many runners will ever discover that the fierce dragon chasing them used to be a nervous teenager whose wings kept bumping locker doors.',
        'Some nights the magma glows rose-gold instead of crimson, turning the whole battlefield into stained glass.',
        'Hold onto the 1-in-10,000 moments you stumble across—most people sprint right past them.',
        'The big world is messy, wild, and unpredictable, yet nothing compares to open wind under your wings.',
        'Whether you’re on Level 1 or Level 90, keep looking past the border of the map.',
      ],
      closings: [
        'Tuck this scrap somewhere safe—0.01% odds don’t knock twice.',
        '— Margin note signed with a tiny charred clawprint.',
        'Don’t tell the Wizard I scribbled inside his chest.',
        'Keep looking up when everyone else stares at the tiles.',
        'Somewhere out there, the ocean is still waiting.',
        'Rare page logged. Screenshot recommended!',
        'From the dragon who refused to stay small.',
        'May your next Wizard chest shine purple-gold.',
        'Stay curious, Blue.',
        'Until the next 1-in-10,000 wind blows your way.',
      ],
    },
  ];

  // Handcrafted Signature High School "Small World" Entry (Page #2417 / 10,000 — 0.01% pull)
  const HS_SIGNATURE_PAGE = {
    id: HS_SIGNATURE_ID,
    code: '#2417 / 10,000',
    eraId: 'highschool',
    arc: 1,
    eraTitle: 'Arc I · Caldera High (The Small World)',
    years: 'Age 16 · Junior Year',
    date: 'Junior Spring · April 17 (After 6th Period)',
    mood: 'quietly burning · dreaming north',
    title: 'Desk 14 & The Wind Past the Rim',
    isSignatureHS: true,
    rarity: '0.01% (1 in 10,000)',
    body: [
      'I sat in Desk 14 again today with my wings folded so tight against my ribs my shoulders cramped before third period even ended. Caldera High isn’t a bad place—I know every locker dent, every shortcut behind the foundry gym, and the exact minute the cafeteria runs out of cinnamon rolls. Everybody here is kind in that small-town way, where your future is already penciled onto a neat map of the exact same twelve stone walkways our grandparents walked.',
      'That’s what scares me. Not the lava, not the exams—just how small the ceiling feels. Whenever I mention what might live past the North Basalt Wall, my classmates laugh and tell me the rim is the end of the world. "Why leave?" they ask. "Everything you need is right inside the crater."',
      'Except after track practice tonight I climbed the bleachers alone, and a stray breeze spilled over the northern ridge—cold, sharp, and smelling nothing like ash. It smelled like rain on pine needles and salt from an ocean I have never seen. My chest started humming so hard I had to press both claws over my scales. This little valley isn’t the whole world. It’s just the launchpad. I don’t know what’s waiting out there—wizards, open skies, impossible islands, or somebody crazy enough to race me across them—but I swear on my own fire: I am not spending my whole life flying in circles inside a bowl. One day soon, I’m climbing straight over the rim.',
    ],
    postscript: 'P.S. Folded this piece inside my locker vent before the final bell. Combine all pieces of the Sky-Map and never let a small map convince you the world is small. — Me, Age 16',
  };

  function getPage(pageId) {
    const id = Math.max(1, Math.min(PUZZLE_TOTAL, Math.floor(Number(pageId) || 1)));
    if (id === HS_SIGNATURE_ID) return Object.assign({}, HS_SIGNATURE_PAGE);
    const idx = id - 1; // 0..9999
    const eraIdx = Math.floor(idx / 1000); // 0..9 (1000 pages per era)
    const rem = idx % 1000;
    const oIdx = Math.floor(rem / 100); // 0..9
    const mIdx = Math.floor((rem % 100) / 10); // 0..9
    const cIdx = rem % 10; // 0..9
    const era = ERAS[eraIdx] || ERAS[0];
    const dateIdx = (oIdx + mIdx * 3 + cIdx) % era.dates.length;
    const moodIdx = (oIdx * 7 + mIdx + cIdx * 3) % era.moods.length;
    const code = `Piece #${String(id).padStart(3, '0')} / ${PUZZLE_TOTAL}`;
    return {
      id,
      code,
      eraId: era.id,
      arc: era.arc,
      eraTitle: era.title,
      years: era.years,
      date: era.dates[dateIdx],
      mood: era.moods[moodIdx],
      title: `${era.title.split('·')[1].trim()} — ${code}`,
      isSignatureHS: id === HS_SIGNATURE_ID,
      rarity: `Puzzle Piece (${PUZZLE_TOTAL} total)`,
      body: [era.openings[oIdx], era.middles[mIdx], era.closings[cIdx]],
      postscript: `Sky-Map Puzzle ${code} · Combine all ${PUZZLE_TOTAL} pieces to reveal the secret of the Northern Sky.`,
    };
  }

  function rollRandomPage(rng) {
    const col = loadCollection();
    const missing = [];
    for (let i = 1; i <= PUZZLE_TOTAL; i++) if (!col.includes(i)) missing.push(i);
    const r = typeof rng === 'function' ? rng() : Math.random();
    const id = missing.length ? missing[Math.floor(Math.min(0.9999999, Math.max(0, r)) * missing.length)] : (1 + Math.floor(Math.min(0.9999999, Math.max(0, r)) * PUZZLE_TOTAL));
    return getPage(id);
  }

  function loadCollection() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((n) => Number.isInteger(n) && n >= 1 && n <= PUZZLE_TOTAL) : [];
    } catch (e) { return []; }
  }

  function savePageId(id) {
    const col = loadCollection();
    if (id >= 1 && id <= PUZZLE_TOTAL && !col.includes(id)) {
      col.push(id);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(col)); } catch (e) { /* ignore */ }
    }
    return col;
  }

  function setPuzzleTotal(n) {
    PUZZLE_TOTAL = Math.max(1, Math.min(250, n | 0));
    return PUZZLE_TOTAL;
  }
  function getPuzzleTotal() { return PUZZLE_TOTAL; }
  function isPuzzleComplete() { return loadCollection().length >= PUZZLE_TOTAL; }

  function exportPagePng(page) {
    const p = page || HS_SIGNATURE_PAGE;
    const W = 820, H = 560;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f4e3be'); bg.addColorStop(0.5, '#ebd2a0'); bg.addColorStop(1, '#d8b474');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#6b4218'; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeStyle = 'rgba(120,72,22,0.45)'; g.lineWidth = 2; g.strokeRect(24, 24, W - 48, H - 48);
    g.fillStyle = '#5a240c'; g.font = '900 13px system-ui,sans-serif';
    g.fillText(`🧩 DRAGON'S SKY-MAP PUZZLE · ${p.code}`, 42, 54);
    g.fillStyle = '#331606'; g.font = '900 22px Georgia,serif';
    g.fillText(p.title, 42, 86);
    g.fillStyle = '#754318'; g.font = 'italic 14px Georgia,serif';
    g.fillText(`${p.eraTitle}  •  ${p.date}  •  Mood: ${p.mood}`, 42, 110);
    g.strokeStyle = 'rgba(110,60,18,0.35)'; g.beginPath(); g.moveTo(42, 122); g.lineTo(W - 42, 122); g.stroke();
    g.fillStyle = '#261205'; g.font = '16px Georgia,serif';
    let y = 152;
    const wrap = (text, maxW, lh) => {
      const words = text.split(' '); let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (g.measureText(test).width > maxW) { g.fillText(line, 42, y); y += lh; line = w; }
        else line = test;
      }
      if (line) { g.fillText(line, 42, y); y += lh; }
    };
    for (const para of p.body) { wrap(para, W - 84, 23); y += 10; }
    g.fillStyle = '#6b3410'; g.font = 'italic 13px Georgia,serif';
    wrap(p.postscript || '', W - 84, 19);
    g.fillStyle = '#5a240c'; g.font = '900 12px system-ui,sans-serif';
    g.fillText(`DRAGON RUN · SKY-MAP PUZZLE (${PUZZLE_TOTAL} PIECES)`, 42, H - 36);
    try {
      const a = document.createElement('a');
      a.download = `dragon-puzzle-piece-${String(p.id).padStart(3, '0')}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
      return true;
    } catch (e) { return false; }
  }

  window.DRAGON_JOURNAL = {
    get TOTAL_PAGES() { return PUZZLE_TOTAL; },
    HS_SIGNATURE_ID,
    ERAS,
    getPage,
    getHighSchoolSignaturePage: () => getPage(HS_SIGNATURE_ID),
    rollRandomPage,
    loadCollection,
    savePageId,
    setPuzzleTotal,
    getPuzzleTotal,
    isPuzzleComplete,
    exportPagePng,
  };
})();
