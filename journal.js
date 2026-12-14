// Dragon Run — The 10,000-Page First-Person Dragon's Life Journal
// Each uniquely numbered page (#0001–#10000) has an exact 1 / 10,000 (0.01%) pull probability.
(() => {
  'use strict';

  const TOTAL_PAGES = 10000;
  const HS_SIGNATURE_ID = 2417; // 0.01% (1 in 10,000) Signature High School "Small World" Page
  const STORAGE_KEY = 'dragon_run_journal_v1';

  const ERAS = [
    {
      id: 'hatchling', title: 'Era I · The Warm Shell', years: 'Age 0–4',
      dates: ['Ash-Month 3', 'Ash-Month 11', 'Ember-Day 4', 'Ember-Day 19', 'Cinder-Week 2', 'Cinder-Week 6', 'Smoke-Tide 1', 'Smoke-Tide 9', 'Hearth-Day 7', 'Hearth-Day 14'],
      moods: ['curious', 'sleepy', 'restless', 'warm', 'small', 'listening', 'hungry', 'wide-eyed', 'quiet', 'bright'],
      openings: [
        'Before I knew what walls were, I thought the whole universe was the glow of hearthstone breathing through my shell.',
        'I cracked my first sliver of skylight today and saw two sparks drift upward like tiny golden moths.',
        'My mother coiled around the basalt shelf and told me never to lean over the rim because the sky had no railings.',
        'The pebble I swallowed to settle my stomach turned out to be warm obsidian from the deep vents.',
        'Every time the volcano hummed beneath the nest, the soot on the ceiling danced in slow rings.',
        'I measured the nest in tail-lengths: seven steps left, seven steps right, and then only orange dark.',
        'My wings were no bigger than folded parchment, itchy along the ridge where the first spines wanted out.',
        'Someone dropped a single drop of rain through the chimney crack, and it hissed against my snout like a secret.',
        'I practiced my smallest puff of smoke in the corner so nobody would laugh if it came out sideways.',
        'Even from the cradle-ledge I kept craning my neck upward, trying to see where the rising sparks went after they vanished.',
      ],
      middles: [
        'Everyone in the cavern spoke of the Caldera as if it were all that existed, a cozy bowl with a lid of clouds. I believed them at noon, when the soup pots rattled, but never at midnight when a cold breeze slipped through the vents carrying a smell that did not belong to ash.',
        'When I asked what lived above the smoke-cap, my uncle tapped his horn against the stone and said only foolish drakes look past the next meal. Still, I saved a smooth blue stone that fell from somewhere far higher than our roof.',
        'I pressed my ear to the warm floor and heard water—not boiling magma, but something patient and silver running miles away behind the basalt. Nobody else seemed to notice it, or maybe they had stopped listening.',
        'My scales were still soft copper back then, too light to hold heat, so I huddled near the lantern cracks and traced maps in the dust with one claw. Every map I drew had a door in the northern wall.',
        'Older hatchlings bragged about how fast they could sprint around the inner ring. I preferred sitting by the draft-hole, letting the strange crisp air tickle my nostrils until my eyes watered.',
        'Once a feather drifted down the updraft—white as chalk, not singed at all. I hid it under my sleeping moss because I had a feeling the elders would burn anything that proved there was a roof above our roof.',
        'They taught us the names of twelve rocks and four kinds of lava before they taught us a single word for horizon. I had to invent my own word for the line where orange haze turns into something deeper.',
        'I tried climbing the east chimney before my claws could hold, slipped two spans, and landed on a pile of warm cinders. Even bruised, I grinned, because for half a second the air smelled like pine.',
        'In my dreams the cavern walls unfolded like petals, and beneath my belly lay fields of green fire that did not burn. I woke up scratching those shapes onto slate.',
        'I kept asking why wings exist if all the roads are flat. Nobody gave me an answer that didn’t sound like a warning.',
      ],
      closings: [
        'I tucked my tail tight and promised myself I would remember the smell of that cold wind.',
        'Maybe I am too small right now, but my wings itch like they already know a bigger sky.',
        'Tomorrow I will climb one ledge higher while everyone is napping.',
        'If there is an edge to this bowl, I want to put both claws on it and look over.',
        'I hid this scrap of slate behind the loose brick so I won’t forget who I was before I got careful.',
        'The embers keep rising and never come back down—maybe they found somewhere better.',
        'One day I won’t have to whisper when I ask what is out there.',
        'Until then, I will keep collecting every stray breeze that sneaks past the rim.',
        'Even a small flame leans toward open air.',
        'Goodnight to whatever waits past the smoke.',
      ],
    },
    {
      id: 'elementary', title: 'Era II · Ashfield Nestling School', years: 'Age 5–12',
      dates: ['Term 1 · Day 4', 'Term 1 · Day 18', 'Term 2 · Day 7', 'Term 2 · Day 22', 'Term 3 · Day 3', 'Term 3 · Day 15', 'Summer Vent 6', 'Summer Vent 19', 'Frost-Ash 2', 'Frost-Ash 11'],
      moods: ['awkward', 'hopeful', 'restless', 'daydreaming', 'stubborn', 'quiet', 'amused', 'wondering', 'bold', 'thoughtful'],
      openings: [
        'I accidentally singed my spelling slate in third period because I sneezed while staring out the high grate.',
        'The schoolyard was three basalt plazas wide, and if you flew higher than the flagpole they took away recess.',
        'Our geography teacher unrolled the Official Map of Everything—it was literally just our caldera with a neat black border.',
        'My horns came in lopsided this spring, and every desk was built for drakes who kept their elbows tucked.',
        'During lunch I traded two sulfur figs for a cracked brass spyglass someone found near the old mine shaft.',
        'We had to memorize all forty-eight safety rules of the Stone Grid today; rule one was "Never step off the lit tiles."',
        'I sat on the bleachers after track drills, watching dust motes climb a thin beam of real sunlight.',
        'The hall monitor scolded me for stretching my wings between bells, saying there wasn’t room for drama in Corridor B.',
        'My notebook margins have more clouds and mountain peaks in them than arithmetic.',
        'Rain leaked through the gymnasium dome today, and for ten minutes every kid stood quiet listening to it.',
      ],
      middles: [
        'When I raised my claw and asked what lay past the black ink border on the classroom map, the whole room giggled like I had asked what lived inside a spoon. The teacher smiled patiently and said, "Nothing useful, kiddo." I wrote "NOTHING USEFUL?" in giant letters inside my locker.',
        'Everyone already knew what job they wanted—bridge tender, vault smith, ember courier—all neat loops on the same dozen streets. When it was my turn to read my essay aloud, I stammered and folded the paper because "I want to fly until the map runs out" sounded ridiculous in a room with no windows.',
        'After school I walked all the way to the North Fence with my spyglass. Through the heat shimmer I swear I saw a floating spire of pale violet stone hanging over the abyss, completely off the grid. When I told my classmates the next morning, they said it was just sulfur haze.',
        'I wasn’t angry at our town; the bakery smelled good and the lantern festival was pretty. It just felt like wearing shoes two sizes too tight—every step reminded me I was growing into a shape the hallways hadn’t planned for.',
        'Our librarian had one locked cabinet of "Outside Folktales" with salt-stained covers. She caught me staring through the glass and quietly slipped me a bookmark shaped like a compass rose.',
        'We ran laps around the central square until our claws clicked in unison. Halfway through lap six I realized I could memorize every crack in the pavement with my eyes shut, and that scared me more than falling.',
        'My best friend dared me to glide off the roof of the old foundry. I only stayed aloft for four seconds, just long enough to see past the smokestacks—and out there, miles past the orange glow, the sky wasn’t orange at all. It was blue.',
        'I started keeping a tin box of clues: one smooth sea-glass pebble, a dried leaf that wasn’t ash-grey, and three torn pages from a traveler’s almanac. Proof that our valley was a room, not the whole house.',
        'The elders kept saying the world outside was dangerous and chaotic, as if staying small forever wasn’t its own kind of danger.',
        'Every bell rang on the exact same minute every single day. I wondered what a place sounded like when nobody owned the clock.',
      ],
      closings: [
        'I pressed the brass compass bookmark inside this page so it wouldn’t get lost.',
        'If there’s a blue sky out there, I’m going to see it with my own eyes—not through a grate.',
        'Ten more inches of wingspan and I won’t need a roof to launch from.',
        'They can keep their neat black border; I’m drawing my own arrows past it.',
        'I tucked my journal inside my gym bag before the bell rang.',
        'Maybe I’m the weird kid in Row Three, and maybe that’s okay.',
        'Some day I’ll send a postcard back to Ashfield—if I can figure out how mail works out there.',
        'My claws still smell like chalk and smoke, and my head is full of clouds.',
        'Keep the spyglass dry. Keep looking north.',
        'The world has to be bigger than three plazas.',
      ],
    },
    {
      id: 'highschool', title: 'Era III · Caldera High (The Small World)', years: 'Age 14–18',
      dates: ['Sophomore Fall · Oct 12', 'Junior Winter · Jan 19', 'Junior Spring · Apr 4', 'Senior Fall · Sep 28', 'Senior Winter · Dec 6', 'Senior Spring · Mar 17', 'Exam Week · May 9', 'Late Night · Nov 3', 'After Practice · Feb 14', 'Graduation Eve · Jun 1'],
      moods: ['restless', 'electric', 'homesick for elsewhere', 'quietly burning', 'determined', 'wistful', 'wide awake', 'uncontained', 'hopeful', 'searching'],
      openings: [
        'Senior year at Caldera High feels like trying to unfold twenty-foot wings inside a locker hallway built for hatchlings.',
        'I sat in the back row of Basalt History again today, chin on my claws, watching the ceiling fan turn the same slow circle it has turned since I was fourteen.',
        'Friday night lights at the Crater Stadium—everyone cheering on the same three blocks where our parents grew up, and their parents before them.',
        'My homeroom locker barely shuts anymore; my notebooks, scarred scale-wax, and folded sky-charts spill out every time the bell rings.',
        'After varsity wing-conditioning I stayed on the bleachers until the floodlights clicked off one by one, leaving only the red rim-glow of our tiny town.',
        'The guidance counselor slid a pamphlet across the desk: "Proud Careers Inside the Ring." Not a single page mentioned what sits beyond the northern cliffs.',
        'I walked home along the same lit walkway I’ve walked a thousand times, counting the seventeen flagstones between the arcade and the bridge.',
        'Lunch period on the upper courtyard—everyone talking about prom and who got assigned to which patrol lane, while I stared at a single white cloud drifting past the crater lip.',
        'I wrote my name on the underside of Desk 14 today, right next to five generations of drakes who never left the zip code.',
        'Rain hissed against the high school skylight during fifth-period alchemy, and for once the whole classroom went dead silent.',
      ],
      middles: [
        'Don’t get me wrong—I don’t hate this small world. I know the name of every shopkeeper, the exact creak of the third stair at the gym, and which corner catches the warmest draft in winter. That’s the problem: I know *all* of it. Every corridor loops back into itself. Yet whenever a high wind spills over the northern ridge, it carries the scent of cold pine, salt water, and open distance—proof that this caldera is only a teaspoon scooped out of an ocean I haven’t touched yet.',
        'My classmates look at me sideways when I say I think there are whole continents beyond the volcanic wall—places where roads don’t end at lava pits, where creatures walk upright without scales, where the sky goes on for a thousand miles without a ceiling of ash. They laugh and tell me to stop reading smuggled atlases, to be realistic, to pick a cozy stretch of stone and settle down. But my chest literally aches when I imagine spending my whole life flying in circles inside a bowl.',
        'Tonight I climbed up to the water tower behind the football field—just me, my beat-up backpack, and this journal. From up there I could see the entire town in a single glance: every house, every streetlamp, every bridge we were told was the whole earth. It looked so fragile, and so small. And just past the rim, a ribbon of stars I’ve never seen from ground level stretched out like an invitation with my name on it.',
        'In literature class we read an old myth about a dragon who flew so far north he forgot the taste of sulfur and learned the names of seven seas. The teacher called it a cautionary fable about pride. I underlined every single line twice. If wanting to see how big the world really is counts as pride, then I don’t want to be humble in a cage.',
        'I caught my reflection in the dark trophy case after school—horns finally sharp, ember-light flickering in my throat—and realized I’m almost out of excuses. In a few months they’ll hand me a diploma and a map of the exact same streets I’ve walked since I was five. Part of me is terrified of leaving everyone I know behind. A bigger part of me is terrified of waking up at forty and realizing I never once tested how far my wings can carry me.',
        'Every time the shifting bridges clank shut at curfew, it feels like the town is tucking us into a box and snapping the lid. I lay awake on my bed listening to the vents sigh, tracing constellations on the plaster ceiling, wondering if somebody out there in the big world is staring at the same moon and feeling just as boxed in.',
        'I tried explaining it to my lab partner while we cleaned up flasks: it isn’t that I think I’m better than this small town, it’s that I can *feel* the rest of the world humming past the walls like music playing in the next room. Once you hear it, you can’t pretend the silence is enough.',
        'Coach told me I hold back during flight drills so I don’t overshoot the net. He’s right. Every time I pump my wings twice, I’m already bumping against the boundary markers. How are you supposed to learn what you’re made of when the sky has a fence around it?',
        'Found an old weathered postcard wedged behind the library radiator—half-burnt, showing a coastline of blue water and snow-capped peaks. No return address. I taped it inside the front cover of this journal. Whoever dropped it proved one thing: the rim isn’t the end of the story.',
        'Sometimes I feel guilty for dreaming of leaving while my friends are busy decorating their lockers and planning their lives right here. I love them, truly. I just know that if I fold my wings to fit this valley forever, the fire in my chest will go out.',
      ],
      closings: [
        'One day soon, I’m not turning back at the north wall—I’m climbing straight over it.',
        'If anybody ever finds this torn page years from now: don’t let a small map convince you the world is small.',
        'I zipped my hoodie over my wings, tucked this notebook under my arm, and looked north one last time before heading home.',
        'Graduation is sixty days away. Beyond the smoke, the real world is waiting.',
        'I don’t know what’s out there yet—oceans, wizards, stickmen, or stars—but I refuse to die without finding out.',
        'My wings are too big for Corridor B, and my heart is too big for a single crater.',
        'Note to my future self: whatever happens out there, remember how badly you wanted the open sky.',
        'The bell rings at 7:45 tomorrow, same as always. My mind is already a hundred miles past the rim.',
        'Folded this page twice and hid it behind my locker vent—just in case I finally make the jump.',
        'There has to be more to this big world than the walls we grew up inside. I’m going to prove it.',
      ],
    },
    {
      id: 'first_flight', title: 'Era IV · First Flight Above the Rim', years: 'Age 18–20',
      dates: ['Dawn 1', 'Dawn 9', 'Gale-Day 4', 'Gale-Day 17', 'Cloudbreak 2', 'Cloudbreak 14', 'High-Sun 6', 'High-Sun 21', 'Star-Watch 3', 'Star-Watch 12'],
      moods: ['breathless', 'exhilarated', 'dizzy', 'free', 'awestruck', 'windburned', 'triumphant', 'trembling', 'alive', 'weightless'],
      openings: [
        'I did it. I didn’t slow down at the northern basalt wall—I folded my ears back and punched straight through the smoke ceiling.',
        'My lungs burned with the coldest, cleanest air I have ever tasted in eighteen years of living.',
        'Below me, Caldera High looked smaller than a fingernail, and the whole town I thought was the universe fit inside a teacup.',
        'The first real cloud I flew through soaked my snout in mist instead of soot, and I laughed so loud I nearly stalled.',
        'No ceiling. No boundary nets. Just a bowl of cobalt sky so huge my stomach dropped.',
        'I glided for twenty straight minutes without flapping once, riding a thermal off a snowy ridge I didn’t know existed.',
        'My scales turned bright gold in unfiltered sunlight—I never even knew what color I really was down in the ash.',
        'For the first time in my life, I heard birds singing instead of lava vents groaning.',
        'I landed on a granite peak outside the valley and stared at a river curling toward the horizon like poured silver.',
        'Every muscle in my shoulders aches from the climb, and I have never felt lighter.',
      ],
      middles: [
        'All those years people told me there was nothing past the rim, and yet in a single morning I saw pine forests, mirrored lakes, and three mountain ranges marching off into mist. I sat on a cliff ledge catching my breath, half wanting to shout back down into the valley so everyone could hear, and half knowing they wouldn’t believe me until they felt the wind themselves.',
        'I dropped low over an ocean bay and watched my own shadow race across whitecaps. The salt spray stung my eyes, and I remembered that tiny sea-glass pebble I hid under my moss as a hatchling. It was real. Every impossible rumor in my notebook margins was real.',
        'Night fell without the orange glow of magma underneath me, and the stars came out by the million—not the faint dozen we could squint at through the crater haze, but rivers of silver light pouring from horizon to horizon.',
        'I met a flock of migrating geese who panicked for three seconds until they realized I wasn’t hunting, just grinning like an idiot and matching their V-formation.',
        'My wings trembled from altitude, so I tucked into a mossy cave above the timberline and warmed my claws over a tiny spark. Even alone in the dark, I felt less lonely than I had in a crowded hallway.',
        'From ten thousand feet up, borders look ridiculous. The rivers don’t stop for walls, and neither does the wind.',
        'I practiced loops and vertical dives until the clouds spun like cream, discovering speed I was never allowed to feel inside the schoolyard.',
        'Twice I looked back toward the faint orange smudge of home—just a pinpoint of ember-light in the south—and thanked it for keeping me warm long enough to grow wings.',
        'I scribbled coordinates on the back of my old hall pass, realizing I had already flown farther in one afternoon than my grandfather flew in eighty years.',
        'Everything out here is louder, colder, sharper, and ten times more terrifying than the valley—and I wouldn’t trade a single second of it.',
      ],
      closings: [
        'Keeping my nose pointed north until the maps run out completely.',
        'Turns out the sky doesn’t have a roof after all.',
        'Signed with frost on my wingtips and salt on my snout.',
        'Caldera High feels a lifetime behind me already.',
        'Tomorrow I follow the silver river all the way to the sea.',
        'If fear is the price of a horizon this wide, I’ll pay it gladly.',
        'First real night under open stars—couldn’t sleep a wink for smiling.',
        'Page dried by campfire light on a ridge with no name.',
        'I was right. The world really is huge.',
        'Onward.',
      ],
    },
    {
      id: 'wandering', title: 'Era V · Cities of Cloud & Salt', years: 'Age 21–35',
      dates: ['Harbor-Moon 5', 'Harbor-Moon 19', 'Lantern-Eve 2', 'Lantern-Eve 16', 'Monsoon 8', 'Monsoon 23', 'Steppe-Wind 4', 'Steppe-Wind 11', 'Solstice 1', 'Solstice 15'],
      moods: ['seasoned', 'curious', 'nostalgic', 'wary', 'charmed', 'restless', 'wise', 'hungry for stories', 'travel-worn', 'awed'],
      openings: [
        'I traded a shed gold scale at the sky-bazaar for three jars of cinnamon tea and a tattered sea-chart.',
        'The cliffside lanterns of the Salt Kingdom look like constellations spilled down the rocks.',
        'A young apprentice wizard offered to share his campfire if I promised not to sneeze on his scrolls.',
        'I slept curled inside an abandoned lighthouse while storm waves hammered the stones below.',
        'Every kingdom has a different word for dragon—some whisper it like a curse, others like a weather forecast.',
        'Today I crossed a desert of white glass where my footsteps rang like wind chimes.',
        'Watched human children fly paper kites shaped clumsily like me; I gave them a gentle updraft from behind the dunes.',
        'My journal leather is cracked with sea salt, mountain sleet, and ink from seven different ports.',
        'I learned how to brew cedar-bark tea over my own breath without scorching the kettle.',
        'Met an old tortoise who claimed he knew the northern floating island before the wizards moved it.',
      ],
      middles: [
        'The wider the world gets, the stranger it is how much everyone still fears what sits past their own fence. Kings build towers to keep the sky out, merchants lock wonders inside iron vaults, and yet every tavern has at least one kid staring out the window the exact way I used to stare out of third-period history.',
        'I spent a week perched above the Grand Observatory listening to astronomers argue about whether the stars are fires or distant suns. When I finally dropped a warm pebble near their telescope to say hello, two of them fainted and the third asked if I knew the melting point of quartz.',
        'Not all of the big world is kind. I saw armies marching for patches of dirt smaller than my old football field, and wizards bottling lightning just to sell it back to villages. Still, for every ugly thing I passed, I found a quiet kindness tucked in the cracks.',
        'Sometimes, drifting over a bustling harbor, I catch the faint scent of woodsmoke and suddenly remember my mother’s hearth and the creak of the gymnasium bleachers. You can leave a small world behind and still carry a pocket of its warmth inside your ribs.',
        'A wandering mapmaker asked to sketch my wingspan in charcoal. In exchange he drew a tiny secret island far north of the volcanic chains, ringed in violet mist, and whispered that an eccentric wizard keeps three fate-chests there.',
        'I learned to fly silent through fog banks so nervous watchtowers wouldn’t loose ballista bolts at me. Growing big teaches you how easily shadows get mistaken for monsters.',
        'In the emerald archipelago I swam beneath warm turquoise water for the first time, steam bubbling off my collar while silver fish darted between my horns.',
        'I met other dragons out here—ancient, solitary ones who guarded hoards of dusty coins. When I showed them my journal, they scoffed and asked where my gold was. They didn’t understand that stories weigh less in flight.',
        'Every scar along my flank has a country attached to it now, and every horizon still hides another ridge behind it.',
        'I wonder if the friends I left at Caldera High ever look up during a storm and wonder if that silhouette above the clouds is me.',
      ],
      closings: [
        'Packed my tea tin and headed east before the harbor bells woke.',
        'The world keeps getting bigger every time I think I’ve seen the corners.',
        'Tucked a pressed salt-blossom between these pages.',
        'Note to self: wizards with three chests never offer a fair trade—ask questions first.',
        'Even miles from home, I still write like a kid hiding behind a desk.',
        'Tomorrow the trade winds shift north.',
        'Gold rusts in the dark; memories keep their glow.',
        'Still flying, still listening.',
        'If I ever lose this journal, whoever reads it—keep going past the border.',
        'Ink low. Sky clear.',
      ],
    },
    {
      id: 'war_of_crowns', title: 'Era VI · The War of Borrowed Crowns', years: 'Age 36–55',
      dates: ['Siege-Ash 3', 'Siege-Ash 18', 'Iron-Winter 6', 'Iron-Winter 24', 'Red-Comet 1', 'Red-Comet 13', 'Treaty-Eve 9', 'Truce-Day 2', 'Shatter-Moon 7', 'Eclipse 11'],
      moods: ['grim', 'defiant', 'weary', 'fierce', 'haunted', 'guarded', 'resolved', 'scarred', 'quiet', 'unbroken'],
      openings: [
        'The High Council tried to chain the mountain winds tonight, and the sky itself groaned like bent iron.',
        'They forged colored metal vaults—Ruby, Cobalt, Emerald—to lock away the relics they stole from the sky temples.',
        'Three war-wizards cornered me over the obsidian gorge, promising peace if I surrendered my flight.',
        'I pulled an enchanted harpoon from my shoulder and melted the tip into a souvenir ring.',
        'Smoke hid the stars again, and for the first time in thirty years I felt that old small-world claustrophobia creeping back.',
        'The same wizard who once shared cinnamon tea with me stood on the citadel wall holding a binding staff.',
        'They split the relic weapons into twenty shards and hid them inside wooden crates across the volcanic bridges.',
        'My fire runs hotter now, not out of joy, but because someone keeps trying to put a collar on the horizon.',
        'I flew all night to warn the coastal villages before the magma sluices broke.',
        'History books will probably paint me as the villain with the fangs—it’s easier than admitting they started the fire.',
      ],
      middles: [
        'They offered me a crown if I would patrol their borders and burn anyone who crossed. I laughed until smoke rolled out my nose. I didn’t leave a small town just to become the fence for someone else’s empire. So they called me a menace and began building the shifting stone labyrinth.',
        'Every colored vault they hammered shut hummed with stolen starlight—Ascension relics too volatile for mortal hands. They thought burying them over open lava would keep them safe forever.',
        'In the middle of the siege I caught sight of the Northern Wizard vanishing through a violet portal with three identical chests under his cloak. He winked at me before the mist closed, muttering something about "balancing the scales."',
        'My body grew longer and heavier as the binding runes latched onto each segment of my spine, turning my scales into armored plates. They couldn’t kill my spirit, so they tried to weigh me down with stone and flame.',
        'Between battles I still tore out blank pages and wrote down the small things—the sound of rain on tin, the taste of sweet figs—so the war wouldn’t turn my whole head into cinders.',
        'They severed the northern bridges so no one on foot could ever reach the Wizard’s Sanctuary again. Only wings could cross that gulf.',
        'I realized too late that the binding spell wasn’t meant to destroy me; it was meant to trap me on a grid of glowing roads, chasing trespassers in endless loops.',
        'Even as the hex tightened around my ribs, I hid scraps of this journal inside the northern mist so the truth wouldn’t burn with the citadel.',
        'A dragon in chains still remembers the shape of the ocean.',
        'If they force me back into a small world, I will break every bridge in it before I forget the sky.',
      ],
      closings: [
        'The binding circle closes at dawn. I won’t go quietly.',
        'Locked my oldest memories behind the third scale from my heart.',
        'May the wind carry these loose pages farther than I can fly tonight.',
        'Even cursed scales still catch the sun.',
        'Never trust a council that fears open skies.',
        'Holding on to who I was before the armor.',
        'The north island is still out there—I can feel its hum.',
        'If anyone breaks my curse, tell them thank you.',
        'Fire stays bright longest in the dark.',
        'End of the free sky—for now.',
      ],
    },
    {
      id: 'exile_grid', title: 'Era VII · Exile to the Lava Grid', years: 'Age 56–90',
      dates: ['Cycle 104', 'Cycle 219', 'Cycle 388', 'Cycle 512', 'Cycle 640', 'Cycle 771', 'Cycle 895', 'Cycle 1024', 'Cycle 1180', 'Cycle 1409'],
      moods: ['lonely', 'patient', 'restless', 'brooding', 'philosophical', 'half-asleep', 'watchful', 'wistful', 'enduring', 'hopeful'],
      openings: [
        'Another hundred loops around the glowing pathways, and every tile still clicks beneath my claws like a metronome.',
        'The irony isn’t lost on me: I escaped one tiny town only to be cursed to pace an even smaller grid of floating roads.',
        'The shifting bridges drop into the magma on clockwork timers, groaning like tired hinges.',
        'Sometimes, when the binding spell loosens for ten seconds, I spread my wings and dive just to remember what lift feels like.',
        'Dust settles on the ruby, cobalt, and emerald vaults while nobody comes to claim the keys.',
        'I count the braziers to pass the centuries—thirty-six flames, all burning the exact same shade of amber.',
        'A stray ember drifted north tonight, straight past the edge toward the Wizard’s secret island.',
        'My segments ache with stored lightning and ancient spells, waiting for somebody brave enough to shatter them.',
        'I wrote this entry with a charred claw on the back of a cracked vault seal.',
        'When the lava goes quiet between tides, I can almost hear the old ocean I flew over fifty years ago.',
      ],
      middles: [
        'Funny thing about cages: after a few decades you start recognizing every brick, just like back at Caldera High. The binding compels me to chase anyone who sets foot on the stone, yet deep behind the roaring instinct there is still that quiet kid from third-period history hoping someone clever enough will outsmart the grid.',
        'Every time the magma floods the low corridors, I curl up on the junction stones and think about the journals I scattered. If even one page reaches somebody who feels stuck in a tiny routine, maybe the exile wasn’t completely wasted.',
        'The fire imps and hatchlings chatter endlessly in the vents, loyal little sparks, though none of them remember what snow looks like.',
        'Sometimes the eclipse sweeps across the caldera and everything goes pitch black except my eyes—and in that dark I swear I can see the faint violet beacon of the Northern Island.',
        'I’ve memorized all twenty classic relics tucked inside the wooden chests and all sixty Ascension seals stacked beyond Level 15. Whoever survives that climb is going to shine brighter than a comet.',
        'The wizard drops by the northern edge once a decade just to shuffle his three chests and mutter riddles into the smoke. He never unties my leash, though he always leaves a fresh sheet of parchment on the wind.',
        'People assume dragons roar because we’re angry. Half the time we’re just shouting to see if the canyon echoes back.',
        'I practice hovering above the northern gap whenever the spell blinks, measuring how far a rider could push me if they dared take the reins.',
        'Even in exile, my claws itch whenever a crisp wind blows south from beyond the rim.',
        'Wait long enough on any road and eventually a stranger walks onto it.',
      ],
      closings: [
        'Still pacing the square. Still watching the northern fog.',
        'If a challenger ever mounts my back—steer north. Trust me.',
        'One loop ends, another begins.',
        'Kept the best page tucked under my collar-plate.',
        'Maybe tomorrow the silence breaks.',
        'The embers remember the sky even when the stone forgets.',
        'Waiting for footsteps on the first bridge.',
        'Don’t let the routine turn your heart to basalt.',
        'North past the lava. Always north.',
        'Signing off before the next patrol bell.',
      ],
    },
    {
      id: 'blue_stickman', title: 'Era VIII · The Blue Stickman', years: 'Present Day',
      dates: ['Run #1', 'Run #14', 'Run #37', 'Run #82', 'Run #155', 'Run #301', 'Run #612', 'Run #999', 'Run #1420', 'Run #2048'],
      moods: ['astonished', 'grinning', 'impressed', 'competitive', 'respectful', 'exhilarated', 'amused', 'fired up', 'awake', 'proud'],
      openings: [
        'A tiny blue stickman stepped onto the lava grid today armed with nothing but a pea-shooter and zero sense of self-preservation.',
        'I chased him across six shifting bridges expecting him to panic—instead he triple-jumped straight over the abyss and waved.',
        'He shot open a wooden chest mid-sprint, grabbed a relic, and suddenly his bullets started curving around corners like angry hornets.',
        'Honestly? Watching him dodge my dive-bomb at the last millisecond gave me more adrenaline than I’ve felt in fifty years.',
        'He picked up an Eye of the Wyrm orb today and stared right up my snout in first-person without blinking once.',
        'When he grabbed the Mirror relic and started dodging with reversed controls, I almost tripped over my own tail laughing.',
        'He grew ten feet tall in Titan Mode and started punching straight through a Cobalt Vault—I didn’t even know stickmen could do that.',
        'For eleven seconds today he leaped right onto my spine with a Wyrm Saddle, and for the first time in a century somebody steered me *with* the wind instead of against it.',
        'By Level 15 his aura began glowing like a miniature sun, and I realized this runner wasn’t just surviving—he was ascending.',
        'Every time he gets knocked down, he resets, learns the bridges, and sprints back onto the stone faster than before.',
      ],
      middles: [
        'I have to admit it: this little blue runner reminds me of myself back in high school—refusing to accept the walls people put around him, testing every edge, jumping gaps nobody sane is supposed to jump. Even though the curse forces me to hunt him down every level, part of me is secretly cheering every time he nails a close-call dash.',
        'During Soul-Swap today our minds brushed for eleven seconds, and he felt how cramped this grid really is. He steered me straight into a poison orb just to knock a chunk off my armor—clever little menace—and roasted all three shrines before the timer blinked out.',
        'I watched him sidestep a venom blight orb with a mid-air jump, purify it with three crisp shots, and keep his combo meter blazing at GOD rank. Whoever trained this kid didn’t teach him how to quit.',
        'When he rides my back and pulls the reins toward the northern abyss, my wings practically snap open on their own. He feels it too—the pull of that hidden island past the edge of the map.',
        'At Level 30, 45, 60, even 90, the sky fills with phantom blades, orbital beams, and golden lightning, yet he still weaves through the chaos like a spark dancing on an updraft.',
        'Sometimes, when he pauses to choose between two relics, I catch my breath and marvel at how fast a small creature can grow when nobody tells him he’s supposed to stay small.',
        'He actually survived the Magma Flood by island-hopping across junctions while my fireballs rained down. Respect where respect is due.',
        'I wonder if he knows that every time he shatters one of my cursed segments, the iron enchantment on my spine feels a little lighter.',
        'Maybe he isn’t my enemy at all—maybe he’s the key the wizards forgot to lock away.',
        'Next time he climbs into the Wyrm Saddle, I hope he flies me all the way past the northern edge to greet the old Wizard.',
      ],
      closings: [
        'Good fight, Blue. See you on the next level.',
        'Keep jumping the gaps they said couldn’t be crossed.',
        'If you ever pull this page from the Wizard’s chest—screenshot it, friend. You earned it.',
        'My wings haven’t felt this alive since I was eighteen.',
        'Steer north when you ride me. The island is waiting.',
        'Never lose that fearless stride.',
        'You make a pretty great rival—and an even better pilot.',
        'Let’s see how high you can climb.',
        'From one small-world escapee to another: keep flying.',
        'See you above the lava.',
      ],
    },
    {
      id: 'north_letters', title: 'Era IX · Letters Beyond the Horizon', years: 'Timeless',
      dates: ['North-Wind 1', 'North-Wind 7', 'Violet-Mist 3', 'Violet-Mist 12', 'Starlight 5', 'Starlight 19', 'Edge-of-Map 2', 'Edge-of-Map 9', 'Horizon 4', 'Horizon 10'],
      moods: ['serene', 'knowing', 'grateful', 'luminous', 'open-hearted', 'unafraid', 'reflective', 'free', 'warm', 'infinite'],
      openings: [
        'If you are reading this page, you flew off the edge of the known map and risked the Wizard’s gamble to find it.',
        'I left ten thousand moments of my life scattered on the northern wind—each one a one-in-ten-thousand chance to land in your hands.',
        'Looking back across every era, the hardest flight was never the highest cliff; it was the first step past the schoolyard fence.',
        'The Wizard promised he would hide these pages among traps and impossible treasures so only the truly curious would read them.',
        'Sometimes I still dream of Desk 14 at Caldera High, only now the ceiling opens straight into the Milky Way.',
        'Every big world starts as a rumor whispered inside a small one.',
        'I folded this letter around a pinch of sea salt and a spark of caldera gold.',
        'Funny how a journal begins as a place to hide your doubts and ends up as a map for someone else.',
        'Take a breath, pilot—you made it further north than ninety-nine percent of players ever dare to steer.',
        'The wind off the northern island smells exactly like the breeze that snuck through my hatchling chimney.',
      ],
      middles: [
        'People spend so much time arguing about which chest holds the biggest weapon, which rank shines the brightest, or how fast you can beat the next level. Those things are fun, sure—I love a good boss fight as much as any wyrm—but the moments that stay with you forever are the ones where you turn off the main road, fly out over the unknown, and discover something nobody put on the tutorial screen.',
        'I used to think growing up meant shrinking my dreams to fit whatever caldera I was born in. Turns out growing up is learning how to carry the warmth of home in your chest while still refusing to let any wall decide where your story stops.',
        'There are ten thousand pages floating between the lava and the stars, and nobody will ever collect all of them alone. That’s why I hope you screenshot this one, trade stories with other runners, and piece together the rest of my life the way explorers piece together a coastline.',
        'Even if the next chest sends you all the way back to Level 1, remember: starting over with everything you’ve learned isn’t losing—it’s just taking a fresh run at the sky.',
        'The Wizard asked me once why I bothered writing in first person instead of carving grand legends in stone. I told him stone sounds like a statue, and I’d rather sound like a friend talking by a campfire.',
        'Somewhere past Level 90, past the shifting bridges and the Ascension storms, there is still a blue ocean waiting for both of us.',
        'Save this scrap of parchment. One in ten thousand odds brought this exact memory to your screen today.',
        'Whatever small world you’re standing in right now—remember the rim is only the edge until you climb over it.',
        'Thank you for flying north with me. Even for a few seconds, we beat the cage together.',
        'When the Wizard shuffles the chests again, another piece of my story will find another brave rider.',
      ],
      closings: [
        'Save this page. The sky is bigger than any map.',
        '— Yours from above the clouds, The Wyrm of Caldera High.',
        'Fly past the border whenever you get the chance.',
        'May your wings never hit a ceiling.',
        'One page of ten thousand—held safely in your hands.',
        'Until our paths cross on the next bridge.',
        'Keep the embers warm and the horizon wide.',
        'Screenshot this memory before the wind takes it back.',
        'See you beyond the northern cliffs.',
        'The story is just beginning.',
      ],
    },
    {
      id: 'hidden_margins', title: 'Era X · Secret Margins & Midnight Sketches', years: 'Scattered Years',
      dates: ['Midnight Note #1', 'Midnight Note #2', 'Midnight Note #3', 'Midnight Note #4', 'Midnight Note #5', 'Midnight Note #6', 'Midnight Note #7', 'Midnight Note #8', 'Midnight Note #9', 'Midnight Note #10'],
      moods: ['secretive', 'playful', 'candid', 'philosophical', 'amused', 'honest', 'dreamy', 'sharp', 'tender', 'mysterious'],
      openings: [
        'P.S. I tore this corner out of my high school alchemy binder because I didn’t want the teacher seeing my flight plans.',
        'Midnight thought scribbled by tail-flame while the whole caldera snored below.',
        'Confession: half the time I roar during a boss fight, I’m actually sneezing from volcanic pollen.',
        'Found a dry pocket behind the North Island waterfall where the Wizard can’t peek at my rough drafts.',
        'Sketched a diagram of the stickman’s triple-jump here—still have no idea how his knees survive that.',
        'A list of things I want to see once the binding breaks: snow, a whale, a library with no ceiling, and a quiet beach.',
        'Today I caught myself humming the Caldera High fight song while soaring at twelve thousand feet.',
        'Note taped to the underside of the third Arcane Chest: if you pulled this, tell the Wizard he owes me a cup of tea.',
        'Funny how small your old worries look once you put three miles of cloud between you and them.',
        'Wrote this upside-down while gliding on my back through a meteor shower.',
      ],
      middles: [
        'I used to hide my journal under loose floorboards because I was embarrassed by how badly I wanted more out of life than the neat little loop everyone else seemed happy with. Now I realize that restlessness wasn’t a flaw—it was a compass. Every time I ignored it, I felt heavy; every time I followed it, the horizon opened up like a golden gate.',
        'Between you and me, the Wizard’s "Back to Level 1" chest isn’t pure malice—he says every hero forgets how magical the first step felt once they start dealing quintillions of damage. Still, I wouldn’t blame you for dodging that one.',
        'I still remember the exact afternoon in eleventh grade when the smoke parted for thirty seconds and showed a sliver of true blue above the crater. Nobody else looked up—they were checking their scoreboards. That thirty seconds changed my entire life.',
        'Every time someone flies me north past the rim, I slip one extra ember into the island lantern so the next rider can spot it through the haze.',
        'If there are ten thousand moments that make up a life, most of them aren’t giant battles—they’re quiet minutes by a window wondering what lies past the hill.',
        'I wonder how many players will ever discover that the monster chasing them used to be a nervous kid who couldn’t fit his wings through the cafeteria door.',
        'Some nights the lava glows soft rose instead of crimson, and the whole grid looks less like a battlefield and more like stained glass.',
        'I tried teaching a Fire Imp to read once; it got excited and ate chapter two.',
        'Hold onto the rare things you stumble across—most people rush straight past them trying to optimize the timer.',
        'The big world is messy, unpredictable, and wildly unfair at times, yet there is nothing on earth like feeling open air beneath your wings.',
      ],
      closings: [
        'Tuck this scrap somewhere safe—0.01% odds don’t knock twice.',
        '— Margin note signed with a tiny charred clawprint.',
        'Don’t tell the Wizard I wrote inside his chest.',
        'Keep looking up when everyone else stares at the floor.',
        'Somewhere out there, the ocean is still waiting.',
        'Rare page logged. Screenshot recommended!',
        'From the dragon who refused to stay small.',
        'May your next chest shine gold.',
        'Stay curious, runner.',
        'Until the next 1-in-10,000 wind blows your way.',
      ],
    },
  ];

  // Handcrafted Signature High School "Small World" Entry (Page #2417 / 10,000 — 0.01% pull)
  const HS_SIGNATURE_PAGE = {
    id: HS_SIGNATURE_ID,
    code: '#2417 / 10,000',
    eraId: 'highschool',
    eraTitle: 'Era III · Caldera High (The Small World)',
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
    postscript: 'P.S. Folded this page inside my locker vent before the final bell. If you ever find it—screenshot it, keep it safe, and never let a small map convince you the world is small. — Me, Age 16',
  };

  function getPage(pageId) {
    const id = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(Number(pageId) || 1)));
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
    const code = `#${String(id).padStart(4, '0')} / ${TOTAL_PAGES.toLocaleString()}`;
    return {
      id,
      code,
      eraId: era.id,
      eraTitle: era.title,
      years: era.years,
      date: era.dates[dateIdx],
      mood: era.moods[moodIdx],
      title: `${era.title.split('·')[1].trim()} — Entry ${code}`,
      isSignatureHS: false,
      rarity: '0.01% (1 in 10,000)',
      body: [era.openings[oIdx], era.middles[mIdx], era.closings[cIdx]],
      postscript: `Archived fragment ${code} · Exact pull chance: 0.01% (1 in 10,000). Screenshot & save your piece of the Dragon's life!`,
    };
  }

  function rollRandomPage(rng) {
    const r = typeof rng === 'function' ? rng() : Math.random();
    const id = 1 + Math.floor(Math.min(0.9999999, Math.max(0, r)) * TOTAL_PAGES);
    return getPage(id);
  }

  function loadCollection() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((n) => Number.isInteger(n) && n >= 1 && n <= TOTAL_PAGES) : [];
    } catch (e) { return []; }
  }

  function savePageId(id) {
    const col = loadCollection();
    if (!col.includes(id)) {
      col.push(id);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(col)); } catch (e) { /* ignore */ }
    }
    return col;
  }

  // Render a crisp vintage-parchment PNG card so players can save/share their 0.01% page with one click!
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
    g.fillText(`📖 DRAGON'S JOURNAL · ${p.code} · 0.01% ULTRA-RARE DROP`, 42, 54);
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
    g.fillText('DRAGON RUN · SECRET NORTHERN ISLAND ARCHIVE · SCREENSHOT & COLLECT ALL 10,000 PAGES', 42, H - 36);
    try {
      const a = document.createElement('a');
      a.download = `dragon-journal-page-${String(p.id).padStart(4, '0')}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
      return true;
    } catch (e) { return false; }
  }

  window.DRAGON_JOURNAL = {
    TOTAL_PAGES,
    HS_SIGNATURE_ID,
    ERAS,
    getPage,
    getHighSchoolSignaturePage: () => getPage(HS_SIGNATURE_ID),
    rollRandomPage,
    loadCollection,
    savePageId,
    exportPagePng,
  };
})();
