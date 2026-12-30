// What goes into Leonida Link: cars (vans and pickups too) and motorcycles, as the game's own folders sort its vehicles. No bicycles,
// quads, boats, planes, trailers or trucks. The game has the same list (src/src/kinds.txt of Leonida Link VI).
const words = s => new Set(s.split(/\s+/))
export const MOTORCYCLES = words(`alvinov1 avarus carbonrs cliffhanger double enduro esskey fcr lectro manchez nightblade2 pulsebike ragno sanchez sfb1000 sovereign107 zombieb`)
export const ONLY_CARS = words(`akane aleutian allander animus arcturus asterope2 astron baller2 baller8 bandito banshee bfinjection4 bison bison1800 bison3800 bison4 bison900
  blista2 bobcatxl bogan boxville buccaneer buffalo buffalo6 burrito caracara4x4 carbonizzare cavalcade3 chavosxs cheetah2 chino comet7 cometretro
  contender coquette coquette2 coquette4 crawler cypher declasse500 devanity deviant dominator dominator7 dominator9 dominatorbuggy dominatorclassic
  dorado drafter dubsta elegy emerus emperor feroci fr36 furia futo ganado gauntlet4 gauntlet5 granger granger3600lx gresleyxt greta grouse growler
  guardiantx2 hellion hermes hustler impaler5 impaler6 infernus2 intruder italirsx journey jubilee jugular kamacho landstalker2 lasso lowline mambagt
  manana marshall meritlx mesa minivan montagne montagnepu montagnexl moocher neon outlaw paragon parkland patriot3 penumbra penumbraff phoenix picador
  pmp700 primo raiden rancher rebel reblagts reclaimer reclaimerclassic riata riataclassic ruiner rumpo sandkingxt schafter3 schafters schutzen
  sentinelclassic2 shifter slamvan speedo spritz stallion stanier stanier55 stanierg2 sugoi sultan sungrazer swamp taco tailgater2 tempesta thrax toros
  transgressor trotter tulip tulip2 vamos vectre vigero3 vitello vivanite voyager vstr walton wastelander willard windsor2 woodland wymankitcar xls
  yosemite yosemite1500 youga2 yougaxl zion2 zorrusso`)
export const goesIn = model => ONLY_CARS.has(model) || MOTORCYCLES.has(model)
