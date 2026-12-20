// Prototype word lists: WORD|clue. Clues are kept short so they fit inside a square.
// The real app would ship a much larger, edited list per language.
window.WORDS = {
en: `
CAT|Purring pet
DOG|Barking pet
SUN|Daytime star
MOON|Night light
STAR|Twinkler
TREE|Oak or pine
RIVER|Flowing water
OCEAN|Vast sea
ISLAND|Land in water
APPLE|Red fruit
BANANA|Yellow fruit
LEMON|Sour fruit
ORANGE|Citrus fruit
GRAPE|Vine fruit
BREAD|Baked loaf
CHEESE|Mouse's treat
BUTTER|Toast spread
HONEY|Bee product
SUGAR|Sweetener
SALT|Pepper's partner
PEPPER|Salt's partner
TEA|Rooibos, e.g.
COFFEE|Morning brew
MILK|Cow's gift
WATER|H2O
RAIN|Falling drops
SNOW|Winter flakes
WIND|Moving air
CLOUD|Sky puff
STORM|Wild weather
THUNDER|Storm rumble
FROST|Icy coating
SUMMER|Hot season
WINTER|Cold season
AUTUMN|Fall season
SPRING|Blossom season
HOUSE|Home
DOOR|Entrance
WINDOW|Glass pane
ROOF|House top
WALL|Room divider
FLOOR|Walk on it
TABLE|Dining surface
CHAIR|Seat
BED|Sleep here
LAMP|Light source
CLOCK|Timekeeper
BOOK|Novel
PEN|Ink writer
PAPER|Writing sheet
LETTER|Mail item
STAMP|Postage
TRAIN|Rail vehicle
PLANE|Aircraft
SHIP|Ocean vessel
BOAT|Small vessel
CAR|Motor vehicle
BUS|Public transport
BICYCLE|Two-wheeler
ROAD|Street
BRIDGE|River crossing
CITY|Big town
VILLAGE|Small town
FARM|Rural holding
GARDEN|Flower plot
FLOWER|Bloom
ROSE|Thorny flower
DAISY|White flower
GRASS|Lawn plant
LEAF|Tree part
ROOT|Underground part
SEED|Plant starter
HORSE|Stable animal
COW|Milk animal
SHEEP|Wool animal
GOAT|Bearded animal
PIG|Oinker
LION|King of beasts
TIGER|Striped cat
ZEBRA|Striped horse
GIRAFFE|Tall animal
ELEPHANT|Big tusker
MONKEY|Tree climber
RABBIT|Hopper
MOUSE|Small rodent
SNAKE|Slitherer
EAGLE|Bird of prey
OWL|Night bird
DUCK|Quacker
SWAN|Graceful bird
FISH|Swimmer
SHARK|Sea predator
WHALE|Huge mammal
CRAB|Sideways walker
BEE|Honey maker
ANT|Tiny worker
SPIDER|Web spinner
HEART|Love organ
HAND|Five fingers
FOOT|Shoe filler
HEAD|Top of body
EYE|Seeing organ
EAR|Hearing organ
NOSE|Smeller
MOUTH|Lips' home
TOOTH|Biter
HAIR|Grows on head
ARM|Upper limb
LEG|Lower limb
KNEE|Leg joint
SMILE|Happy face
LAUGH|Chuckle
DREAM|Night vision
SLEEP|Rest
MUSIC|Melodies
SONG|Tune
PIANO|Keyboard instrument
GUITAR|Six strings
DRUM|Beat maker
DANCE|Move to music
PAINT|Wall colour
COLOUR|Hue
RED|Colour of blood
BLUE|Sky colour
GREEN|Grass colour
YELLOW|Lemon colour
BLACK|Darkest colour
WHITE|Snow colour
BROWN|Chocolate colour
PURPLE|Violet hue
GOLD|Precious metal
SILVER|Second place
IRON|Metal; press
STONE|Rock
SAND|Beach grains
BEACH|Seaside
MOUNTAIN|High peak
HILL|Small rise
VALLEY|Low land
DESERT|Dry land
FOREST|Woodland
JUNGLE|Rainforest
LAKE|Inland water
POND|Small lake
WAVE|Sea swell
SHELL|Beach find
FIRE|Flames
SMOKE|Fire's sign
ASH|Burnt remains
CANDLE|Wax light
KING|Monarch
QUEEN|Royal lady
PRINCE|Royal son
CASTLE|Fortress
KNIGHT|Armoured man
SWORD|Blade
SHIELD|Armour piece
CROWN|Royal hat
TOWER|Tall building
SCHOOL|Learning place
TEACHER|Educator
STUDENT|Learner
LESSON|Class
EXAM|Test
FRIEND|Pal
FAMILY|Relatives
MOTHER|Mom
FATHER|Dad
SISTER|Female sibling
BROTHER|Male sibling
BABY|Infant
CHILD|Kid
UNCLE|Parent's brother
AUNT|Parent's sister
COUSIN|Uncle's child
NIECE|Sibling's daughter
NEPHEW|Sibling's son
DOCTOR|Physician
NURSE|Hospital carer
FARMER|Grows crops
BAKER|Bread maker
CHEF|Cook
PILOT|Flies planes
SAILOR|Seaman
ARTIST|Painter
WRITER|Author
SINGER|Vocalist
ACTOR|Performer
MONEY|Cash
BANK|Money place
SHOP|Store
MARKET|Bazaar
PRICE|Cost
GIFT|Present
PARTY|Celebration
CAKE|Birthday treat
CANDY|Sweets
JUICE|Fruit drink
SOUP|Hot starter
SALAD|Leafy dish
PIZZA|Italian pie
PASTA|Spaghetti
RICE|Grain staple
EGG|Hen's product
MEAT|Butcher's ware
CHICKEN|Hen
TOMATO|Red veg
POTATO|Spud
ONION|Tearful veg
CARROT|Orange veg
CORN|Maize
BEAN|Legume
PEACH|Fuzzy fruit
PEAR|Bell-shaped fruit
PLUM|Purple fruit
CHERRY|Small red fruit
MELON|Big fruit
GAME|Play
BALL|Round toy
GOAL|Score
TEAM|Squad
RUGBY|Springbok sport
CRICKET|Bat sport
TENNIS|Racket sport
GOLF|Club sport
SWIM|Do laps
RUN|Sprint
JUMP|Leap
WALK|Stroll
SIT|Take a seat
STAND|Rise up
READ|Peruse
WRITE|Pen words
SING|Croon
OPEN|Unlock
CLOSE|Shut
START|Begin
END|Finish
FAST|Quick
SLOW|Sluggish
HOT|Warm
COLD|Chilly
BIG|Large
SMALL|Tiny
TALL|High
SHORT|Not tall
HAPPY|Glad
SAD|Unhappy
ANGRY|Mad
BRAVE|Fearless
CALM|Peaceful
QUIET|Silent
LOUD|Noisy
EARLY|Before time
LATE|Tardy
NIGHT|Dark hours
MORNING|Dawn time
EVENING|Dusk time
WEEK|Seven days
MONTH|About 30 days
YEAR|365 days
HOUR|60 minutes
MINUTE|60 seconds
TODAY|This day
WORLD|Earth
EARTH|Our planet
PLANET|Mars or Venus
SPACE|Cosmos
ROCKET|Space launcher
MAP|Atlas page
COMPASS|Points north
JOURNEY|Trip
TRAVEL|Go abroad
TICKET|Entry pass
HOTEL|Lodging
KEY|Lock opener
LOCK|Door secure
BOX|Container
BAG|Carrier
HAT|Head cover
COAT|Overgarment
SHOE|Footwear
SOCK|Foot cover
SHIRT|Top
DRESS|Frock
SCARF|Neck wrap
GLOVE|Hand cover
RING|Finger band
WATCH|Wrist clock
PHONE|Caller
RADIO|Wireless
CAMERA|Photo taker
PHOTO|Snapshot
PICTURE|Image
MIRROR|Reflector
SOAP|Washing bar
TOWEL|Drying cloth
BRUSH|Bristled tool
COMB|Hair tool
CUP|Mug
PLATE|Dish
SPOON|Soup utensil
FORK|Pronged utensil
KNIFE|Cutter
POT|Cooking vessel
OVEN|Baking box
STOVE|Cooker
FRIDGE|Cold box
CHURCH|Place of worship
PRAYER|Plea to God
ANGEL|Heavenly being
PEACE|No war
HOPE|Wish
TRUTH|Fact
LOVE|Affection
JOY|Delight
LIGHT|Not dark
SHADOW|Shade
NUMBER|Digit
ZERO|Nothing
ONE|Single
TWO|Pair
THREE|Trio
FOUR|Quartet
FIVE|Fingers on a hand
SIX|Half dozen
SEVEN|Days a week
EIGHT|Octet
NINE|After eight
TEN|Decade number
HUNDRED|Century number
NORTH|Up on a map
SOUTH|Down on a map
EAST|Sunrise side
WEST|Sunset side
LEFT|Not right
RIGHT|Correct
CIRCLE|Round shape
SQUARE|Four equal sides
TRIANGLE|Three sides
LINE|Straight mark
POINT|Dot
EDGE|Border
CORNER|Angle
MIDDLE|Centre
TOP|Peak
BOTTOM|Base
INSIDE|Within
OUTSIDE|Out of doors
ART|Gallery stuff
AGE|Years lived
AIR|We breathe it
ICE|Frozen water
INK|Pen fluid
JAM|Fruit preserve
OIL|Engine fluid
OAK|Acorn tree
ELM|Shade tree
ARK|Noah's boat
EMU|Big flightless bird
GNU|Wildebeest
BAT|Night flyer
HEN|Egg layer
FOX|Sly animal
APE|Big primate
ERA|Long period
EVE|Night before
IVY|Climbing plant
ORE|Mined rock
TIN|Metal can
NUT|Hard-shelled seed
PEA|Green pod veg
FIG|Sweet fruit
TOE|Foot digit
LIP|Mouth edge
RIB|Chest bone
HIP|Leg joint
JAW|Chin bone
SKY|Blue above
SEA|Salt water
MUD|Wet earth
LOG|Cut timber
NET|Fishing mesh
MAT|Floor rug
FAN|Cooler; supporter
VAN|Delivery vehicle
CAP|Peaked hat
TAP|Water outlet
AREA|Region
IDEA|Thought
ECHO|Repeated sound
ITEM|Thing
OPERA|Sung drama
OASIS|Desert spring
ALOE|Healing plant
OLIVE|Oil fruit
ACORN|Oak seed
ATLAS|Book of maps
EMBER|Glowing coal
ARROW|Bow's partner
ORBIT|Path round sun
OTTER|River swimmer
RAVEN|Black bird
ROBIN|Red-breasted bird
TULIP|Spring bulb
LILY|Pond flower
ELBOW|Arm joint
ANKLE|Foot joint
NAIL|Hammer target
METAL|Iron or tin
RICH|Wealthy
THIN|Slim
THICK|Dense
WET|Damp
DRY|Not wet
SWEET|Sugary
SOUR|Lemony
BITTER|Not sweet
NEW|Brand-new
OLD|Aged
YOUNG|Youthful
PRETTY|Lovely
SORE|Aching
STIR|Mix with spoon
BAOBAB|Upside-down tree
PROTEA|SA national flower
SPRINGBOK|SA antelope
BRAAI|SA barbecue
BILTONG|Dried meat
RUSK|Dunked biscuit
KAROO|SA semi-desert
BAKKIE|SA pickup truck
STOEP|SA veranda
`,
af: `
KAT|Miaau-dier
HOND|Blaffer
SON|Skyn bedags
MAAN|Skyn snags
STER|Vonkel in die lug
BOOM|Eik of den
RIVIER|Vloeiende water
SEE|Soutwater
OSEAAN|Wêreldsee
EILAND|Land in die see
APPEL|Rooi vrug
PIESANG|Geel vrug
LEMOEN|Sitrusvrug
DRUIF|Wingerdvrug
BROOD|Bakker se ware
KAAS|Muis se gunsteling
BOTTER|Smeer op brood
HEUNING|Bye maak dit
SUIKER|Soetstof
SOUT|Peper se maat
PEPER|Sout se maat
TEE|Rooibos, bv.
KOFFIE|Oggenddrankie
MELK|Koei se gawe
WATER|H2O
REËN|Druppels uit die lug
SNEEU|Wit vlokkies
WIND|Bewegende lug
WOLK|Wit in die lug
STORM|Wilde weer
DONDER|Weerlig se geluid
SOMER|Warm seisoen
WINTER|Koue seisoen
HERFS|Blaarval-seisoen
LENTE|Blomseisoen
HUIS|Woning
DEUR|Ingang
VENSTER|Glasruit
DAK|Bo-op die huis
MUUR|Kamerwand
VLOER|Loop daarop
TAFEL|Eet daaraan
STOEL|Sitplek
BED|Slaap daarin
LAMP|Ligbron
HORLOSIE|Wys die tyd
BOEK|Lees dit
PEN|Skryf met ink
PAPIER|Skryfvel
BRIEF|Pos-item
TREIN|Spoorvoertuig
VLIEGTUIG|Vlieg in die lug
SKIP|Seevaartuig
BOOT|Klein vaartuig
MOTOR|Kar
BUS|Openbare vervoer
FIETS|Tweewieler
PAD|Straat
BRUG|Oor die rivier
STAD|Groot dorp
DORP|Klein stad
PLAAS|Boer se grond
TUIN|Blomperk
BLOM|Bloeisel
ROOS|Doringblom
GRAS|Grasperk-plant
BLAAR|Boomdeel
WORTEL|Oranje groente
SAAD|Plant se begin
PERD|Ry daarop
KOEI|Melkdier
SKAAP|Woldier
BOK|Dier met horings
VARK|Knorder
LEEU|Koning van die diere
TIER|Gestreepte kat
SEBRA|Gestreepte perd
KAMEELPERD|Langnek
OLIFANT|Slurpdier
AAP|Klim in bome
HAAS|Langoor
MUIS|Klein knaagdier
SLANG|Kruipdier
AREND|Roofvoël
UIL|Nagvoël
EEND|Kwaak-voël
SWAAN|Sierlike voël
VIS|Swem in water
HAAI|Seeroofdier
WALVIS|Reuse-seedier
KRAP|Loop sywaarts
MIER|Klein werker
SPINNEKOP|Spin 'n web
HART|Liefdesorgaan
HAND|Vyf vingers
VOET|In 'n skoen
KOP|Bo-op die lyf
OOG|Sien daarmee
OOR|Hoor daarmee
NEUS|Ruik daarmee
MOND|Praat daarmee
TAND|Byt daarmee
HARE|Groei op jou kop
ARM|Bo-ledemaat
BEEN|Onderste ledemaat
KNIE|Beengewrig
GLIMLAG|Vrolike gesig
LAG|Ha-ha
DROOM|Nagvisioen
SLAAP|Rus in die bed
MUSIEK|Klankkuns
LIED|Sangstuk
KLAVIER|Swart en wit klawers
KITAAR|Ses snare
TROM|Slaginstrument
DANS|Beweeg op musiek
VERF|Kleur aan die muur
KLEUR|Rooi of blou
ROOI|Kleur van bloed
BLOU|Kleur van die lug
GROEN|Kleur van gras
GEEL|Piesangkleur
SWART|Donkerste kleur
WIT|Kleur van sneeu
BRUIN|Sjokoladekleur
PERS|Violet kleur
GOUD|Edelmetaal
SILWER|Tweede plek
YSTER|Harde metaal
KLIP|Rots
SAND|Strandkorrels
STRAND|Langs die see
BERG|Hoë piek
HEUWEL|Klein berg
VALLEI|Laagte tussen berge
WOESTYN|Droë land
BOS|Woud
MEER|Binnelandse water
DAM|Opgaarwater
GOLF|Brander; ook sport
SKULP|Strandvonds
VUUR|Vlamme
ROOK|Vuur se teken
KERS|Waslig
KONING|Vors
KONINGIN|Koning se vrou
PRINS|Koningseun
KASTEEL|Vesting
RIDDER|Gepantserde man
SWAARD|Lemwapen
SKILD|Beskerming
KROON|Koninklike hoed
TORING|Hoë gebou
SKOOL|Leerplek
ONDERWYSER|Juffrou of meneer
LEERDER|Skoolkind
LES|Klas
EKSAMEN|Toets
VRIEND|Maat
FAMILIE|Bloedverwante
MOEDER|Ma
VADER|Pa
SUSTER|Vroulike sibbe
BROER|Manlike sibbe
BABA|Suigeling
KIND|Kleintjie
OOM|Ma se broer
TANNIE|Pa se suster
OUMA|Grootmoeder
OUPA|Grootvader
NEEF|Oom se seun
NIGGIE|Oom se dogter
DOKTER|Geneesheer
VERPLEEGSTER|Hospitaalhelper
BOER|Plaaseienaar
BAKKER|Bak brood
KOK|Maak kos
VLIEËNIER|Vlieg vliegtuie
MATROOS|Seeman
KUNSTENAAR|Skilder
SKRYWER|Outeur
SANGER|Vokalis
AKTEUR|Toneelspeler
GELD|Kontant
BANK|Geldplek; sitplek
WINKEL|Koop hier
MARK|Basaar
PRYS|Koste
GESKENK|Present
PARTYTJIE|Viering
KOEK|Verjaarsdag-lekkerny
LEKKERS|Soetgoed
SAP|Vrugtedrank
SOP|Warm voorgereg
SLAAI|Blaargereg
PIZZA|Italiaanse gereg
RYS|Graankos
EIER|Hoender lê dit
VLEIS|Slagter se ware
HOENDER|Hen
TAMATIE|Rooi groente
AARTAPPEL|Knolgroente
MIELIE|Graan vir pap
BOONTJIE|Peulgroente
PERSKE|Donsige vrug
PEER|Vrug; gloeilamp
PRUIM|Pers vrug
KERSIE|Klein rooi vrug
SPANSPEK|Oranje melon
SPEL|Speletjie
BAL|Rond speelding
DOEL|Teiken
SPAN|Groep spelers
RUGBY|Springbok-sport
KRIEKET|Kolfsport
TENNIS|Rakketsport
SWEM|Doen baantjies
HARDLOOP|Draf vinnig
SPRING|Wip
LOOP|Stap
SIT|Neem 'n sitplek
STAAN|Op jou voete
LEES|Doen met 'n boek
SKRYF|Pen op papier
SING|Voer 'n lied uit
OOP|Nie toe nie
TOE|Gesluit
BEGIN|Aanvang
EINDE|Slot
VINNIG|Gou
STADIG|Nie vinnig nie
WARM|Heet
KOUD|Yskoud
GROOT|Reusagtig
KLEIN|Piepklein
LANK|Nie kort nie
KORT|Nie lank nie
GELUKKIG|Bly
HARTSEER|Treurig
KWAAD|Boos
DAPPER|Moedig
RUSTIG|Kalm
STIL|Geen geluid
HARD|Luid
VROEG|Betyds
LAAT|Nie vroeg nie
NAG|Donker ure
OGGEND|Vroeg in die dag
AAND|Skemertyd
WEEK|Sewe dae
MAAND|Dertig dae
JAAR|365 dae
UUR|60 minute
MINUUT|60 sekondes
VANDAG|Hierdie dag
WÊRELD|Die aarde
AARDE|Ons planeet
PLANEET|Mars of Venus
RUIMTE|Kosmos
VUURPYL|Ruimtetuig
KAART|Atlasblad
KOMPAS|Wys noord
REIS|Toer
KAARTJIE|Toegangsbewys
HOTEL|Oornagplek
SLEUTEL|Sluit oop
SLOT|Deurbeveiliging
DOOS|Houer
SAK|Draer
HOED|Kopbedekking
JAS|Oorkleed
SKOEN|Voetbedekking
SOKKIE|In die skoen
HEMP|Bo-kledingstuk
ROK|Meisie se kleed
SERP|Nekdoek
HANDSKOEN|Handbedekking
RING|Vingerband
FOON|Bel daarmee
RADIO|Draadloos
KAMERA|Neem foto's
FOTO|Kiekie
PRENT|Beeld
SPIEËL|Weerkaatser
SEEP|Wasstafie
HANDDOEK|Droogdoek
BORSEL|Skrop daarmee
KAM|Haargereedskap
KOPPIE|Beker
BORD|Sit kos daarop
LEPEL|Eet sop daarmee
VURK|Eetgerei met tande
MES|Sny daarmee
POT|Kookskottel
OOND|Bak daarin
STOOF|Kook daarop
YSKAS|Koue kas
KERK|Plek van aanbidding
GEBED|Smeking tot God
ENGEL|Hemelwese
VREDE|Geen oorlog
HOOP|Verwagting
WAARHEID|Feit
LIEFDE|Toegeneentheid
VREUGDE|Blydskap
LIG|Nie donker nie
SKADU|Koelte
GETAL|Syfer
NUL|Niks
EEN|Enkel
TWEE|Paar
DRIE|Trio
VIER|Kwartet
VYF|Vingers aan 'n hand
SES|Halfdosyn
SEWE|Dae in 'n week
AGT|Oktet
NEGE|Na agt
TIEN|Dekade
HONDERD|Eeu-getal
NOORD|Bo op die kaart
SUID|Onder op die kaart
OOS|Sonopkoms-kant
WES|Sononder-kant
LINKS|Nie regs nie
REGS|Nie links nie
SIRKEL|Ronde vorm
VIERKANT|Vier gelyke sye
DRIEHOEK|Drie sye
LYN|Reguit streep
PUNT|Kolletjie
RAND|Geldeenheid
HOEK|Waar mure ontmoet
MIDDEL|Sentrum
BINNE|Nie buite nie
BUITE|Nie binne nie
EET|Neem kos
EIK|Akkerboom
DEN|Naaldboom
NET|Slegs; vangnet
TAS|Koffer
ARK|Noag se boot
EMOE|Groot loopvoël
GNOE|Wildebees
VOS|Slim dier
BEER|Groot pelsdier
ROT|Groot muis
ERA|Tydperk
ERTS|Delfstof
TIN|Blikmetaal
NEUT|Harde saad
ERTJIE|Groen peul
TOON|Voetvinger
LIP|Mondrand
RIB|Borsbeen
HEUP|Gewrig by die bobeen
KAAK|Kenbeen
LUG|Bo ons
MODDER|Nat grond
STOMP|Afgekapte boom
MAT|Vloerkleedjie
WAAIER|Koel jou af
KEP|Pethoed
KRAAN|Wateruitlaat
ATLAS|Kaartboek
AREA|Gebied
IDEE|Gedagte
OASE|Bron in die woestyn
ALOE|Geneeskragtige plant
OLYF|Olievrug
EIKEL|Eikboom se vrug
PYL|Boog se maat
ORAL|Op elke plek
OTTER|Rivierdier
RAAF|Swart voël
TULP|Lenteblom
LELIE|Waterblom
ENKEL|Voetgewrig
SPYKER|Hamer se teiken
METAAL|Yster of koper
EMMER|Houer met 'n hingsel
ROER|Meng met 'n lepel
SEER|Pynlik
MOOI|Pragtig
NUUT|Splinternuut
OUD|Nie jonk nie
JONK|Nie oud nie
RYK|Baie geld
DUN|Nie dik nie
DIK|Nie dun nie
NAT|Nie droog nie
DROOG|Nie nat nie
SOET|Suikerig
SUUR|Soos 'n suurlemoen
BITTER|Nie soet nie
KREMETART|Onderstebo-boom
PROTEA|Nasionale blom
SPRINGBOK|Nasionale wildsbok
BRAAI|Vleis oor die kole
BILTONG|Gedroogde vleis
BESKUIT|Doop in koffie
POTJIEKOS|Kos in 'n driepoot
BOEREWORS|Braaiwors
KOEKSISTER|Stroperige lekkerny
MELKTERT|Melknagereg
STOEP|Veranda
BAKKIE|Ligte vragmotor
LEKKER|Smaaklik
VELD|Oop grasland
KAROO|Droë binneland
`
};
