import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "./sdk-client";
import { FIELDS } from "./fields";
import { api, type ApiResponse } from "./api";
import { askMirror, wornList, wornPieces, type MirrorVerdict } from "./mirror";
import { PhoneSystem, phoneDeviceSecret } from "./phone";
import { DeliveryApp, JobsApp, LibraryLearn, KitchenHome, LinenCloset, GaragePanel, RotatingNote } from "./evening";
import { KidsPanel, KidAskPopup, FindMyChild, TalkToKids, MyChildrenTab, useChildPresence } from "./kids";
import { KitchenInteractive, HospitalInteractive, BakeryCards, RestaurantWork, TruckInteractive, SideQuests, JobDepth } from "./interactive";
import { ApartmentsPanel as SocialApartmentsPanel, MailboxPanel, NotificationsPanel, SocialAnnouncer, StoreBasketPanel, homeLabelFor } from "./social";
import {
ANNOUNCE_GAP_MS,
getAudioStatus,
playActivitySound,
playBeep,
playCartRoll,
playChime,
playMirrorChime,
  playMirrorVoice,
  playEat,
speakMirrorVerdict,
primeMirrorVoice,
playDoorbell,
playKeyDoor,
playClick,
setWavesEnabled,
setWavesVolume,
setMirrorVolume,
duckWaves,
duckFireplace,
setFireplaceLit,
playDoor,
startCuddlyMusic,
stopCuddlyMusic,
startCafeMusic,
stopCafeMusic,
setBackgroundMusicEnabled,
setMusicVolume,
playBookOpen,
playPageTurns,
playKitchenSound,
playBoing,
playFanfare,
playPhoneRing,
playShopBell,
playBagging,
playRegisterBeeps,
type KitchenSound,
playShortStep,
playSlideDoor,
playWalk,
duckWalkLoop,
startWalkLoop,
stopWalkLoop,
setSoundEnabled,
setSoundVolume,
unlockAudio,
playPicked,
playFoodBite,
} from "./sounds";


type State = ApiResponse<typeof api, "getState">;
type Player = NonNullable<State["player"]>;
type CartItem = State["cart"][number];

type View = "home" | "outside" | "balcony" | "store" | "music" | "wardrobe" | "place";
type Section = "women" | "men" | "kids";
/** Selena's planned city places beyond the original two shops. */
type NewPlaceKey =
  | "mall" | "cafe" | "restaurant" | "bakery" | "grocery" | "furniture"
  | "bookstore" | "library" | "carshop" | "bank" | "dmv" | "antique"
  | "thrift" | "phone" | "daycare" | "hospital" | "park" | "cityhall" | "leasing"
  | "cuddly" | "bulk" | "seashop" | "oddsends" | "beach" | "pier"
  | "castingdock" | "houses" | "atm" | "adoption" | "bath" | "pharmacy" | "shoestore" | "babystore" | "fancystore" | "foodcourt" | "selfcare" | "toystore" | "tank";
type PlaceKey = "store" | "music" | NewPlaceKey;
/** Everywhere the map can take you, including back home. */
type DestKey = PlaceKey | "home";
type Dir = "north" | "south" | "east" | "west";

interface StreetPos {
  x: number;
  y: number;
}

interface PlaceInfo {
  /** Friendly name used in sentences: "the clothing store". */
  label: string;
  /** Where its entrance is on the street grid. East is +x, north is +y.
   *  Your apartment building entrance is at (0, 0). */
  pos: StreetPos;
  /** Button text for walking through its door. */
  enterLabel: string;
}

const PLACES: Record<DestKey, PlaceInfo> = {
  home: { label: "your apartment building at Harbor Complex — apartment complex", pos: { x: 0, y: 0 }, enterLabel: "Go inside your apartment" },
  leasing: { label: "Harbor Leasing — leasing office", pos: { x: -1, y: -1 }, enterLabel: "Enter Harbor Leasing — leasing office" },
  cityhall: { label: "Job Center — job center", pos: { x: 2, y: -2 }, enterLabel: "Enter Job Center — job center" },
  cafe: { label: "Snowflake Café — café", pos: { x: 1, y: 0 }, enterLabel: "Enter Snowflake Café — café" },
  bakery: { label: "the bakery — Mexican-style bakery", pos: { x: -1, y: 0 }, enterLabel: "Enter the bakery — Mexican-style bakery" },
  park: { label: "the park — park", pos: { x: 0, y: 1 }, enterLabel: "Enter the park" },
  grocery: { label: "Fresh and Go — grocery store", pos: { x: 1, y: -1 }, enterLabel: "Enter Fresh and Go — grocery store" },
  store: { label: "the clothing store — clothing store", pos: { x: 1, y: 2 }, enterLabel: "Enter the clothing store" },
  music: { label: "the music shop — music shop", pos: { x: 2, y: 1 }, enterLabel: "Enter the music shop" },
  restaurant: { label: "the Pinewood Restaurant — restaurant", pos: { x: 2, y: 2 }, enterLabel: "Enter the Pinewood Restaurant — restaurant" },
  bookstore: { label: "Supreme Reads — bookstore", pos: { x: 2, y: 0 }, enterLabel: "Enter Supreme Reads — bookstore" },
  library: { label: "the library — library", pos: { x: 2, y: -1 }, enterLabel: "Enter the library" },
  mall: { label: "the shops", pos: { x: 3, y: 2 }, enterLabel: "Enter the shops" },
  bath: { label: "All Things Bath — bath shop", pos: { x: 3, y: 2 }, enterLabel: "Enter All Things Bath — bath shop" },
  pharmacy: { label: "the pharmacy — pharmacy", pos: { x: 4, y: 3 }, enterLabel: "Enter the pharmacy — pharmacy" },
  shoestore: { label: "the shoe store — shoe store", pos: { x: 3, y: 2 }, enterLabel: "Enter the shoe store" },
  babystore: { label: "the baby store — baby store, babies, toddlers, and kids", pos: { x: 3, y: 3 }, enterLabel: "Enter the baby store — baby store" },
  fancystore: { label: "the fancy clothing store — fancy clothing store, expensive clothing", pos: { x: 2, y: 2 }, enterLabel: "Enter the fancy clothing store" },
  foodcourt: { label: "the food court — food court, pretzels, pizza, and hot chocolate", pos: { x: 3, y: 1 }, enterLabel: "Enter the food court" },
  furniture: { label: "Comfort Overall — furniture shop", pos: { x: 3, y: 1 }, enterLabel: "Enter Comfort Overall — furniture shop" },
  bank: { label: "Harbor Bank — bank", pos: { x: 3, y: 0 }, enterLabel: "Enter Harbor Bank — bank" },
  atm: { label: "ATM — cash machine next to Harbor Bank", pos: { x: 3, y: 0 }, enterLabel: "Use the ATM — cash machine next to Harbor Bank" },
  dmv: { label: "the DMV — driver license office", pos: { x: 3, y: -1 }, enterLabel: "Enter the DMV — driver license office" },
  daycare: { label: "Little Snowflakes Daycare — daycare", pos: { x: 1, y: 3 }, enterLabel: "Enter Little Snowflakes Daycare — daycare" },
  phone: { label: "the phone shop — phone shop", pos: { x: 3, y: 3 }, enterLabel: "Enter the phone shop" },
  carshop: { label: "the car shop — car shop", pos: { x: 4, y: 1 }, enterLabel: "Enter the car shop" },
  antique: { label: "the Dusty Attic Antique Shop — antique shop", pos: { x: 4, y: 2 }, enterLabel: "Enter the Dusty Attic Antique Shop — antique shop" },
  thrift: { label: "Second Chance Thrift Shop — thrift shop", pos: { x: 4, y: 0 }, enterLabel: "Enter Second Chance Thrift Shop — thrift shop" },
  hospital: { label: "Marina Coast Hospital — hospital", pos: { x: 4, y: 3 }, enterLabel: "Enter Marina Coast Hospital — hospital" },
  // the pet shop: Selena's name for it, exactly "the pet shop", always
  // with the plain "pet shop" label underneath, like Supreme Reads —
  // bookstore. It sits just west of the park, handy for dog walks.
  cuddly: { label: "the pet shop — pet shop", pos: { x: -1, y: 1 }, enterLabel: "Enter the pet shop — pet shop" },
  bulk: { label: "Bulk Supplies — bulk supplies store", pos: { x: -2, y: 0 }, enterLabel: "Enter Bulk Supplies — bulk supplies store" },
  // Harbor Bay area (Selena, Dec 2026): the beach, the pier, the
  // Casting Dock, the numbered Marina Bay houses, the Sea Shop, and
  // the odds-and-ends shop, west toward the ocean.
  beach: { label: "the beach at Harbor Bay — beach", pos: { x: -3, y: 2 }, enterLabel: "Walk onto the beach at Harbor Bay" },
  pier: { label: "the pier at Harbor Bay — pier", pos: { x: -4, y: 2 }, enterLabel: "Walk out on the pier at Harbor Bay" },
  castingdock: { label: "Casting Dock — dock for leaving nets", pos: { x: -4, y: 1 }, enterLabel: "Enter Casting Dock — dock for leaving nets" },
  houses: { label: "Marina Bay houses — numbered beach houses", pos: { x: -3, y: 3 }, enterLabel: "Enter Marina Bay houses — numbered beach houses" },
  seashop: { label: "Sea Shop — sea creature shop", pos: { x: -3, y: 0 }, enterLabel: "Enter Sea Shop — sea creature shop" },
  oddsends: { label: "Cozy Linens — linen shop", pos: { x: -2, y: -1 }, enterLabel: "Enter Cozy Linens — linen shop" },
  adoption: { label: "Marina Family Center — adoption center", pos: { x: 2, y: 3 }, enterLabel: "Enter Marina Family Center — adoption center" },
  selfcare: { label: "self care — self-care store", pos: { x: 3, y: 3 }, enterLabel: "Enter self care — self-care store" },
  toystore: { label: "Wonder Toys — toy store", pos: { x: 1, y: 3 }, enterLabel: "Enter Wonder Toys — toy store" },
  tank: { label: "Go to tank — public tank", pos: { x: -3, y: 1 }, enterLabel: "Go to tank — public tank, shared by everyone" },
};

/** New-update popup (Selena, 2026-12-29): when a new version is
 *  deployed, players still playing hear "New update — refresh the
 *  page"; after refreshing, this list pops up with a Continue button,
 *  and Recent new updates reopens it any time. Bump the version and
 *  notes with every push. */
const UPDATE_VERSION = "2027-01-01-collected-batch";
const UPDATE_NOTES = [
  "Creative cooking has NO ingredient limit now: pick as many ingredients as you want for your own customized meals. On the counter, every ingredient has Put in pot and Put in pan — it disappears from the counter because it is in there, and the next ingredient joins what is already cooking, with the game telling you what is already in the pot or pan and what you are adding.",
  "Fresh and Go — grocery store has a herb section now: fresh and dried cilantro, basil, parsley, mint, rosemary, thyme, oregano, dill, sage, chives, tarragon, bay leaves, lemongrass, epazote, marjoram, and herb blends. And there is a grocery search box at the top of Fresh and Go: type the ingredient you want, tap Search, and amount One fewer / One more and Add to cart are right beside each result — never all the way at the bottom.",
  "Eating sounds match your food now: crunchy food crunches, soup sips like soup, drinks gulp and sip, soft food sounds soft, cereal crunches — no more soup sound for everything. All real recordings.",
  "Built-in recipes have Start cooking right beside each recipe, and if you are missing ingredients, Order ingredients is right there too. That is only for built-in recipes — creative pot and pan cooking stays separate, your way.",
  "My children tab: if you have children, a My children tab appears at the top. Text your children there and they text back — about how they want their room decorated, food, clothes, places, feelings, and more, by their name, age, and personality. And when your kids run around at home, you hear little running feet.",
  "Group calls: on a phone call you can now add up to four specific people to that same call — Add to this call lists players, tap one and their phone rings to join your group. Open voice chat with Everyone or Friends only stays separate, just like before.",
  "Talk to your kids is fixed and easy to find: Talk to your child is at the very top of Your children at home, in your Phone tab right beside Find my child, and right there with you at the park and stores. The name YOU gave your child is the name everywhere now — stats, asks, Find my child, hungry notices, and the table — and you can rename your child any time in Your children if the game had the wrong name.",
  "Kids talk about everything, not just their room: what food they want, clothes, places, toys, books, friends, feelings, dreams, and daily life — always right for their age, so a grown-up child never asks for toys. And kids age now: one year older every real week, and what they ask and talk about grows with them.",
  "Kitchen decluttered: Walk to kitchen first, then only categories — Fridge, Pantry, Cabinets, Counter, Stove, Table, Recipes. Tap one and only that opens. Nothing kitchen cluttering your home list anymore.",
  "Recipes with tons of step-by-step options in sections: Breakfast (cereal lives in Breakfast, with eggs, pancakes, and bacon), Lunch, Dinner with all cuisines — Mexican, Italian, American, Asian, Greek, Indian, Thai, Japanese, everything — plus Desserts and Snacks. Cook step by step, plates go on the table, then Walk to table and eat what you placed there.",
  "Every home has a basic two-chair dining table now. Eat cooked food and snacks at the table, plate in front of you. Put the table in your garage or sell it if you buy a fancier one — garage options only show when you click Garage, never a confusing list at the bottom of home.",
  "No more Serve button, ever. Guests tell you exactly what they want — can you make me this — from what you actually have in your fridge, pantry, and cabinets. When you cook, plates go on the table for your guests and your kids automatically and everyone eats together. Snacks left on the table: kids and guests occasionally come eat some, and the game tells you who ate what.",
  "Public tank on the Map: Go to tank — public tank. The home tank clutter is gone. Everyone can put caught sea creatures in the public tank, and anyone can take creatures out to cook. Share a catch, take a shrimp for dinner.",
  "Comfort Overall — furniture shop has lots of kitchenware now: plates, bowls, cups, glasses, mugs, and more cutlery, all extremely descriptive with patterns and colors. Kitchenware puts itself away in your kitchen cabinets.",
  "Linen closet categorized like the closets you love: blankets and quilts, sheets, towels, pillows, curtains, rugs and bath mats, scarves, shoes, materials — tap a category, only that opens.",
  "Kids system is here! Kids age 6 and up ask you for things wherever you go together — money, a specific real item from the store you are in with its real price, the park, the beach, a specific store, snacks, toys, books, clothes, homework help, sleepover ideas, and much, much more, rotating by age, personality, and likes so it is never the same ask twice in a row. A Yes and No popup tells you who is asking and what it costs. No is kind, they stay, and they remember.",
  "Children play together for real: say yes to the park or beach and your child walks there and plays alone or with other players' children who are really there — both parents are told who their child is with. Find my child is in your Phone: it tells you your child's name, where they are, who they are with including the other child's name and parent, and Go to my child walks you right there.",
  "Talk to your child with fresh choices every time — how was your day, tell them you love them, feelings, friends, dreams, jokes, homework, reading together, give money, call them home, and more. They answer by personality, likes, and age, and remember your yes and no answers and gifts.",
  "New store: Wonder Toys — toy store, on the Map under Shopping stores. A crap ton of toys grouped by age — plush friends, dolls, building, games, pretend play, music and art, sports — plus backyard swings, slides, trampolines, sandboxes, and playhouses, kids room decor, and a kids' books section where children read and gain intelligence in each subject. Checkout at the top, automatic scan, Pay, Send a basket, and the delivery app includes it too.",
  "Child stats button at the very top for each child — a popup, never laid out in your swipe line: age, hunger, energy, happiness, intelligence by subject, where they are, and likes. Houses have backyards to play in; apartments use the balcony and the park. Buy a gift while your child is at the park, leave it in their room, and they find it when they come home. Design your child's room yourself — paint, theme, furniture, blankets, toys, bookshelf. At home your child gently lives their life: wants a snack, goes outside to play, reads in their room — a chime and a plain notice, never spammy.",
  "Delivery app fixed: ordering now shows every shop's real catalog — the same items and prices as in the shop, all 24 shops — with amount and Add to order right next to each product, and a real order total at Checkout and pay. No more tiny fake lists.",
  "Delivery destination rule: an order for you is delivered to you and put away automatically in your kitchen cabinets, pantry, fridge, or freezer — and the game tells you where everything went. The mailbox by your front door is only for drop-offs when you are delivering for someone else. Grabbing from the mailbox also puts things away automatically now.",
  "Library and bookshelf checked: Learn about has endless real facts in all 24 subjects, your intelligence in each subject grows and is told to you, library facts are different from bought-book facts, and your bookshelf Read about only lists books you actually bought at Supreme Reads.",
  "Phone delivery app: in the Phone tab, order food and groceries from every shop in Marina Coast, or start a delivery shift. Orders pop up with a little sound, real-player orders say real player, Accept or Decline with the full job description, find items one by one, checkout the named order, drive automatic or manual with north and east directions, drop off at the door and mailbox, and see your earnings list and total. If nobody accepts your order in 30 seconds, a courier still leaves it in your mailbox by your front door.",
  "Jobs moved into your Phone as the Jobs app, with a new hospital supply manager job and bakery low-stock ordering. Character stats are hidden now — a chime and a plain notice tell you when you are hungry or tired.",
  "New self care — self-care store, and Cozy Linens — linen shop replaces the old odds shop: rotating throw blankets and scarves, rugs, sheet sets by bed size, pillows, curtains, towels, and quilts, all extremely descriptive. Your linen closet has labeled categories, and furniture waits in your garage labeled by color, ready to place wherever you want.",
  "Kitchen by the front door, snacks at the table, cans you can open and eat from or pour into a mixing bowl and stir into a creation, endless library facts in 24 subjects with Learn about, bookshelf Read about with different facts, and Marina Family Center — adoption center with backstories, full descriptions, name box, and Adopt confirm.",
  "Back button at the top on everything, and the game starts you at the top when you join. Room options appear after you walk to that room.",
  "Opening Marina Coast is calmer for VoiceOver now: the page stays still while it opens instead of changing under your finger, the welcome is short, and only the newest updates are open at the top — older updates are tucked under Read older updates. If VoiceOver still freezes when the page opens, tell Phoenix exactly when it happens.",
  "Mailbox fixed and easy to find: the mailbox by your front door is always there at home and at the top of your kitchen. Ordered ingredients arrive right away — you hear You have mail, tap Grab on each ingredient or Grab everything from the mailbox, and they go straight to the counter.",
  "Groceries left out now get put away automatically — pantry, fridge, or freezer where they belong — and the game tells you where everything went.",
  "Fresh and Go: the amount you want is right next to the product now. Tap a product in the aisle, choose how many with One fewer and One more right there, then Add to cart — no more going all the way to the bottom.",
  "Eat single foods by themselves: fruit, crackers, cookies, yogurt, candy, and snacks like that have an Eat button in the pantry, fridge, and on the counter — eight bites, crunchy food crunches.",
  "Fridge and pantry lists are always showing in your kitchen: tap Take out on butter or anything else and it goes straight to the counter, ready to cook with.",
  "Interactive cooking at home: the pan and pot are already on the stove — no equipping. Cook spaghetti and meatballs, plain spaghetti, grilled cheese, or chicken Alfredo step by step: put butter in the pan, put the onion in with the butter, add onto what is already there, and eat your meal in eight bites. Missing ingredients? Order ingredients automatically and they arrive in your mailbox by the front door to grab to the counter.",
  "Every house and apartment now has a usable microwave, coffee machine, and toaster. Fresh and Go has a coffee aisle — beans, creamer, sugar packets, tea, cocoa — and fresh bakery bread works at home for sandwiches and toast.",
  "Eating feels real: eight bites with real eating and drinking sounds — crunchy food crunches, drinks gulp — and when you finish eating out, Throw trash away cleans your spot.",
  "Jobs are hands-on everywhere: clock in and do the real steps. Doctor and nurse: patient comes in, back room, blood pressure, heartbeat, ask what's wrong, give medicine. Veterinarian: gentle pet checks with real sounds. Restaurant server and the new Chef job: table orders step by step, tray loaded right, orders never mixed up — same at the café. Truck and delivery driving narrates turning and stopping, each destination takes about a second, and truck shifts pay $85 plus delivery pay.",
  "Bakery order cards: when the shop is closed, customers drop off cards for big orders — a dozen cupcakes for tomorrow, a dozen apple pies for next week. Start making, box it up with the customer's name, open the shop, and they come back to pick up their boxed order.",
  "More side quests in Quests, and dictation in Public Chat and texts holds your words steadier while you dictate.",
  "New place: the pharmacy — pharmacy, by the hospital on the Map. All types of medicines, first aid, disinfecting wipes and wipes of every kind, everyday basics, and candy by the counter. Checkout is at the top like every store.",
  "Medicine cabinet at home, next to the bathroom door: medicines and first aid from the pharmacy go straight in there. Open it in your bathroom to hear everything inside.",
  "Automatic put-away is on in Settings: when you pay and bag your shopping, groceries and pharmacy things are put where they belong and the game tells you — for example, 5 × disinfecting wipes in the bathroom, meats in the freezer (bacon and sausage in the fridge), medicines in the medicine cabinet. Turn it off in Settings if you would rather place everything yourself.",
  "New Help tab at the very top, beside Settings: detailed help by category — getting around, home and kitchen, shopping and checkout, jobs and quests, friends, phone and notifications, gifts and baskets, beach and pets, and money. Open a category and read exactly what to tap.",
  "Settings is at the top now too, right beside Help, so music, sounds, loudness, and real phone notifications are never buried. Real phone notifications: add Marina Coast to your home screen, open it from there, then Settings, Turn on real phone notifications — texts, calls, knocks, invites, and gifts buzz your actual phone in real time, even with the game closed. Your phone picks the sound.",
  "Fresh and Go grocery shopping is easier: Previous aisle and Next aisle still move between aisles, and now every item in the aisle is listed — tap any item to open it, choose how many with One fewer and One more, then Add to cart. No more clicking Next item through the whole aisle.",
  "The music files are much smaller now — same songs, same places — and your phone keeps the music and sounds it has already heard, so the game loads faster and uses far less data. Nothing about your save, money, or home changed.",

  "Bakery checkout: Pay with my card is right at the top of checkout now, under the Checkout heading — never at the bottom under the list. Bagging is much faster too: one quick bag rustle for everything instead of bagging item by item.",
  "Bakery work: when you clock in, the customer Grab a tray option goes away so it cannot confuse serving. Close shop stops new customers coming in while you prep in the back; Open shop lets them in again. End shift is right at the top of the counter whenever you are fully done, and it pays you for the customers you served.",
  "Send a basket works in every store now — grocery, restaurant, café, bakery, clothing, anywhere. Tap Send a basket at the top of the store, pick which player it is for, then put anything in the store in the basket with the Put in basket buttons, as many things as you like. Pay there and it sends automatically to their mailbox. Your regular cart stays separate, and your basket is only yours.",
  "Tap someone's apartment or house in the Apartments tab and Send a basket to them is right there in the popup with Knock and Ring the doorbell — pick a basket and it goes straight to that player.",
  "There is a mailbox by your front door now, at home and in the Apartments tab. When someone sends you a gift, you hear You have mail — tap Check mailbox to hear who sent it and what is inside, then Collect gift to bring it in.",
  "Every house and apartment is labeled correctly with the person living in it now. In the Apartments directory each home says who lives there — Apartment 3, Jess lives here; House 19, Phoenix, Creator, lives here — and the popup, Invite buttons, and gift buttons say it too. Your own home is in the list, marked this is you.",
  "The House 1 to House 40 list labels every house too: who lives there, or nobody lives here yet — available. A house with a resident is their home and is not for sale anymore; knock or ring their doorbell from the Apartments tab. Visiting a house tells you who lives there.",
  "The leasing office list is labeled as well: the empty apartments for rent say available, nobody lives here yet, with their kind, floor, and bedrooms, and your own home is labeled with you in it at the top. The Friends list also says where every player lives.",
  "Checkout moved to the top of every store, right under Leave and the store name — no more hunting at the bottom. Scanning is automatic for everybody: tap Checkout, listen to the beeps, then Pay. After you pay, one tap bags everything and takes it home, and groceries go straight to your kitchen to arrange in the pantry, cabinets, fridge, or counter. Fresh and Go prices came down again.",
  "Talking mirror fixed for accuracy: it now judges exactly what you are wearing — shoes and bows included — and pink with blue jeans matches like it should. The fixed sample voice only plays in Settings now, never before a verdict.",
  "Bakery: checkout is right under your tray now, and the prep and back-room stuff only shows when you clock in to work — grabbing a tray as a customer stays simple.",
  "Apartments tab at the top, under Harbor Complex: see who lives in which apartment or house, knock or ring the doorbell, and they can open the door or say not now. Invite players over from the top of the directory.",
  "Together anywhere: walk to the amenities together, walk the beach together, eat together, or go places together. When another player is in the same area as you, a chime tells you they are nearby.",
  "Gifts: send a basket of goodies, a random basket, chocolate and a teddy bear, a decorative mug, or your own customized gift basket — fill it with anything from your linen closet. Gifts wait by the front door for Collect gift.",
  "Real phone notifications: add Marina Coast to your home screen, then turn them on in Settings, and texts and calls buzz your actual phone.",
  "Everyone got $100 for the inconvenience when the game storage locked last night. Sorry for the trouble.",
];

/** Travel, organized the way Selena asked (Dec 2026): the Map button
 *  opens ONLY Auto options (Auto Walk to each place, Auto Drive when a
 *  car is borrowed), and the separate "Walk step-by-step" button right
 *  next to Map opens ONLY step-by-step options. Places stay grouped
 *  inside each panel so VoiceOver exploration is predictable. */
const MAP_GROUPS: { title: string; keys: DestKey[] }[] = [
  { title: "Home", keys: ["home", "leasing"] },
  { title: "Harbor Bay area", keys: ["beach", "pier", "castingdock", "tank", "houses", "seashop", "oddsends"] },
  { title: "Shopping stores", keys: ["store", "fancystore", "shoestore", "babystore", "bath", "pharmacy", "selfcare", "music", "grocery", "furniture", "bookstore", "cuddly", "bulk", "carshop", "phone", "antique", "thrift", "toystore"] },
  { title: "Food and drink stores", keys: ["cafe", "restaurant", "bakery", "foodcourt"] },
  { title: "City services and family", keys: ["cityhall", "library", "bank", "atm", "dmv", "hospital", "daycare", "adoption"] },
  { title: "Outdoors", keys: ["park"] },
];

/** What each new place is, and the free/fee services inside it. */
interface PlaceService { label: string; hint: string; narration: string; feeCents: number; }
const PLACE_DETAILS: Record<NewPlaceKey, { heading: string; description: string; services: PlaceService[] }> = {
  tank: {
    heading: "Go to tank — public tank",
    description: "Go to tank — public tank, shared by everyone in Marina Coast. Put your caught sea creatures in for everyone, take creatures out to cook at home, and see who shared what. No more tank cluttering your home.",
    services: [],
  },
  mall: {
    heading: "The shops",
    description: "No more mall — every store is separate now, grouped by category on the Map: shopping stores together and food stores together. Use the Map to Auto Walk to the clothing store, fancy clothing store, shoe store, baby store, All Things Bath — bath shop, or the food court.",
    services: [],
  },
  bath: {
    heading: "All Things Bath — bath shop",
    description: "All Things Bath — bath shop. All types of shampoos, conditioners, body washes, soap bars, scrubbers for the body, loofahs, bath salts, bath bombs, bubble bath, aromatherapy, and decorations for your bathroom. Pick a shelf below, tap an item, pick your scent or color, and add it to your cart.",
    services: [
      { label: "Smell the lavender bath salts and chat with the shopkeeper", hint: "Free", narration: "The shopkeeper opens a jar of lavender bath salts for you to smell. \"For sleepy nights,\" she says. \"Eucalyptus for sore muscles, rose for a treat, and the bath bombs fizz like soda.\" The whole shop smells calm and clean.", feeCents: 0 },
    ],
  },
  selfcare: {
    heading: "self care — self-care store",
    description: "self care — self-care store. Toothbrushes, hairbrushes, hair care for women and men, beauty products, skin care, face masks, and hair serums. Tap an item, pick, add to cart — checkout at the top, and everything auto-puts away to your bathroom. Move anything later from its popup.",
    services: [{ label: "Ask for a skin care routine", hint: "Free", narration: "The shopkeeper says: gentle cleanser, moisturizer, sunscreen in the morning, and a face mask when you want a treat. Everything is on the shelves below.", feeCents: 0 }],
  },
  pharmacy: {
    heading: "The pharmacy — pharmacy",
    description: "The pharmacy — pharmacy, right by the hospital. All types of medicines: pain relievers, cold and flu, cough, allergy, stomach, vitamins, eye and ear drops, and more. First aid, disinfecting wipes and every kind of wipes, everyday basics like toothpaste and tissues, and candy by the counter. Pick a shelf below, tap an item, choose how many, and add it to your cart. Checkout is at the top. With automatic put-away on in Settings, medicines go to your medicine cabinet next to the bathroom door and wipes go to your bathroom — and the game tells you where everything went.",
    services: [
      { label: "Ask the pharmacist what to take for a stuffy nose", hint: "Free", narration: "The pharmacist smiles: \"Saline nose spray, allergy medicine if it is allergies, cough drops for your throat, and rest. The medicines shelf has all of it — and it all goes in your medicine cabinet at home.\"", feeCents: 0 },
    ],
  },
  shoestore: {
    heading: "The shoe store — shoe store",
    description: "The shoe store, separate now — no mall. High heels, comfy flats, and fancy heel sandals, each with its own walking sound. Tap a pair, pick your color, and add it to your cart.",
    services: [],
  },
  toystore: {
    heading: "Wonder Toys — toy store",
    description: "Wonder Toys — toy store. A crap ton of toys: plush friends, dolls and figures, building and creating, games and puzzles, pretend play, music and art, sports and outdoor, backyard play things like swings, slides, and playhouses, kids room decor, and a kids' books section — children read kids' books and gain intelligence in each subject. Toys are grouped by age below. Checkout is at the top with automatic scan and Pay, Send a basket works here, and the Phone delivery app includes Wonder Toys too. Toys go to the kids' room, backyard things go to the backyard, kids' books go to the bookshelf.",
    services: [
      { label: "Ask the shopkeeper for a gift idea for your child", hint: "Free", narration: "The shopkeeper beams: tell me their age and what they love, and I will point you to the right shelf — plush friends for huggers, building sets for makers, kids' books for smart cookies, and backyard swings for zoomers. Everything is grouped by age below.", feeCents: 0 },
    ],
  },
  babystore: {
    heading: "The baby store — baby store",
    description: "The baby store, separate now — no mall. Everything for babies, toddlers, and kids: diapers, bottles, formula, cribs, strollers, car seats, clothes by age, shoes, toys, and books. Tap an item, pick your color or size, and add it to your cart.",
    services: [],
  },
  fancystore: {
    heading: "The fancy clothing store — fancy clothing store",
    description: "The fancy clothing store, separate now — no mall. The expensive one: sequin gowns, cashmere, silk, and designer handbags. Tap an item, pick your color, and add it to your cart.",
    services: [],
  },
  foodcourt: {
    heading: "The food court — food court",
    description: "The food court, separate now — no mall. Warm cinnamon pretzels, hot chocolate, and pizza slices, with tables to sit at. Tap what you want and add it to your tray.",
    services: [
      { label: "Sit at a food court table and people-watch by ear", hint: "Free", narration: "You sit at a food court table with the smell of cinnamon pretzels and pizza all around, listening to trays clatter and friends laughing. The warmest corner of town.", feeCents: 0 },
    ],
  },
  cafe: {
    heading: "Snowflake Café — café",
    description: "A cozy, pet-friendly café with steamed-up windows, soft chairs, and the smell of coffee and cinnamon — cats and dogs are welcome inside, with a water bowl by the door. The menu is big: all kinds of hot chocolates with toppings, coffees, boba teas, teas with honey and lemon and other add-ins, bagels with cream cheeses, sandwiches, pastries, and juices. Three songs take turns softly while you're here — Gymnopedie No. 1, Cool Vibes, and Vibing Over Venus — ducking down quiet whenever I announce something. The shop bell rings as customers come in. Order something warm, then sit a while — and you can apply for a café job and work shifts here.",
    services: [
      { label: "Sit by the window and watch the snow", hint: "Free · stay as long as you like", narration: "You sit by the café window with your warm drink, listening to cups clink and soft music while snow drifts past the glass outside. No one hurries you.", feeCents: 0 },
    ],
  },
  restaurant: {
    heading: "The Pinewood Restaurant — restaurant",
    description: "A sit-down restaurant with cloth napkins, a crackling fireplace, and a menu read aloud by your server, Sam, who is happy to describe every dish.",
    services: [
      { label: "Ask Sam about tonight's special", hint: "Free", narration: "Sam describes tonight's special in loving detail: herb-roasted chicken with cranberry glaze, garlic mashed potatoes, and honey carrots. \"The kitchen is proud of this one,\" Sam says.", feeCents: 0 },
    ],
  },
  bakery: {
    heading: "The bakery — Mexican-style bakery",
    description: "A Mexican-style bakery: conchas and pan dulce on the racks beside donuts, churros, éclairs, croissants, tres leches, flan, cookies, cupcakes, pies, cinnamon rolls, bagels, bread loaves, fruit cocktail jello, and cakes to order for weddings, birthdays, and every occasion. Basic coffee, milk, and juices to drink. Plushy booths for sitting, and the shop bell rings as customers come in. Customers grab a tray and pick their own pastries; behind the counter, you handle drinks, cake orders, bagging, and checkout. You can apply for a bakery job and work shifts here.",
    services: [
      { label: "Smell the fresh bread and chat with the baker", hint: "Free", narration: "The baker, June, pulls a tray of conchas from the oven and waves you over. \"Smell that? Cinnamon, butter, and sweet bread — that's the whole bakery.\" The racks are full of pan dulce, and the plushy booths are waiting.", feeCents: 0 },
      { label: "Sit in a plushy booth", hint: "Free · the softest seats in the bakery", narration: "You sink into a plushy booth — deep, soft, and warm — with the smell of cinnamon and fresh conchas all around you and the shop bell tinkling as customers come and go. No one hurries you here.", feeCents: 0 },
    ],
  },
  grocery: {
    heading: "Fresh and Go — grocery store",
    description: "Fresh and Go — grocery store, open 24 hours, with prices brought down again across every aisle, and checkout is at the top right under Leave with automatic scanning for everybody. Set up by aisles like a real grocery store, everything categorized where it belongs: the produce aisle, the meat aisle, the seafood aisle, dairy and eggs, bread, the deli, frozen, pantry, the cereal aisle, baking, Mexican ingredients, spices and sauces, drinks, the candy aisle, snacks, the basket aisle with gift baskets and shell baskets you can grab and take with you to the beach, and small, medium, and large casting nets for the pier and the Casting Dock to the beach, and cleaning and laundry supplies. There is no long list: you browse ONE item at a time, like a slider. Use Previous aisle and Next aisle to move between aisles, Previous item and Next item to slide through the items in an aisle, the minus and plus buttons to choose how many, and Add to put it straight in your cart — the same cart as everywhere else.",
    services: [],
  },
  furniture: {
    heading: "Comfort Overall — furniture shop",
    description: "Comfort Overall — furniture shop. A furniture store full of things for your home — including many different decorative bookshelves in all kinds of styles. When you pick a piece, you choose which room and spot it goes in — the living room by the window, the bedroom beside the bed, wherever you like — and when you finish checkout it is delivered there automatically. The game already knows which apartment or beach house is yours, so you never type a house number for delivery. Everything is labeled, and you can sit in any chair to try it.",
    services: [
      { label: "Sit in the cozy armchair and try it out", hint: "Free", narration: "You sink into the cozy armchair. The cushions are deep, the arms are wide, and for a moment you seriously consider never getting up. The salesperson laughs: \"Everyone does that.\"", feeCents: 0 },
    ],
  },
  bookstore: {
    heading: "Supreme Reads — bookstore",
    description: "Supreme Reads — bookstore. A bookstore with tall shelves, a reading corner, and books in print, large print, and braille editions you can buy and keep.",
    services: [
      { label: "Ask the bookseller for a recommendation", hint: "Free", narration: "The bookseller thinks for a moment, then presses a book into your hands. \"A winter mystery, a brave little hero, and a twist I did NOT see coming. You'll love it.\"", feeCents: 0 },
    ],
  },
  library: {
    heading: "The Marina Coast Library — library",
    description: "The library is FREE. Read books right here, borrow braille books and audiobooks, and get a library card — no money needed for any of it.",
    services: [
      { label: "Read a book here in the reading room", hint: "Free", narration: "You settle into a quiet corner of the reading room and read for a long, peaceful while. The library is warm, hushed, and smells like paper and wood polish.", feeCents: 0 },
      { label: "Borrow a braille book", hint: "Free · with your library card", narration: "The librarian brings you a braille book from the braille shelves — crisp dots, a good story — and checks it out to your library card. It's due in three weeks, and renewing is free.", feeCents: 0 },
      { label: "Listen to an audiobook here", hint: "Free", narration: "You borrow a pair of library headphones and listen to an audiobook in a comfy chair, the narrator's voice warm in your ears while snow falls outside the tall windows.", feeCents: 0 },
      { label: "Apply for a library card", hint: "Free", narration: "The librarian fills out the form with you, asks how you'd like your name on the card, and hands it over with a smile. Your Marina Coast library card is yours — free, forever.", feeCents: 0 },
    ],
  },
  carshop: {
    heading: "The Marina Coast Car Shop — car shop",
    description: "Real cars for sale — sedans, SUVs, hatchbacks, and trucks — each one described in detail, with prices. Tap a car, pick your color, and add it to your cart like anything else. Checkout works the same way.",
    services: [
      { label: "Take a test drive", hint: "Free · with a salesperson", narration: "You take a test drive around the block with the salesperson: the engine is smooth, the heater is strong, and the car feels steady on the snowy street. No pressure to buy.", feeCents: 0 },
      { label: "Apply for car financing", hint: "Free to apply", narration: "The finance manager goes through the application with you step by step, reading every number aloud. Your application is in — they'll call you with an answer. Applying is free.", feeCents: 0 },
    ],
  },
  bank: {
    heading: "Harbor Bank — bank",
    description: "Harbor Bank — bank. Apply for a credit card, get your free debit card, and take out a house loan for a Marina Bay house (around $30,000, 10% down and Harbor Bank loans the rest). The ATM is right next to Harbor Bank: transfer money onto your debit card there, or withdraw cash. The tellers read everything aloud and take their time.",
    services: [],
  },
  atm: {
    heading: "ATM — cash machine next to Harbor Bank",
    description: "The ATM right next to Harbor Bank — bank. Transfer money from your cash onto your Harbor Bank debit card, or withdraw cash from your debit card. You need a debit card first — get one free inside Harbor Bank.",
    services: [],
  },
  dmv: {
    heading: "The Marina Coast DMV — driver license office",
    description: "The DMV — friendlier than its reputation. Get a driver's license, a state ID, or a commercial license. Take a number, and they call you by name.",
    services: [
      { label: "Apply for a driver's license", hint: "$25 fee · written test today, road test booked", narration: "You apply for your driver's license: the clerk checks your documents, you take the written test, and your road test is booked. The $25 fee is paid. One step closer to your own car keys.", feeCents: 2500 },
      { label: "Apply for a commercial driver's license", hint: "$50 fee", narration: "You apply for a commercial driver's license — the one that lets you drive trucks and buses for work. Forms, a medical check booking, and the $50 fee, all done in one visit.", feeCents: 5000 },
      { label: "Renew my state ID card", hint: "$25 fee", narration: "You renew your state ID card: a new photo, a signature, and the $25 fee. The new card will arrive at your apartment by mail.", feeCents: 2500 },
    ],
  },
  antique: {
    heading: "The Dusty Attic Antique Shop — antique shop",
    description: "An antique shop full of collector items — old watches, dolls, music boxes, and lockets — every one with a story the owner, Mr. Alvarez, loves to tell.",
    services: [
      { label: "Ask Mr. Alvarez about the oldest item in the shop", hint: "Free", narration: "Mr. Alvarez leads you to a music box from 1911 and winds it with great ceremony. It plays a slow waltz, a little wobbly with age. \"Older than everyone in this town,\" he says proudly.", feeCents: 0 },
    ],
  },
  thrift: {
    heading: "Second Chance Thrift Shop — thrift shop",
    description: "A thrift shop where everything is gently used, cleaned, checked, and priced low. Coats, sweaters, games, records — treasures for a few dollars.",
    services: [
      { label: "Browse the dollar rack", hint: "Free to browse", narration: "You browse the dollar rack by touch: scarves, gloves, a hat with a pom-pom. Everything on this rack is one dollar, and the volunteer restocks it every morning.", feeCents: 0 },
    ],
  },
  phone: {
    heading: "The Marina Coast Phone Shop — phone shop",
    description: "Modern phones — the newest smartphones with big screens and voice assistants, a simple flip phone, and cases. The staff will set a phone up with you, accessibility first.",
    services: [
      { label: "Get help setting up a phone with accessibility first", hint: "Free", narration: "A patient staff member sits with you and sets up a phone the accessible way: screen reader on from the very first screen, everything spoken, nothing rushed. This is how every setup should be.", feeCents: 0 },
    ],
  },
  daycare: {
    heading: "Little Snowflakes Daycare — daycare",
    description: "A warm, cheerful daycare with tiny chairs, story corners, and teachers who sing the cleanup song. Enroll a little one for a day, tour the rooms, or ask about jobs.",
    services: [
      { label: "Tour the daycare", hint: "Free", narration: "A teacher walks you through the daycare: the play room with its soft mats, the story corner, the nap room with little cots, and the kitchen where lunch is cooking. It smells like crayons and warm milk, in the best way.", feeCents: 0 },
      { label: "Apply for a daycare teacher job", hint: "Free to apply", narration: "You apply for a daycare teacher job: the director goes through the application with you, asks about your love of music and stories, and says they'll call you this week.", feeCents: 0 },
    ],
  },
  hospital: {
    heading: "Marina Coast Hospital — hospital",
    description: "The town hospital, open 24 hours: a gift shop by the entrance, friendly staff, real jobs — doctor, nurse, and cleaner — you can apply for right at the front desk, and the hospital pet area, where the veterinarian treats sick animals and gives shots. Animals sometimes get a minor illness like sneezing — nothing critical — and the game tells you when your pet's shots are due. The veterinarian job is posted at the Job Center, too.",
    services: [
      { label: "Apply for a doctor job", hint: "Free to apply", narration: "You apply for a doctor position at Marina Coast Hospital. The front desk takes your application and credentials, and the hiring team will review them and call you.", feeCents: 0 },
      { label: "Apply for a nurse job", hint: "Free to apply", narration: "You apply for a nurse position: the application covers your training and the wards you'd like to work on. Submitted — the hospital will be in touch.", feeCents: 0 },
      { label: "Ask about the veterinarian job in the hospital pet area", hint: "Free · posted at the Job Center job board", narration: "The front desk points you to the hospital pet area and tells you the veterinarian job is posted on the Job Center job board — apply there, or from the Jobs list at home, and the job is yours. The veterinarian treats sick animals, gives shots and vaccinations, and tells every player when their pet's shots are due.", feeCents: 0 },
      { label: "Apply for a cleaner job", hint: "Free to apply", narration: "You apply for a cleaner position on the hospital's care team — the people who keep every room safe and spotless. Application submitted at the front desk.", feeCents: 0 },
      { label: "See a doctor for a checkup", hint: "$30 visit", narration: "You see a doctor for a full checkup: heart, lungs, blood pressure, and a good long chat about how you've been feeling. The doctor says you're doing well. The $30 visit fee is paid.", feeCents: 3000 },
    ],
  },
  cityhall: {
    heading: "Job Center — job center",
    description: "Job Center — job center. Inside the front hall is the big JOB BOARD: every job posted in Marina Coast, with the workplace, the pay, and what the work is like. Read the postings below, tap Apply, and the job is yours — then Clock in to work shifts and earn. You can also apply from the Jobs list at home. And right here at the Job Center you can get your ID card and your driver's license.",
    services: [
      { label: "Ask the Job Center clerk about living in Marina Coast", hint: "Free", narration: "The Job Center clerk walks you through city life with a smile: how rent and the first free month work at Harbor Complex, where the job board is, how to get your ID and driver's license right here, and where Harbor Bank and its ATM are. You leave with a head full of useful answers.", feeCents: 0 },
    ],
  },
  leasing: {
    heading: "Harbor Leasing — leasing office",
    description: "Harbor Complex — apartment complex. This is the leasing office for your apartment complex: view every available apartment with its full description, move to a new one with a simple deposit of one month's rent, and pay your rent — all one tap at a time, nothing complicated. Your first month is free.",
    services: [
      { label: "Chat with the leasing agent", hint: "Free", narration: "The leasing agent, Priya, goes over your apartment with you: your floor, your rent, the first free month, the amenities on the first floor — pool, hot tub, sauna, and gym, open to everyone — and the pet policy. Every question answered, nothing rushed.", feeCents: 0 },
    ],
  },
  cuddly: {
    heading: "The pet shop — pet shop",
    description: "the pet shop. A warm, happy pet shop just beside the park, with happy music playing — ten songs taking turns so it never gets repetitive, ducking down quiet whenever I announce something. Cats, dogs, bunnies, birds, fish, and turtles are waiting here for a home, and the shelves are full of pet food, bowls, beds, toys, leashes and collars, fish tanks and aquarium supplies, bird cages, and turtle habitats. First, meet the pets and adopt one by giving them a name — your apartment needs to be pet-friendly, the first pet needs the $200 pet deposit, and pet rent is $50 a month. Then shop the shelves below for everything your new friend needs: tap an item, pick your color or kind, add it to your cart, and check out the same way as every other shop.",
    services: [
      { label: "Meet the pets waiting for a home at the pet shop", hint: "Free · say hello to everyone", narration: "The staff at the pet shop walk you around to meet everyone: a tabby kitten purring like a little motor, a calm cat asleep in a sunbeam, a puppy whose tail will not stop, a gentle dog leaning in for scratches, a budgie chirping hello, a cockatiel whistling a tune, goldfish and angelfish gliding in the tanks, two turtles basking under their warm lamp, and bunnies hopping in happy circles — boing, boing — in their pen. Every one of them is waiting for a home — the Adopt buttons below tell you each pet's price.", feeCents: 0 },
      { label: "Ask the staff which pet fits my apartment", hint: "Free · honest advice", narration: "The staff at the pet shop ask about your apartment and your days. Cats, birds, fish, and turtles are happy in a cozy apartment; a dog loves walks at the park right next door. If your apartment has a built-in aquarium, fish will love it — and if not, the pet shop sells tanks. And they remind you, kindly: pets need a pet-friendly apartment, the $200 pet deposit once, and $50 a month pet rent. No pressure, just honest advice.", feeCents: 0 },
    ],
  },
  bulk: {
    heading: "Bulk Supplies — bulk supplies store",
    description: "Bulk Supplies — bulk supplies store. Everything a bakery or restaurant needs, in bulk: massive bags of every flour and sugar — twenty pounds and bigger — flavors and extracts, chocolate and fillings, dairy and eggs by the case, café supplies, restaurant staples like rice, pasta, beans, tortillas, meats, and sauces, pans and parchment and gloves and cleaning supplies, and every kind and color of sprinkles. Pick an aisle below. Buy with the same cart and checkout as everywhere else, and your supplies are delivered straight to the bakery's back room automatically. When the bakery runs low, this is where you restock.",
    services: [
      { label: "Ask where the sprinkles are", hint: "Free", narration: "The clerk walks you to the sprinkles wall: rainbow, chocolate, pink, blue, red, green, gold, silver, pastel, stars, hearts, snowflakes, Christmas, Halloween — every kind and color, in big jars. \"Bakery deliveries go straight to the back room,\" the clerk says. \"You never have to carry a fifty-pound bag yourself.\"", feeCents: 0 },
    ],
  },
  park: {
    heading: "Marina Coast Park — park",
    description: "The beach town park: sandy paths, palm trees and tall pines, a duck pond, benches, and a little kiosk cart, with the ocean waves always somewhere in the background. It's outdoors and free — stay as long as you like.",
    services: [
      { label: "Playdate at the park with friends", hint: "Free · bring the kids", narration: "Playdate time! The kids race to the swings, someone produces a ball from nowhere, and the parents trade stories on the bench. To set up a playdate with a friend's kid — here at the park or at the beach — use Play together with a friend's kid in Your life at home, and you will always be told where your child is and who they are with. This is what the park is for.", feeCents: 0 },
      { label: "Sit on a bench and listen to the park", hint: "Free", narration: "You sit on a park bench and listen: ducks muttering at the pond, kids crunching through snow, wind in the tall pines. Marina Coast at its most peaceful.", feeCents: 0 },
      { label: "Walk the park path", hint: "Free", narration: "You walk the whole park path at your own pace, snow crunching under your shoes, saying hello to two dogs and one very serious squirrel.", feeCents: 0 },
      { label: "Feed the ducks at the pond", hint: "Free with birdseed from the kiosk", narration: "You scatter birdseed at the edge of the pond and the ducks come paddling in, quacking their thanks. One particularly round duck claims the spot right in front of you.", feeCents: 0 },
    ],
  },
  seashop: {
    heading: "Sea Shop — sea creature shop",
    description: "Sea Shop — sea creature shop, in the Harbor Bay area. Buy all kinds of sea creatures here — little fish, shrimp, snails, tiny crabs, sea stars, hermit crabs, lobsters, crabs, sea urchins, oysters, clams, scallops, squid, octopus, jellyfish, seahorses, clownfish, and rarer things besides. Anything you buy, you can put in your tank or take to the kitchen to cook. If it can't go in your tank, the shop tells you plainly — can't put in tank — and you can cook it instead. Sell your catches here too: rare fish, crabs, hermits, and lobsters sell for a lot, and if you don't have a house yet, you can sell everything you catch right here.",
    services: [
      { label: "Ask the Sea Shop keeper what is rare today", hint: "Free · honest advice", narration: "The Sea Shop keeper leans on the counter. \"Golden fish and baby sharks are the rarest catches — I pay a fortune for those, and the shark goes back safe. Octopus and stingrays can't put in tank, so cook those or sell them to me. Seahorses and clownfish are tank-only, and they breed in pairs.\"", feeCents: 0 },
    ],
  },
  oddsends: {
    heading: "Cozy Linens — linen shop",
    description: "Cozy Linens — linen shop. Throw blankets of all types, patterns, and colors rotating every minute and a half to two minutes, scarves, rugs, bath mats, sheet sets by bed size, decorative pillows, curtains, towels, and quilts — all extremely descriptive. Sheets and blankets go to your room or bed, towels to your bathroom. Move anything from its popup to your linen closet. No tablecloths here — those are with dining at Comfort Overall.",
    services: [],
  },
  beach: {
    heading: "The beach at Harbor Bay — beach",
    description: "The beach at Harbor Bay. Soft waves roll in, one after another, never stopping. When you enter, someone automatically gives you a basket for collecting shells. Walking along the beach is endless: plain shells, rare shells, and other cool shells wash up as you go, each one showing its rarity with its own sell or keep choice. Kept shells can be taken to the shell crafter to be made into cool stuff. There is a button to go back to the beginning, and you can Auto Walk anywhere from where you stop. The beach cleaner job works here too — $25 every 10 minutes.",
    services: [],
  },
  pier: {
    heading: "The pier at Harbor Bay — pier",
    description: "The pier at Harbor Bay, out over the water with the waves rolling under the boards. Throw your nets down from the pier to catch fish, crabs, sea urchins, shrimp, hermits, lobsters, and more. Nets come in small, medium, and large — large can catch massive things — and you can set out up to 12 nets at once, any mix you want, even all large. Nets never tear or rip. Come back and tap Retrieve nets, and it tells you everything you caught. Some pier catches are very rare and sell for a lot at the Sea Shop.",
    services: [],
  },
  castingdock: {
    heading: "Casting Dock — dock for leaving nets",
    description: "Casting Dock — dock for leaving nets, in the Harbor Bay area. Leave your nets here as long as you want and they catch a lot — not one fish per three hours. Small, medium, and large nets, up to 12 set out at once in any mix, and nets never tear. When you come back, tap Retrieve nets and it automatically tells you everything you caught. Chosen catches go to your home aquarium, the kitchen to cook, or the Sea Shop to sell — your choice, one creature at a time.",
    services: [],
  },
  houses: {
    heading: "Marina Bay houses — numbered beach houses",
    description: "Marina Bay houses — numbered beach houses in the Harbor Bay area, House 1 through House 40, near the beach so you hear the waves all the time. Forty houses: ten 1-bedroom, ten 2-bedroom, ten 3-bedroom, and ten 4-bedroom, bathrooms matching bedrooms, every one with a big kitchen with fridge, microwave, stove, and oven, walk-in closets, and a washer and dryer. The porch and aquarium mix is fair: some have both a wraparound porch and a massive, massive outside aquarium with a Care for all button, some porch only, some aquarium only, some neither. Buy as many houses as you can afford, or buy with a Harbor Bank house loan — 10% down and the bank loans the rest. Everybody starts in a basic one-bedroom apartment; houses are bought later. Visit by typing a house number in the Houses box, or Auto Walk to a house below. Owners can customize a bought house however they like: tear off the flooring, put in new flooring, repaint, add or remove the porch or aquarium, anything. Gift baskets can be sent to a friend by typing their house number.",
    services: [],
  },
  adoption: {
    heading: "Marina Family Center — adoption center",
    description: "Marina Family Center — adoption center. Infants, toddlers, pre-teens, and teens are waiting here for a family, each one described plainly: their age, how they look, and their ethnicity. Meet them below, pick who fits your heart and your home, and tap Adopt — it is free, papers and hugs included. Kids 12 and older can get an allowance at home and will ask you yes or no before buying things. The baby store has everything for babies and kids, and the park and beach are ready for playdates with friends' kids.",
    services: [
      { label: "Ask the Marina Family Center staff how adoption works", hint: "Free · honest answers", narration: "The staff walk you through it kindly: meet the infants, toddlers, pre-teens, and teens, hear each one's age, looks, and ethnicity, and adopt who you choose — free, same day, papers signed together. Your child comes home with you, and you always know where they are and who they are playing with. Allowance starts at age 12, set by you at home.", feeCents: 0 },
    ],
  },
};

/** The walkable street grid: a few blocks around your building. */
const STREET_BOUNDS = { minX: -5, maxX: 5, minY: -2, maxY: 5 };

const NS_STREETS: Record<number, string> = {
  [-5]: "Lighthouse Lane",
  [-4]: "Harbor Lane",
  [-3]: "Seashell Lane",
  [-2]: "Marina Lane",
  [-1]: "Palm Lane",
  0: "Main Street",
  1: "Pine Street",
  2: "Harbor Avenue",
  3: "Coral Avenue",
  4: "Lighthouse Road",
  5: "Starlight Road",
};
const EW_STREETS: Record<number, string> = {
  [-2]: "Coral Lane",
  [-1]: "Seashell Street",
  0: "Marina Avenue",
  1: "Palm Way",
  2: "Beach Street",
  3: "Coral Way",
  4: "Lighthouse Way",
  5: "Sunset Way",
};

/** Little things you pass at specific corners, so steps feel like a place. */
const PASSING: Record<string, string> = {
  "0,1": "You pass the tall pine trees beside your building, their branches swaying in the sea breeze.",
  "1,0": "You pass a warm, lit bakery window and smell fresh bread.",
  "1,1": "You pass the corner of Pine Street and Pine Lane, where a street lamp hums softly.",
  "2,0": "You pass a bench and a bicycle rack outside a little café.",
  "0,2": "You pass the apartment complex's courtyard gate, with sand tracked across the path.",
  "2,2": "You pass a small park fence — you can hear kids playing somewhere beyond it.",
  "1,-1": "You pass the back of your apartment building, quiet, with the waves audible in the distance.",
  "2,1": "You can hear faint music drifting out of the music shop door.",
  "1,2": "You can smell the clothing store's warm, clean laundry scent from its door.",
};

const stepsBetween = (a: StreetPos, b: StreetPos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** "2 steps north and 1 step east" style directions from one spot to another. */
function directionsText(from: StreetPos, to: StreetPos): string {
  const parts: string[] = [];
  const dy = to.y - from.y;
  const dx = to.x - from.x;
  if (dy > 0) parts.push(`${dy} step${dy === 1 ? "" : "s"} north`);
  if (dy < 0) parts.push(`${-dy} step${-dy === 1 ? "" : "s"} south`);
  if (dx > 0) parts.push(`${dx} step${dx === 1 ? "" : "s"} east`);
  if (dx < 0) parts.push(`${-dx} step${-dx === 1 ? "" : "s"} west`);
  return parts.length > 0 ? parts.join(" and ") : "right here";
}

/** The next single step on the shortest route from `from` to `to`. */
function nextStepDir(from: StreetPos, to: StreetPos): Dir | null {
  if (from.y < to.y) return "north";
  if (from.y > to.y) return "south";
  if (from.x < to.x) return "east";
  if (from.x > to.x) return "west";
  return null;
}

function describePos(pos: StreetPos): string {
  const here = (Object.keys(PLACES) as DestKey[]).find(
    (k) => PLACES[k].pos.x === pos.x && PLACES[k].pos.y === pos.y,
  );
  const corner = `the corner of ${NS_STREETS[pos.x] ?? "a quiet street"} and ${EW_STREETS[pos.y] ?? "a quiet avenue"}`;
  if (here === "home") return `You're standing in front of your apartment building, at ${corner}. The front door is right here.`;
  if (here) return `You're standing in front of ${PLACES[here].label}, at ${corner}. Its entrance is right here.`;
  const passing = PASSING[`${pos.x},${pos.y}`];
  return `You're at ${corner}.${passing ? ` ${passing}` : ""}`;
}

const VIEW_TITLES: Record<View, string> = {
  home: "Apartment",
  outside: "Go outside",
  balcony: "Balcony",
  store: "Clothing store",
  music: "Music shop",
  wardrobe: "Wardrobe",
  place: "Out in Marina Coast",
};

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** How an item is named in sentences: "red shirt with a butterfly"
 *  when it has a color, just its name when it doesn't (groceries have
 *  no color — a banana is a banana). */
const itemLabel = (color: string, name: string) =>
  color ? `${color} ${name.toLowerCase()}` : name.toLowerCase();

// Sound settings persist on this device (localStorage), so Selena's
// loudness choices — master volume, Music loudness, Clock loudness,
// Weather loudness, and the on/off switches — are still hers next
// time she opens the game. Defaults: master high (90, so sounds are
// clearly audible), music high (80), clock gentle (30), weather
// quiet (15).
//
// Balance version 2 (Dec 2026): Selena said she could not hear the
// music in the game and asked for the weather effects to be turned
// down. The old balance (city music very low, weather 40) buried
// the songs. Saved settings from before version 2 are rebalanced
// ONCE on load — weather capped at 15, Music loudness starts at
// 80 — and from then on her own stepper choices are kept as-is.
// Background music stays ON by default; an explicit off she chose
// is still respected.
const SOUND_SETTINGS_KEY = "frost-springs-sound-settings";
function autoPutAwayEnabled(): boolean { try { const raw=window.localStorage.getItem(SOUND_SETTINGS_KEY); if(!raw) return true; const p=JSON.parse(raw) as {autoPutAway?:unknown}; return typeof p.autoPutAway==="boolean"?p.autoPutAway:true; } catch { return true; } }
const SOUND_BALANCE_VERSION = 2;
interface SoundSettings {
  soundOn: boolean;
  musicOn: boolean;
  musicVol: number;
  volume: number;
  wavesOn: boolean;
  wavesVol: number;
  mirrorVol: number;
  autoPutAway: boolean;
}
function loadSoundSettings(): SoundSettings {
  const fallback: SoundSettings = { soundOn: true, musicOn: true, musicVol: 80, volume: 90, wavesOn: true, wavesVol: 40, mirrorVol: 90, autoPutAway: true };
  try {
    const raw = window.localStorage.getItem(SOUND_SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SoundSettings> & { balanceVersion?: unknown; weatherOn?: unknown; weatherVol?: unknown; clockExplicit?: unknown };
    const pct = (v: unknown, d: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : d;
    const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
    const rebalanced = typeof parsed.balanceVersion === "number" && parsed.balanceVersion >= SOUND_BALANCE_VERSION;
    return {
      soundOn: bool(parsed.soundOn, fallback.soundOn),
      musicOn: bool(parsed.musicOn, fallback.musicOn),
      musicVol: rebalanced ? pct(parsed.musicVol, fallback.musicVol) : fallback.musicVol,
      volume: pct(parsed.volume, fallback.volume),
      // Waves replace the old weather soundscape: a saved weather
      // on/off is respected, and waves start at their soft default.
      wavesOn: bool(parsed.wavesOn, bool(parsed.weatherOn, fallback.wavesOn)),
      wavesVol: pct(parsed.wavesVol, fallback.wavesVol),
      // Mirror loudness defaults to a decent, clearly audible 90;
      // older saved settings have no mirrorVol and get the default.
      mirrorVol: pct(parsed.mirrorVol, fallback.mirrorVol),
      autoPutAway: bool(parsed.autoPutAway, fallback.autoPutAway),
    };
  } catch {
    return fallback;
  }
}

// Marina Coast background sound is music + soft beach waves —
// no weather soundscape. The waves Selena picked loop mixed up
// with no gaps under the music, everywhere in the beach town.

const ICE_CREAM_MENU = [
  { id: "vanilla cone", label: "Vanilla cone", price: "$2.50" },
  { id: "chocolate cone", label: "Chocolate cone", price: "$2.50" },
  { id: "strawberry sundae", label: "Strawberry sundae", price: "$3.50" },
  { id: "mint chip cone", label: "Mint chip cone", price: "$3.00" },
] as const;

const SEASON_LABELS: Record<Player["season"], string> = {
  winter: "Winter",
  spring: "Spring",
  summer: "Summer",
  fall: "Fall",
};

const SECTION_LABELS: Record<Section, string> = {
  women: "Women's section",
  men: "Men's section",
  kids: "Kids' section",
};

export function App() {
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-2xl px-4 pb-10">
        {state.isPending && <p className="py-10 text-lg">Loading Marina Coast…</p>}
        {state.error && (
          <p className="py-10 text-lg" role="alert">
            Marina Coast couldn't load. Please try again in a moment.
          </p>
        )}
        {state.data &&
          (state.data.player && state.data.player.name.trim() && state.data.player.lookDescription.trim() && state.data.player.lookRepickDone ? (
            <Game
              player={state.data.player}
              wardrobe={state.data.wardrobe}
              cart={state.data.cart}
              children={state.data.children}
              pets={state.data.pets}
              completedQuestIds={state.data.completedQuestIds}
              learnedFacts={state.data.learnedFacts}
              discoveredRecipes={state.data.discoveredRecipes}
              seaCreatures={state.data.seaCreatures}
              shells={state.data.shells}
              nets={state.data.nets}
              breedingJournal={state.data.breedingJournal}
              seaShopStock={state.data.seaShopStock}
              ownedHouses={state.data.ownedHouses}
              childRequests={state.data.childRequests}
              smallQuests={state.data.smallQuests}
              notices={state.data.notices}
            />
          ) : (
            // New players pick a username and how their character
            // looks before entering town. A saved player who never
            // got that prompt (no look chosen yet) is taken through
            // it on next entry too — their progress, money, items,
            // and home are kept, never erased.
            <CharacterCreator
              existing={state.data.player}
              starterQuestDone={state.data.completedQuestIds.includes("starter-welcome")}
              repick={Boolean(state.data.player && state.data.player.name.trim() && state.data.player.lookDescription.trim() && !state.data.player.lookRepickDone)}
            />
          ))}
      </main>
    </div>
  );
}

/** Hairstyles and looks for everyone, men's hairstyles included
 *  (Selena, 2026-12-29: "let's put in male hairstyles for men"). */
const LOOK_OPTIONS_EVERYONE = [
  "long wavy hair and a warm smile",
  "short curly hair and bright eyes",
  "long straight hair in a ponytail",
  "a neat bob and freckles",
  "braided hair with beads",
  "short neat hair and a kind face",
  "long hair with soft curls at the ends",
  "hair in a bun with a bow",
  "curly hair worn big and proud",
  "shaved head and a bright smile",
];
const LOOK_OPTIONS_MEN = [
  "men's short fade haircut and a kind face",
  "men's buzz cut and a strong jaw",
  "men's short spiky hair on top, neat at the sides",
  "men's medium hair swept back",
  "men's long hair tied back in a man bun",
  "men's curly hair on top with short sides",
  "men's neat side-part haircut",
  "men's wavy medium-length hair",
  "men's dreadlocks tied back",
  "men's bald head with a neat beard",
  "men's short hair with a full beard",
  "men's shoulder-length straight hair",
];
const ALL_LOOK_OPTIONS = [...LOOK_OPTIONS_EVERYONE, ...LOOK_OPTIONS_MEN];

function CharacterCreator({ existing, starterQuestDone, repick }: { existing: Player | null; starterQuestDone: boolean; repick: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(existing?.name ?? "");
  const [nameError, setNameError] = useState("");
  const [bodyType, setBodyType] = useState<"slim" | "average" | "curvy" | "plus-size" | "muscular">(
    (existing?.bodyType as "slim" | "average" | "curvy" | "plus-size" | "muscular" | undefined) ?? "average",
  );
  const [season, setSeason] = useState<Player["season"]>(existing?.season ?? "winter");
  const [look, setLook] = useState(existing && ALL_LOOK_OPTIONS.includes(existing.lookDescription) ? existing.lookDescription : "long wavy hair and a warm smile");
  const [starterTop, setStarterTop] = useState("pink button-up shirt, soft and neat");
  const [starterBottom, setStarterBottom] = useState("blue jeans, comfy with deep pockets");
  const [starterShoes, setStarterShoes] = useState("white comfy flats, soft and cushioned");
  const [starterAccessory, setStarterAccessory] = useState(repick ? (existing?.wornAccessories.split(", ")[0] || "none") : "sparkly pink hair bow that catches the light");
  const starterItem = (label: string, type: string, category: "top" | "bottom" | "dress" | "shoes" | "outerwear" | "accessory") => {
    if (label.startsWith("sky blue ")) {
      return { color: "sky blue", name: label.slice("sky blue ".length), type, category };
    }
    const splitAt = label.indexOf(" ");
    return {
      color: splitAt > 0 ? label.slice(0, splitAt) : label,
      name: splitAt > 0 ? label.slice(splitAt + 1) : label,
      type,
      category,
    };
  };
  const create = useMutation({
    mutationFn: async () => await api.createCharacter({
      name: name.trim(), bodyType, season,
      lookDescription: look,
      starterItems: [
        starterItem(starterTop, starterTop.includes("dress") ? "dress" : starterTop.includes("suit") ? "suit" : "button-up shirt", starterTop.includes("dress") ? "dress" : starterTop.includes("suit") ? "outerwear" : "top"),
        ...(starterTop.includes("dress") ? [] : [starterItem(starterBottom, "jeans", "bottom" as const)]),
        starterItem(starterShoes, starterShoes.includes("heel") ? "round-toe heels" : starterShoes.includes("boot") ? "boots" : starterShoes.includes("dress shoes") ? "dress shoes" : "comfy flats", "shoes"),
        ...(starterAccessory === "none" ? [] : [starterItem(starterAccessory, starterAccessory.includes("brooch") ? "brooch" : "hair bow", "accessory" as const)]),
      ],
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    onError: () => setNameError(existing
      ? "Something went wrong saving your character. Your progress is safe — please try again."
      : "Something went wrong creating your character. Please try again."),
  });

  const repickLook = useMutation({
    mutationFn: async () => await api.repickLook({ bodyType, lookDescription: look, accessory: starterAccessory }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    onError: () => setNameError("Something went wrong saving your look. Your progress is safe — please try again."),
  });

  return (
    <div>
      <h1 className="font-display pt-8 text-4xl font-semibold">{repick ? "Pick how your character looks" : "Welcome to Marina Coast"}</h1>
      <p className="mt-2 text-lg font-medium">Created by Selena.</p>
      <p className="mt-3 text-lg leading-relaxed">
        {repick ? (
          <>
            One quick thing, then you continue right where you left off: choose how your
            character looks again — hairstyles for everyone, men's hairstyles included, and
            None if you don't want a bow or a brooch. Your username stays {existing?.name},
            and your progress, money, items, job, pets, and home are all kept, never erased.
          </>
        ) : existing ? (
          <>
            Before you go into town, pick your username and how your character looks — you never got
            asked before, so here it is now. Everything you have already earned and collected stays
            exactly as it is: your progress, your money, your items, your job, and your home are
            kept, never erased. {starterQuestDone
              ? "Choose your username, how you look, and your starter outfit, then head into town."
              : "The starter quest gives you $50 when you finish picking your character."}{" "}
            Everything in Marina Coast is open 24 hours, so you can play any time, day or night.
          </>
        ) : (
          <>
            A fancy, elegant beach town with the ocean around it — soft waves under the music all the
            time, Harbor Bay with its beach, pier, and Casting Dock, numbered Marina Bay beach houses
            around $30,000 to work toward, Harbor Bank with an ATM next to it, the Job Center for jobs, ID, and driver's licenses, and shops all over town. The starter quest gives you $50 as soon as you start, and everybody starts in a basic one-bedroom apartment. Choose your username, how you look, and
            your starter outfit. Everything in Marina Coast is open 24 hours, so late-night gamers
            can play any time. Everything here is buttons and words, made to be played by ear, by
            blind and sighted people alike.
          </>
        )}
      </p>
      <form
        className="mt-8 space-y-7"
        onSubmit={(event) => {
          event.preventDefault();
          if (repick) {
            setNameError("");
            repickLook.mutate();
            return;
          }
          if (!name.trim()) {
            setNameError("Choose a username first.");
            return;
          }
          setNameError("");
          create.mutate();
        }}
      >
        {!repick && (
        <div>
          <label htmlFor="char-name" className="text-lg font-medium">
            Choose your username — other players see it in the Friends tab
            {existing ? ". The name already on your save is filled in — keep it or change it" : ""}
          </label>
          <input
            {...FIELDS.createCharacter.name}
            id="char-name"
            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
          />
          {nameError && (
            <p role="alert" className="mt-2 text-base text-[var(--danger)]">
              {nameError}
            </p>
          )}
        </div>
        )}
        {nameError && repick && (
          <p role="alert" className="text-base text-[var(--danger)]">{nameError}</p>
        )}

        <fieldset>
          <legend className="text-lg font-medium">Body type — everything in Marina Coast fits everyone</legend>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ["slim", "Slim"],
                ["average", "Average"],
                ["curvy", "Curvy"],
                ["plus-size", "Plus-size"],
                ["muscular", "Muscular"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
              >
                <input
                  type="radio"
                  name="body-type"
                  className="sr-only"
                  value={value}
                  checked={bodyType === value}
                  onChange={() => setBodyType(value)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {!repick && (
        <fieldset>
          <legend className="text-lg font-medium">Pick the season — you can change it any time</legend>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(SEASON_LABELS) as Player["season"][]).map((value) => (
              <label
                key={value}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
              >
                <input
                  type="radio"
                  name="season"
                  className="sr-only"
                  value={value}
                  checked={season === value}
                  onChange={() => setSeason(value)}
                />
                {SEASON_LABELS[value]}
              </label>
            ))}
          </div>
        </fieldset>
        )}

        <div>
          <label htmlFor="char-look" className="text-lg font-medium">How do you look?</label>
          <select id="char-look" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg" value={look} onChange={(event) => setLook(event.target.value)}>
            <optgroup label="Hairstyles for everyone">
              {LOOK_OPTIONS_EVERYONE.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </optgroup>
            <optgroup label="Men's hairstyles">
              {LOOK_OPTIONS_MEN.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </optgroup>
          </select>
        </div>

        <fieldset>
          <legend className="text-lg font-medium">{repick ? "Bow or brooch — or none" : "Your starter outfit — it goes in your clothing closet, worn right away"}</legend>
          <div className="mt-3 space-y-4">
            {!repick && (<>
            <div>
              <label htmlFor="starter-top" className="text-base font-medium">Top or dress or suit</label>
              <select id="starter-top" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg" value={starterTop} onChange={(event) => setStarterTop(event.target.value)}>
                {["pink", "blue", "purple", "black", "white"].map((c) => <option key={c} value={`${c} button-up shirt, soft and neat`}>{c} button-up shirt</option>)}
                {["pink", "purple", "red", "sky blue", "black"].map((c) => <option key={c} value={`${c} dress, twirly and elegant`}>{c} dress</option>)}
                {["black", "brown", "navy", "gray", "tan"].map((c) => <option key={c} value={`${c} suit, sharp and elegant`}>{c} suit</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="starter-bottom" className="text-base font-medium">Jeans</label>
              <select id="starter-bottom" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg" value={starterBottom} onChange={(event) => setStarterBottom(event.target.value)}>
                {["pink", "blue", "purple", "black", "white"].map((c) => <option key={c} value={`${c} jeans, comfy with deep pockets`}>{c} jeans</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="starter-shoes" className="text-base font-medium">Shoes</label>
              <select id="starter-shoes" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg" value={starterShoes} onChange={(event) => setStarterShoes(event.target.value)}>
                {["red", "purple", "white", "nude", "black"].map((c) => <option key={`flats-${c}`} value={`${c} comfy flats, soft and cushioned`}>{c} comfy flats</option>)}
                {["red", "purple", "white", "nude", "black"].map((c) => <option key={`heels-${c}`} value={`${c} basic round-toe heels`}>{c} basic round-toe heels</option>)}
                {["white", "black", "brown", "navy", "gray", "tan"].map((c) => <option key={`boots-${c}`} value={`${c} boots, sturdy and polished`}>{c} boots</option>)}
                {["white", "black", "brown", "navy", "gray", "tan"].map((c) => <option key={`dress-${c}`} value={`${c} dress shoes, polished to a shine`}>{c} dress shoes</option>)}
              </select>
            </div>
            </>)}
            <div>
              <label htmlFor="starter-accessory" className="text-base font-medium">Bow or brooch, or none — no hair pins, brooches instead</label>
              <select id="starter-accessory" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg" value={starterAccessory} onChange={(event) => setStarterAccessory(event.target.value)}>
                <option value="none">none — no bow, no brooch, no pin</option>
                {["red", "pink", "blue", "purple", "white", "black"].map((c) => <option key={`bow-${c}`} value={`${c} hair bow, big and satiny`}>{c} hair bow</option>)}
                {["red", "pink", "blue", "purple", "white", "black"].map((c) => <option key={`sparkly-${c}`} value={`${c} sparkly hair bow that catches the light`}>sparkly {c} hair bow</option>)}
                <option value="sunset-orange butterfly brooch with wings edged in black">butterfly brooch — sunset-orange wings edged in black, like a monarch</option>
                <option value="sky-blue butterfly brooch with shimmering wings">butterfly brooch — sky-blue wings that shimmer, like a blue morpho</option>
                <option value="lavender butterfly brooch with silver dots">butterfly brooch — soft lavender wings with silver dots</option>
                <option value="white orchid brooch with a pink center">orchid brooch — white petals, pink center</option>
                <option value="pink orchid brooch with a golden center">orchid brooch — pink petals, golden center</option>
                <option value="purple orchid brooch with white speckles">orchid brooch — purple petals, white speckles</option>
                <option value="yellow orchid brooch with purple speckles">orchid brooch — yellow petals, purple speckles</option>
                <option value="magenta orchid brooch with a golden center">orchid brooch — magenta petals, golden center</option>
                <option value="pearly seashell brooch, smooth and shiny">seashell brooch — pearly, smooth, and shiny</option>
              </select>
            </div>
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={create.isPending || repickLook.isPending}
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-6 py-4 text-xl font-semibold text-[var(--on-accent)]"
        >
          {repick
            ? repickLook.isPending ? "Saving your look…" : "Save my look and continue"
            : create.isPending
              ? existing ? "Saving your character…" : "Moving in…"
              : existing ? "Save my character and enter Marina Coast" : "Move into Marina Coast"}
        </button>
      </form>
    </div>
  );
}

type Child = State["children"][number];
type Pet = State["pets"][number];

function Game({ player, wardrobe, cart, children, pets, completedQuestIds, learnedFacts, discoveredRecipes, seaCreatures, shells, nets, breedingJournal, seaShopStock, ownedHouses, childRequests, smallQuests, notices }: { player: Player; wardrobe: State["wardrobe"]; cart: State["cart"]; children: Child[]; pets: Pet[]; completedQuestIds: string[]; learnedFacts: State["learnedFacts"]; discoveredRecipes: State["discoveredRecipes"]; seaCreatures: State["seaCreatures"]; shells: State["shells"]; nets: State["nets"]; breedingJournal: State["breedingJournal"]; seaShopStock: State["seaShopStock"]; ownedHouses: State["ownedHouses"]; childRequests: State["childRequests"]; smallQuests: State["smallQuests"]; notices: string[] }) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const [view, setView] = useState<View>("home");
  const [section, setSection] = useState<Section>("women");
  // Sound settings, restored from this device's saved settings.
  // Default volume is HIGH (90): an earlier build defaulted low and
  // Selena could not hear the clock, the weather, or any effect at all.
  // Sounds still finish before announcements speak, so they don't
  // fight VoiceOver — and she can turn them down any time. The clock
  // and the weather each have their OWN loudness (clockVol /
  // weatherVol), separate from the master Sound volume.
  const [initialSettings] = useState<SoundSettings>(loadSoundSettings);
  const [soundOn, setSoundOn] = useState(initialSettings.soundOn);
  // Background music on/off (Settings tab): controls the general
  // Marina Coast rotation ("Cheery Monday", "George Street
  // Shuffle", and "Brightly Fancy") everywhere outside the pet shop — pet
  // shop and the café, the shop's own six-song rotation inside
  // the pet shop, and the café songs inside the café.
  const [musicOn, setMusicOn] = useState(initialSettings.musicOn);
  // Music loudness (Settings tab): its OWN level for all the music —
  // city, the pet shop, and café — separate from Sound volume, Clock
  // loudness, and Weather loudness, so she can tune music against
  // weather by ear. Default 80: clearly audible over the weather.
  const [musicVol, setMusicVol] = useState(initialSettings.musicVol);
  // The Settings tab: a screen over the game. Her place in the city
  // (view/currentPlace) is untouched while it's open, so opening
  // Settings inside the pet shop keeps her inside the pet shop.
  // Top tabs: Game, People, Phone, Settings. People and Phone are
  // Selena's 2026-12-28 ask — usernames with Add buttons, friend
  // request popups, and the Marina Coast 18 Pro phone everyone gets
  // automatically for texts, calls, and real voice chat.
  const [topTab, setTopTab] = useState<"help" | "game" | "map" | "quests" | "jobs" | "apartments" | "people" | "phone" | "chat" | "remodel" | "settings" | "mychildren">("game");
  const settingsOpen = topTab === "settings";
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const needsNoticeRef = useRef("");
  useEffect(() => {
    const msgs: string[] = [];
    if (player.hunger < 35) msgs.push("You are getting hungry. Eat a snack or cook something in your kitchen by the front door.");
    if (player.energy < 35) msgs.push("You are getting tired. Rest or sleep when you can.");
    if (player.hygiene < 35) msgs.push("You could use a wash. The bathroom is at home.");
    const key = msgs.join(" ");
    if (key && key !== needsNoticeRef.current) { needsNoticeRef.current = key; void playChime().then(() => say(key)); }
    if (!key) needsNoticeRef.current = "";
  }, [player.hunger, player.energy, player.hygiene]);
  const [volume, setVolume] = useState(initialSettings.volume);
  // The tick-tack clock is REMOVED (Selena, 2026-12-28: "take off
  // the clock") — no clock sound, no clock controls, no mentions.
  const clockTickText = "";
  const [wavesOn, setWavesOn] = useState(initialSettings.wavesOn);
  const [wavesVol, setWavesVol] = useState(initialSettings.wavesVol);
  const [mirrorVol, setMirrorVol] = useState(initialSettings.mirrorVol);
  const [autoPutAway, setAutoPutAway] = useState(initialSettings.autoPutAway);
  // The fireplace (luxury apartments only): lit or not.
  const [fireplaceLit, setFireplaceLitState] = useState(false);
  // The ice cream truck: not here, passing (call it within ~15
  // seconds), or stopped with its menu open.
  const [truckPhase, setTruckPhase] = useState<"none" | "passing" | "stopped">("none");
  const truckPhaseRef = useRef<"none" | "passing" | "stopped">("none");
  const truckTimer = useRef<number | undefined>(undefined);
  const setTruck = (phase: "none" | "passing" | "stopped") => {
    truckPhaseRef.current = phase;
    setTruckPhase(phase);
  };
  const truckPhaseNow = () => truckPhaseRef.current;
  // Travel state for the outside flow: where she is standing on the
  // street grid, and (for step-by-step walking) where she's headed.
  const [traveling, setTraveling] = useState(false);
  const [currentPlace, setCurrentPlace] = useState<NewPlaceKey | null>(null);
  const [streetPos, setStreetPos] = useState<StreetPos>({ x: 0, y: 0 });
  const [guideDest, setGuideDest] = useState<DestKey | null>(null);
  const [carBorrowed, setCarBorrowed] = useState(false);
  // True while a step's sound is playing; extra step presses are ignored
  // (via this ref, NOT by disabling buttons) so VoiceOver focus stays
  // exactly on the button she pressed.
  const steppingRef = useRef(false);
  // Log entries carry stable ids so prepending a new announcement
  // never recreates the existing list items in the DOM — VoiceOver
  // may be reading one of them when the next announcement lands.
  const logIdRef = useRef(1);
  const [log, setLog] = useState<{ id: number; text: string }[]>([
    {
      id: 0,
      text: `Welcome home, ${player.name}. It's ${SEASON_LABELS[player.season].toLowerCase()} in Marina Coast, the beach town — soft waves roll in under the music, all the time. Everything in Marina Coast is open 24 hours — shops, jobs, and services never close, so you can play any time, day or night, while the days still pass as usual. Your home is warmand Harbor Bay with the beach, the pier, and the Casting Dock is on the Map.${pets.filter((pt) => pt.illness || pt.shotsDue).map((pt) => ` Pet reminder: ${pt.healthText}`).join("")} ${player.apartmentDescription}`,
    },
  ]);
  const [live, setLive] = useState("");
  // New-update popup, decided on the FIRST render (not in an effect):
  // inserting this big section a moment after the page opens rebuilt
  // the accessibility tree under VoiceOver's finger and could freeze
  // it. Closing for now keeps it unseen; Recent new updates reopens.
  const [updateOpen, setUpdateOpen] = useState(() => {
    try {
      return window.localStorage.getItem("marina-coast-update-seen") !== UPDATE_VERSION;
    } catch {
      return true;
    }
  });
  const liveTimer = useRef<number | undefined>(undefined);
  // Assertive region, used ONLY for the talking mirror's verdict.
  // Why: a friend heard the mirror chime but never the verdict. The
  // verdict card was inserted into the page BEFORE the chime, and the
  // verdict itself went through the polite live region — on iOS
  // VoiceOver a polite announcement queued behind that DOM change
  // (and the button's own speech) can simply be dropped. The mirror
  // now chimes first, then announces assertively, then shows the
  // card, so the verdict is actually spoken.
  const [liveAssertive, setLiveAssertive] = useState("");
  const liveAssertiveTimer = useRef<number | undefined>(undefined);

  // Live audio status, read from the actual audio elements, so Selena
  // can check with VoiceOver whether sound is really playing — and see
  // a plain message when the browser is still blocking it.
  //
  // This snapshot is refreshed ONLY at moments Selena causes: on
  // arrival, and inside say() (every announcement follows one of her
  // actions). An earlier build re-read it on a 1.5-second interval,
  // which re-rendered the ENTIRE game tree forever — iOS VoiceOver
  // lost its place in the constantly rebuilt accessibility tree and
  // effectively stopped working altogether. The page must stay
  // completely still while she is just listening and navigating.
  const [audioStatus, setAudioStatus] = useState(() => getAudioStatus());
  const refreshAudioStatus = () => {
    // Only re-render when something actually changed. A fresh object
    // every time rebuilt the whole game tree on arrival (and on every
    // announcement), which can freeze VoiceOver right as the page
    // opens (Jess, 2026-12-30).
    setAudioStatus((prev) => {
      const next = getAudioStatus();
      return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
    });
  };

  const say = (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => {
    // The clock ducks to a whisper whenever an announcement fires, so
    // the tick-tack never suppresses VoiceOver speech. EXCEPT for
    // loudness changes: when Selena taps a quieter/louder button she
    // needs to hear the NEW loudness right away, and a 3-second duck
    // to a whisper masked the change completely — she reasonably
    // concluded the button did nothing. Volume announcements pass
    // noDuck so the new level is heard at its true loudness.
    if (!opts?.noDuck) {
      duckWalkLoop();
      duckWaves();
      duckFireplace();
      // Music does NOT duck under announcements any more (Selena,
      // Dec 2026: it kept going low then high then low). The music
      // holds one constant level, set by the Music loudness control
      // in Settings; only the clock, weather, fireplace, and walking
      // sounds still dip under speech.
    }
    const entry = { id: logIdRef.current, text };
    logIdRef.current += 1;
    setLog((prev) => [entry, ...prev].slice(0, 14));
    if (opts?.logOnly) {
      // Log only — used when the talking mirror speaks the verdict in
      // its own voice, so VoiceOver does not talk over the mirror.
    } else if (opts?.assertive) {
      // Talking-mirror verdicts: assertive, so VoiceOver speaks them
      // right after the chime instead of dropping them politely.
      window.clearTimeout(liveAssertiveTimer.current);
      setLiveAssertive("");
      liveAssertiveTimer.current = window.setTimeout(() => setLiveAssertive(text), 60);
    } else {
      // Re-set the live region a beat later so repeated lines still announce.
      window.clearTimeout(liveTimer.current);
      setLive("");
      liveTimer.current = window.setTimeout(() => setLive(text), 60);
    }
    // Announcements follow her actions, so this is the natural moment
    // to refresh the sound-status lines — no polling, no churn.
    refreshAudioStatus();
  };

  /**
   * THE sound-then-announce rule, used by every action in the game:
   * play the sound, wait until it has fully ENDED, wait one more short
   * beat of silence, and only then update the aria-live announcement.
   * The live region never changes while audio is playing, so VoiceOver
   * always gets a clean moment to speak.
   */
  const sayAfterSound = async (sound: Promise<void>, text: string) => {
    await sound;
    await delay(ANNOUNCE_GAP_MS);
    say(text);
  };

  // Announce the welcome (including the apartment description — for the
  // creator, her guaranteed luxury apartment) once, on arrival. This
  // sets ONLY the live region: the welcome is already the first log
  // entry, so it must not be re-added through say().
  const welcomedRef = useRef(false);
  useEffect(() => {
    if (welcomedRef.current) return;
    welcomedRef.current = true;
    // Short welcome only: the full welcome (apartment description and
    // all) stays readable in What's happening. A very long live
    // announcement 400ms after opening talked over VoiceOver while
    // the page was still settling and felt like a freeze.
    const text = updateOpen
      ? `Welcome home, ${player.name}. New updates are open at the top — read them, then tap Continue.`
      : `Welcome home, ${player.name}. Help and Settings are at the top, and the Front door button walks you outside.`;
    const t = window.setTimeout(() => {
      window.clearTimeout(liveTimer.current);
      setLive("");
      liveTimer.current = window.setTimeout(() => setLive(text), 60);
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One-time notices from the server (the $100 inconvenience gift).
  const noticesRef = useRef(false);
  useEffect(() => {
    if (noticesRef.current || notices.length === 0) return;
    noticesRef.current = true;
    const t = window.setTimeout(() => {
      say(notices.join(" "));
    }, 7000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notices]);

  // Apartments directory: tell the shared directory where this
  // player lives (write only when it changes, server-side).
  const otherKids = useChildPresence(children, say);
  const homeSyncKey = `${player.homeKind}|${player.houseNumber}|${player.apartmentTier}|${player.apartmentBedrooms}|${player.apartmentFloor}|${player.houseWallColor}|${player.houseFlooring}|${JSON.stringify(player.roomCustomizations)}`;
  useEffect(() => {
    const home = homeLabelFor(player);
    void api.syncMyHome({ deviceSecret: phoneDeviceSecret(), ...home }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeSyncKey]);

  // Browsers block audio until the first tap or key press. The first
  // interaction anywhere unlocks audio and reliably starts the clock.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("touchend", unlock);
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchend", unlock);
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Prime the mirror voice inside the first real tap, so iPhone lets
  // it speak later (after the chime) instead of silently dropping it.
  useEffect(() => {
    const prime = () => primeMirrorVoice();
    window.addEventListener("pointerdown", prime);
    window.addEventListener("touchend", prime);
    return () => {
      window.removeEventListener("pointerdown", prime);
      window.removeEventListener("touchend", prime);
    };
  }, []);

  const [updateAvailable, setUpdateAvailable] = useState(false);
  // While playing, quietly check whether a newer version was pushed.
  // /api/health touches no database, so this costs no storage quota.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as { version?: string };
        if (!stopped && data.version && data.version !== UPDATE_VERSION) {
          setUpdateAvailable((was) => {
            if (!was) {
              window.setTimeout(() => say("New update! Please refresh the page. After you refresh, the new updates will pop up so you can read them, then tap Continue."), 100);
            }
            return true;
          });
        }
      } catch {
        // Offline or waking up — check again later.
      }
    };
    const timer = window.setInterval(() => void check(), 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSoundEnabled(soundOn);
  }, [soundOn]);

  useEffect(() => {
    setBackgroundMusicEnabled(musicOn);
  }, [musicOn]);

  useEffect(() => {
    setMusicVolume(musicVol / 100);
  }, [musicVol]);

  useEffect(() => {
    setSoundVolume(volume / 100);
  }, [volume]);


  useEffect(() => {
    setWavesVolume(wavesVol / 100);
  }, [wavesVol]);

  useEffect(() => {
    setMirrorVolume(mirrorVol / 100);
  }, [mirrorVol]);

  // Save the sound settings on this device whenever they change, so
  // the loudness Selena chose is still set next time she plays.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        SOUND_SETTINGS_KEY,
        JSON.stringify({ soundOn, musicOn, musicVol, volume, wavesOn, wavesVol, mirrorVol, autoPutAway, balanceVersion: SOUND_BALANCE_VERSION }),
      );
    } catch {
      // Storage unavailable — settings just won't persist this time.
    }
  }, [soundOn, musicOn, musicVol, volume, wavesOn, wavesVol, mirrorVol, autoPutAway]);

  // One status refresh on arrival. After that, say() keeps the
  // snapshot current — there is deliberately NO polling interval
  // (see the note where the status state is declared).
  useEffect(() => {
    refreshAudioStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The big Test sound button: unlocks audio right inside the tap,
   *  then rings the full doorbell so Selena can verify with her own
   *  ears that sound works. The announcement waits until the chime
   *  has completely finished. */
  const testSound = async () => {
    unlockAudio();
    if (!soundOn) setSoundOn(true);
    await playDoorbell();
    await delay(ANNOUNCE_GAP_MS);
    say(
      "That was the test sound: your doorbell, Doorbell 7, the wired chime, played all the way through. If you heard it, sound is working. If you heard nothing, turn the Sound volume up, make sure Sound effects is on, and check your phone is not on silent.",
    );
  };

  useEffect(() => {
    setWavesEnabled(wavesOn);
  }, [wavesOn]);


  // The fireplace loop burns only while she's inside with it lit.
  useEffect(() => {
    setFireplaceLit(fireplaceLit && (view === "home" || view === "wardrobe" || view === "balcony"));
  }, [fireplaceLit, view]);

  const toggleFireplace = async () => {
    if (!fireplaceLit) {
      setFireplaceLitState(true);
      setFireplaceLit(true);
      await delay(1200);
      say("You light the fireplace. The kindling catches, a log settles with a soft pop, and now the fire is crackling warmly in the hearth — pops, snaps, and a low warm hush. The whole living room feels cozier. It will keep crackling while you're inside, and you can put it out any time with the Put out the fireplace button.");
    } else {
      setFireplaceLitState(false);
      setFireplaceLit(false);
      say("You put the fireplace out: the flames sink down, the last embers glow and fade, and the crackling stops. The grate is cool and safe, ready for next time.");
    }
  };

  // --- The ice cream truck -------------------------------------------------
  // Occasionally — decided only when she steps outside or arrives at
  // the park, never on a timer — the truck rolls past, SILENTLY (Selena
  // asked for the ice cream truck sound to be taken out, Dec 2026).
  // She's told clearly that the Call for the truck button is here for
  // about 15 seconds. One single timeout (not an interval) drives it
  // away if she doesn't call.
  const maybeIceCreamTruck = async (chance: number) => {
    if (truckPhaseNow() !== "none") return;
    if (Math.random() > chance) return;
    setTruck("passing");
    await delay(900);
    if (truckPhaseNow() !== "passing") return;
    say("The ice cream truck is rolling past, quiet as can be — no music, just the truck. If you want ice cream, tap the \"Call for the truck\" button — it's right under the What's happening list. You have about 15 seconds before the truck rolls on. If you miss it, don't worry: it comes around again another time.");
    window.clearTimeout(truckTimer.current);
    truckTimer.current = window.setTimeout(() => {
      if (truckPhaseNow() === "passing") {
        setTruck("none");
        say("The ice cream truck rolled on by and down the street. It'll come around again another time.");
      }
    }, 15000);
  };

  const callTruck = () => {
    window.clearTimeout(truckTimer.current);
    setTruck("stopped");
    say("You call out and wave — and the ice cream truck pulls over and stops right by you! The driver leans out with a smile. Pick your ice cream from the buttons below: vanilla cone, chocolate cone, strawberry sundae, or mint chip cone. Or wave the truck on if you change your mind.");
  };

  const buyIceCream = useMutation({
    mutationFn: async (flavor: (typeof ICE_CREAM_MENU)[number]["id"]) => await api.buyIceCream({ flavor }),
    onSuccess: (result) => {
      setTruck("none");
      say(result.narration);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });


  // The the pet shop music plays ONLY inside the pet shop, and the
  // café songs ("Gymnopedie No. 1", "Cool Vibes", and
  // "Vibing Over Venus" taking turns) play ONLY inside the café; the
  // general background music ("Cheery Monday", "George Street
  // Shuffle", and "Brightly Fancy" taking turns, clearly over the
  // quieter weather) plays
  // everywhere else. Entering the pet shop starts the shop songs and
  // pauses the general ones (in enterPlace, inside her tap);
  // leaving stops the shop songs and resumes the general ones (in
  // leaveToOutside). This is the safety net for any other path that
  // changes the screen, so the shop songs can never follow her out
  // and the general music always belongs outside the shop.
  useEffect(() => {
    if (!(view === "place" && currentPlace === "cuddly")) stopCuddlyMusic();
    if (!(view === "place" && currentPlace === "cafe")) stopCafeMusic();
  }, [view, currentPlace]);

  const inCart = cart.filter((c) => c.status === "cart");
  const onCounter = cart.filter((c) => c.status === "counter");
  const scanned = cart.filter((c) => c.status === "scanned");
  const paid = cart.filter((c) => c.status === "paid");
  const bagged = cart.filter((c) => c.status === "bagged");
  // Send a basket rows live in this player's own save beside the
  // cart, with their own status, so checkout never touches them
  // and no other player's basket can ever mix with yours.
  const basketItems = cart.filter(
    (c) => c.status === "gift-basket" || c.status === "gift-basket-paid",
  );
  const cartHasItems = inCart.length > 0;

  // --- Travel -------------------------------------------------------------
  // The flow Selena asked for: open the front door → you're on the
  // street with two travel buttons side by side. MAP opens only Auto
  // options — Auto Walk to each place, plus Auto Drive when a car is
  // borrowed. WALK STEP-BY-STEP, right next to Map, opens only
  // step-by-step options — the game guides you one step at a time; you
  // press Walk, hear the shoe sound, and only THEN does VoiceOver
  // announce the step. You can also just walk freely with the direction
  // buttons — the street is a real grid and places are physical
  // entrances you walk up to. Driving yourself stays in the car section.
  // Every sound finishes before its announcement.

  const enterPlace = (dest: PlaceKey) => {
    setGuideDest(null);
    setTraveling(false);
    // Quest progress: walking in completes any go-to-place quest for
    // this place, and the money is paid automatically (server-side).
    // The quest announcement follows the arrival announcement.
    const visitResult = api.recordVisit({ place: dest }).catch(() => null);
    const announceQuestPay = async () => {
      const result = await visitResult;
      if (result?.narration) {
        await playFanfare();
        await delay(ANNOUNCE_GAP_MS);
        say(result.narration);
        invalidate();
      }
    };
    // Doors: shops and places get the regular door recording — latch,
    // swing, close — and the announcement comes only after the door
    // sound has finished. The park has no door: just a step inside.
    const doorSound =
      dest === "park" || dest === "beach" || dest === "pier" || dest === "castingdock" || dest === "houses"
        ? playShortStep(player.shoeSound)
        : dest === "cafe" || dest === "bakery"
          ? (async () => { await playDoor(); await playShopBell(); })()
          : playDoor();
    if (dest !== "store" && dest !== "music") {
      setCurrentPlace(dest);
      setView("place");
      const details = PLACE_DETAILS[dest];
      if (dest === "cafe") {
        // The café music starts right inside this tap (iPhone only
        // lets a new audio element start from a gesture) and holds
        // one constant level. Starting the
        // piano also pauses the general background music, so the
        // two never play at once.
        startCafeMusic();
      } else if (dest === "cuddly") {
        // The shop music starts right inside this tap (iPhone only
        // lets a new audio element start from a gesture) and holds
        // one constant level. Starting the
        // shop songs also pauses the general background music, so
        // the two never play at once.
        startCuddlyMusic();
      } else {
        // Everywhere else the general background music keeps
        // playing at its constant level.
      }
      void sayAfterSound(
        doorSound,
        dest === "beach"
          ? `You walk onto the beach at Harbor Bay. Someone friendly automatically gives you a basket for collecting shells — plain shells, rare shells, and other cool shells. ${details.description}`
          : cartHasItems
            ? `You walk into ${PLACES[dest].label.replace(/^the /, "the ")}, your shopping cart rolling along beside you. ${details.description}`
            : `You walk into ${PLACES[dest].label}. ${details.description}`,
      ).then(async () => {
        await announceQuestPay();
        if (dest === "park") void maybeIceCreamTruck(0.4);
      });
      return;
    }
    // The clothing store and music shop keep the general background
    // music too, at its constant level.
    setView(dest);
    if (dest === "store") {
      void sayAfterSound(
        doorSound,
        cartHasItems
          ? "You walk into the clothing store, and your shopping cart rolls along beside you through the door. Where do you want to check out first — the kids' section, the women's section, or the men's section?"
          : "You walk into the clothing store. Soft music is playing and the racks are full. Where do you want to check out first — the kids' section, the women's section, or the men's section?",
      ).then(() => announceQuestPay());
    } else {
      void sayAfterSound(
        doorSound,
        cartHasItems
          ? "You walk into the music shop, your shopping cart rolling along beside you. Guitars, violins, drums, and more are waiting — everything is labeled with exactly what it is."
          : "You walk into the music shop. It smells like polished wood and brass. Guitars, violins, drums, and more are waiting to be browsed.",
      ).then(() => announceQuestPay());
    }
  };

  const goOutside = async () => {
    const sound = playKeyDoor();
    setStreetPos({ x: 0, y: 0 });
    setGuideDest(null);
    setView("outside");
    await sayAfterSound(
      sound,
      `You unlock your front door with your key, step outside, and pull the door closed behind you. The soft waves roll in under the music. You're standing on the street in front of your apartment building. Two travel buttons are side by side: Map, which opens Auto Walk only — Auto Walk to the shops, Auto Walk to the café, Auto Walk everywhere — and Walk step-by-step, right next to Map, which opens only step-by-step walking to each place. Or just walk with the direction buttons.`,
    );
    void maybeIceCreamTruck(0.3);
  };

  const goInside = async () => {
    const sound = playKeyDoor();
    setGuideDest(null);
    setView("home");
    await sayAfterSound(
      sound,
      cartHasItems
        ? `You open your front door with your key — your chosen key-in-the-door sound — and walk into your apartment, your shopping cart rolling along beside you.${clockTickText}`
        : `You open your front door with your key — your chosen key-in-the-door sound — and walk into your apartment. The tile floors are cool and clean under your feet.${clockTickText}`,
    );
  };

  const goInsideWithCard = async () => {
    setGuideDest(null);
    setView("home");
    // Key card: a beep at the reader first, THEN the door opens.
    await playBeep();
    await delay(ANNOUNCE_GAP_MS);
    await sayAfterSound(
      playDoor(),
      cartHasItems
        ? `Beep — your key card opens the front door, and you walk into your apartment, your shopping cart rolling along beside you.${clockTickText}`
        : `Beep — your key card opens the front door, and you walk into your apartment. The tile floors are cool and clean under your feet.${clockTickText}`,
    );
  };

  const leaveToOutside = async (fromLabel: string, at: StreetPos) => {
    // Leaving the pet shop or the café stops its music
    // before the door
    // sound and the general background music picks back up where it
    // left off, ducked to a whisper under the door and the
    // announcement (a no-op for the shop songs anywhere else).
    stopCuddlyMusic();
    stopCafeMusic();
    const sound = playDoor();
    setStreetPos(at);
    setGuideDest(null);
    setView("outside");
    await sayAfterSound(
      sound,
      `You leave ${fromLabel} and step back outside onto the street. ${describePos(at)} Map for Auto travel and Walk step-by-step are here whenever you want your next place.`,
    );
  };

  const openWardrobe = async () => {
    const sound = playShortStep(player.shoeSound);
    setView("wardrobe");
    await sayAfterSound(sound, "You step through your home in order: bedroom, then the talking mirror between the bedroom and the linen closet, then your closets. Everything you own is here, ready to wear.");
  };

  /** One physical step on the street grid. Sound first (short shoe
   *  clip), announcement only after it ends. Focus never moves: the
   *  direction buttons stay mounted and are never disabled mid-step. */
  const takeStep = async (dir: Dir, fromPos: StreetPos): Promise<StreetPos> => {
    const next: StreetPos = {
      x: fromPos.x + (dir === "east" ? 1 : dir === "west" ? -1 : 0),
      y: fromPos.y + (dir === "north" ? 1 : dir === "south" ? -1 : 0),
    };
    if (
      next.x < STREET_BOUNDS.minX || next.x > STREET_BOUNDS.maxX ||
      next.y < STREET_BOUNDS.minY || next.y > STREET_BOUNDS.maxY
    ) {
      say(`You'd walk ${dir}, but that's the edge of this part of Marina Coast — the street ends here. ${describePos(fromPos)}`);
      return fromPos;
    }
    const guide = guideDest ? PLACES[guideDest] : null;
    let text = `You walk ${dir} one block. ${describePos(next)}`;
    let arrived = false;
    if (guide && guideDest) {
      const left = stepsBetween(next, guide.pos);
      if (left === 0) {
        text += ` You've arrived at ${guide.label}! Its entrance is right here — use the "${guide.enterLabel}" button to go in.`;
        arrived = true;
      } else {
        const nextDir = nextStepDir(next, guide.pos);
        text += ` ${left} step${left === 1 ? "" : "s"} to go to ${guide.label}. Next, head ${nextDir ?? ""} — press Walk next step, or the Walk ${nextDir ?? ""} button.`;
      }
    } else {
      const near = (Object.keys(PLACES) as DestKey[]).find(
        (k) => stepsBetween(next, PLACES[k].pos) === 0,
      );
      if (near) text += ` Use the "${PLACES[near].enterLabel}" button to go in.`;
    }
    // Sound first: the FULL walking recording plays altogether —
    // never chopped into pieces — and the position (and everything
    // rendered from it) and the announcement update together ONLY
    // after the walking has ended and a beat of silence has passed.
    await playWalk(player.shoeSound, 1);
    await delay(ANNOUNCE_GAP_MS);
    setStreetPos(next);
    if (arrived) setGuideDest(null);
    say(text);
    return next;
  };

  const stepDirection = (dir: Dir) => {
    if (traveling || steppingRef.current) return;
    steppingRef.current = true;
    void takeStep(dir, streetPos).finally(() => {
      steppingRef.current = false;
    });
  };

  const walkNextStep = () => {
    if (!guideDest || traveling || steppingRef.current) return;
    const dir = nextStepDir(streetPos, PLACES[guideDest].pos);
    if (!dir) return;
    stepDirection(dir);
  };

  const startStepByStep = (dest: DestKey, fromPos: StreetPos = streetPos) => {
    if (stepsBetween(fromPos, PLACES[dest].pos) === 0) {
      say(`You're already standing in front of ${PLACES[dest].label}. Use the "${PLACES[dest].enterLabel}" button to go in.`);
      return;
    }
    setGuideDest(dest);
    const dir = nextStepDir(fromPos, PLACES[dest].pos);
    say(
      `Walking step by step to ${PLACES[dest].label}: ${stepsBetween(fromPos, PLACES[dest].pos)} steps in all — ${directionsText(fromPos, PLACES[dest].pos)}. First, head ${dir ?? ""}. Press the big "Walk next step" button, or Walk ${dir ?? ""}, and I'll tell you each step as you go.`,
    );
  };

  const autoWalkTo = async (dest: DestKey, fromPos: StreetPos = streetPos) => {
    if (traveling || steppingRef.current) return;
    const target = PLACES[dest].pos;
    if (stepsBetween(fromPos, target) === 0) {
      say(`Auto Walk: you're already standing in front of ${PLACES[dest].label}. Use the "${PLACES[dest].enterLabel}" button to go in.`);
      return;
    }
    setGuideDest(null);
    setTraveling(true);
    steppingRef.current = true;
    say(
      `Auto Walk: the map guides you and you walk automatically to ${PLACES[dest].label}. Listen to your ${player.wornShoes} on the sidewalk — one continuous walk, all together, no chopped-up pieces — I'll tell you as you arrive.`,
    );
    // The footsteps flow continuously for the WHOLE journey on their
    // own loop. Announcements duck the loop to a whisper (say() calls
    // duckWalkLoop), so VoiceOver is never covered; the loop stops
    // before the arrival announcement.
    startWalkLoop(player.shoeSound);
    const walkStartedAt = Date.now();
    let pos = fromPos;
    try {
      await delay(1200);
      while (stepsBetween(pos, target) > 0) {
        const dir = nextStepDir(pos, target);
        if (!dir) break;
        const next: StreetPos = {
          x: pos.x + (dir === "east" ? 1 : dir === "west" ? -1 : 0),
          y: pos.y + (dir === "north" ? 1 : dir === "south" ? -1 : 0),
        };
        pos = next;
        setStreetPos(next);
        const left = stepsBetween(next, target);
        if (left > 0) {
          say(`Auto Walk: you walk ${dir} one block. ${describePos(next)} ${left} step${left === 1 ? "" : "s"} to go.`);
          await delay(2100);
        }
      }
      // Auto Walk anywhere takes at least six seconds of walking
      // sounds in whatever shoes the character is wearing (Selena,
      // Dec 2026) — short hops keep walking until six seconds pass.
      const walkedMs = Date.now() - walkStartedAt;
      if (walkedMs < 6200) await delay(6200 - walkedMs);
      stopWalkLoop();
      await delay(ANNOUNCE_GAP_MS);
      say(
        `Auto Walk: you've arrived at ${PLACES[dest].label}! ${describePos(pos)} Use the "${PLACES[dest].enterLabel}" button to go in.`,
      );
    } finally {
      stopWalkLoop();
      steppingRef.current = false;
      setTraveling(false);
    }
  };

  // Map tab at the top (Selena, 2026-12-28): Auto Walk to every
  // shop/place from wherever she is — home, a place, or the street.
  const mapFromPos = (): StreetPos =>
    view === "place" && currentPlace ? PLACES[currentPlace].pos
    : view === "store" ? PLACES.store.pos
    : view === "music" ? PLACES.music.pos
    : view === "outside" ? streetPos
    : PLACES.home.pos;
  const mapAutoWalk = (dest: DestKey) => {
    const from = mapFromPos();
    setStreetPos(from);
    setView("outside");
    setTopTab("game");
    if (stepsBetween(from, PLACES[dest].pos) === 0) {
      say(`You're already at ${PLACES[dest].label}. Use the entrance button at the top of the street screen to go in.`);
      return;
    }
    void autoWalkTo(dest, from);
  };
  const mapStepByStep = (dest: DestKey) => {
    const from = mapFromPos();
    setStreetPos(from);
    setView("outside");
    setTopTab("game");
    startStepByStep(dest, from);
  };
  const mapEnter = (dest: DestKey) => {
    setTopTab("game");
    if (dest === "home") { setView("home"); say("You're home."); return; }
    setStreetPos(PLACES[dest].pos);
    enterPlace(dest as PlaceKey);
  };

  /** Quest Go button (Selena, 2026-12-29): tap Go to the bank and the
   *  game takes you there AND walks you in, so the quest completes
   *  and pays automatically on arrival. */
  const goToQuestPlace = async (place: string) => {
    setTopTab("game");
    if (place === "home") {
      setView("home");
      say("You're home. Your kitchen, closets, and talking mirror are here — finish the quest and the money is paid automatically.");
      return;
    }
    const dest = place as PlaceKey;
    const from = mapFromPos();
    setStreetPos(from);
    if ((view === "place" && currentPlace === dest) || (view === dest)) {
      say(`You're already at ${PLACES[dest].label}. Finish the quest here and the money is paid automatically.`);
      return;
    }
    if (stepsBetween(from, PLACES[dest].pos) === 0 && view === "outside") {
      enterPlace(dest);
      return;
    }
    setView("outside");
    await autoWalkTo(dest, from);
    enterPlace(dest);
  };

  const driveTo = async (dest: PlaceKey, mode: "self" | "auto") => {
    if (traveling) return;
    setGuideDest(null);
    setTraveling(true);
    try {
      const result = await api.drive({ mode });
      await sayAfterSound(
        playActivitySound(result.sound, player.shoeSound),
        `${result.narration} You park outside ${PLACES[dest].label} and head in.`,
      );
      setStreetPos(PLACES[dest].pos);
      invalidate();
      enterPlace(dest);
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally {
      setTraveling(false);
    }
  };

  const goBalcony = async () => {
    const sound = playSlideDoor();
    setView("balcony");
    await sayAfterSound(
      sound,
      `You slide the patio door open — it sits between your aquarium and your kitchen — and step out onto your balcony. The door stays open behind you.Stay out here as long as you like. When you're ready, use the button to go back inside and close the door.`,
    );
  };

  const leaveBalcony = async () => {
    const sound = playSlideDoor();
    setView("home");
    await sayAfterSound(
      sound,
      `You step back inside through the patio door, between the kitchen and the aquarium, and slide it closed behind you. The apartment is warm.${clockTickText}`,
    );
  };

  const changeSection = async (next: Section) => {
    if (next === section) return;
    setSection(next);
    if (cartHasItems) {
      await sayAfterSound(
        playCartRoll(),
        `You walk to the ${SECTION_LABELS[next].toLowerCase()}. Your shopping cart rolls along with you, wheels rumbling softly on the store floor.`,
      );
    } else {
      await sayAfterSound(
        playWalk(player.shoeSound, 1),
        `You walk to the ${SECTION_LABELS[next].toLowerCase()}. The racks here are freshly stocked.`,
      );
    }
  };

  const outfitParts = [player.wornDress ?? player.wornTop, player.wornDress ? null : player.wornBottom, player.wornShoes, player.wornAccessories || null].filter(
    (p): p is string => Boolean(p),
  );

  // Location heading at the very top, wherever she is — Apartment,
  // Go outside, the Mall, each place by name with its plain label —
  // with Settings right beside it.
  const locationTitle =
    view === "place" && currentPlace
      ? PLACE_DETAILS[currentPlace].heading
      : VIEW_TITLES[view];
  const [creditsOpen, setCreditsOpen] = useState(false);

  return (
    <div>
      <p role="status" aria-live="polite" className="sr-only">
        {live}
      </p>
      <p aria-live="assertive" aria-atomic="true" className="sr-only">
        {liveAssertive}
      </p>

      <header className="pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold">{locationTitle}</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            if (view === "home" || view === "balcony" || view === "wardrobe") {
              setTopTab("game");
              void goOutside();
            } else {
              setTopTab("map");
              say("You are already outside. Map tab. Pick Auto Walk to a shop or place, or Walk step-by-step.");
            }
          }}
          aria-label={view === "home" || view === "balcony" || view === "wardrobe" ? "Front door — walk outside, then pick a place on the Map" : "Front door — you are outside, open the Map to pick where to go"}
          className="mt-3 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]"
        >
          Front door — walk outside
          <span className="block text-sm font-normal opacity-90">Step outside, then pick a shop or place on the Map</span>
        </button>
        <nav aria-label="Help, Settings, Game, Map, Quests, Apartments, Friends, Phone, Public Chat, and Remodel Home tabs" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(
            [
              ["help", "Help — how to play", "Help tab — detailed help by category: getting around, home, shopping, jobs, friends, phone, gifts, beach, and money", "Help tab. Detailed help by category is here at the very top, beside Settings. Open a category — getting around, home and kitchen, shopping and checkout, jobs and quests, friends, phone and notifications, gifts and baskets, beach and pets, or money — and read exactly what to tap."],
              ["settings", "Settings", "Settings tab — background music, sound effects, and loudness", "Settings tab. Background music on or off is first, then music loudness, sound effects, the test sound, waves loudness, mirror loudness, and sound volume. Everything here is saved on this phone, and the Game tab takes you right back where you left off."],
              ["game", "Game", "Game tab — play Marina Coast", "Game tab. You're back in Marina Coast, right where you left off."],
              ["map", "Map — Auto Walk", "Map tab — Auto Walk to every shop and place in Marina Coast", "Map tab. Auto Walk to every shop and place in Marina Coast is here at the top, grouped by area. Tap Auto Walk to a place and the game walks you there, then use its entrance button to go in. Walk step-by-step is here too."],
              ["quests", "Quests — earn money", "Quests tab — starter quests and three small quests every day to earn money", "Quests tab. Starter quests and three small quests every day are here at the top with Phone and Map. Every quest has a Go button that takes you to the place — Go to the bank, Go to the bakery, Go to a specific store — and the money is paid automatically when you complete it."],
              ["apartments", "Apartments — Harbor Complex", "Apartments tab — Harbor Complex directory, invite players, knock on doors, send gifts", "Apartments tab. Harbor Complex — apartment complex, with everyone's home listed: apartment number first, username underneath. Invite players over from the top, knock or ring a doorbell, send gifts that wait by the front door, and do things together anywhere."],
              ["people", "Friends — all players", "Friends tab — every player in the game, with an Add button next to each username", "Friends tab. Every player in Marina Coast pops up here with their username and an Add button next to it. Tap Add and a chime and a friend request popup go to that player, and they can accept or decline. Voice chat is here too: turn your microphone on, pick Everyone or Friends only, and when another player has their mic on you hear each other for real."],
              ["phone", "Phone — texts & calls", "Phone tab — your Marina Coast 18 Pro phone for texts and calls", "Phone tab. Your Marina Coast 18 Pro phone — everyone gets one automatically. Text people, call them and hear their real voice, and use voice chat. The Friends tab lists every player with an Add button."],
              ["chat", "Public Chat — everyone", "Public Chat tab — everyone is automatically in, talk to all players", "Public Chat. Everyone is automatically in — no joining. Read what players are saying, type a message, and tap Send to talk to everyone. Public chat notifications can be turned on or off right there, and the microphone controls are there too."],
              ...(children.length > 0 ? [["mychildren", "My children — text them", "My children tab — text your children and they text back about their room and everything", "My children tab. Text your children here and they text back — about how they want their room decorated, food, clothes, places, feelings, and more."] as const] : []),
              ["remodel", "Remodel Home", "Remodel Home tab — paints, flooring, countertops, furniture, and room names all in one place", "Remodel Home tab. Everything for changing your home is here, not clumped in the living room: repaint walls, tear off flooring and put in new flooring, new countertops, move furniture room to room, rename Bedroom 1 and Bedroom 2, and turn a room into a nursery or another living room. Your garage or balcony storage is here too, and stored things can be resold."],
            ] as const
          ).map(([tab, label, ariaLabel, announcement]) => (
            <button
              key={tab}
              type="button"
              aria-pressed={topTab === tab}
              aria-label={ariaLabel}
              onClick={() => {
                setTopTab(tab);
                say(announcement);
              }}
              className={`min-h-14 rounded-xl border-2 px-3 py-3 text-lg leading-snug font-semibold ${topTab === tab ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : tab === "map" || tab === "quests" || tab === "apartments" || tab === "people" || tab === "phone" || tab === "chat" ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--surface)]"}`}
            >
              {label}
            </button>
          ))}
        </nav>
        {updateAvailable && (
          <div role="alert" className="mt-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4">
            <p className="text-lg font-semibold">New update! Refresh the page to get it.</p>
            <p className="mt-1 text-base">After you refresh, the new updates will pop up so you can read them, then tap Continue. Your saved progress stays.</p>
            <button type="button" onClick={() => window.location.reload()} aria-label="Refresh the page now to get the new update" className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
              Refresh page now
            </button>
          </div>
        )}
        {updateOpen && (
          <section role="dialog" aria-modal="false" aria-labelledby="update-heading" className="mt-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4">
            <h2 id="update-heading" className="font-display text-2xl font-semibold">New updates</h2>
            <p className="mt-1 text-base">Here is what is new in Marina Coast. Read it all, then tap Continue.</p>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-base leading-relaxed">
              {UPDATE_NOTES.slice(0, 6).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            {UPDATE_NOTES.length > 6 && (
              <details className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                <summary className="min-h-12 cursor-pointer text-lg font-semibold">
                  Read older updates
                </summary>
                <ul className="mt-2 list-disc space-y-2 pl-6 text-base leading-relaxed">
                  {UPDATE_NOTES.slice(6).map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </details>
            )}
            <button
              type="button"
              aria-label="Continue — I have read the new updates"
              onClick={() => {
                try { window.localStorage.setItem("marina-coast-update-seen", UPDATE_VERSION); } catch { /* storage unavailable */ }
                setUpdateOpen(false);
                say("New updates read. Continue playing — Quests at the top has Go buttons that take you to each place, and quest money pays automatically.");
              }}
              className="mt-4 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
            >
              Continue
            </button>
            <button
              type="button"
              aria-label="Close the new updates for now — reopen them any time with Recent new updates"
              onClick={() => {
                setUpdateOpen(false);
                say("New updates closed for now. Tap Recent new updates at the top any time to read them again.");
              }}
              className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg font-medium"
            >
              Close for now
            </button>
          </section>
        )}
        <button
          type="button"
          aria-label="Recent new updates — read what is new in Marina Coast"
          aria-expanded={updateOpen}
          onClick={() => {
            setUpdateOpen((open) => !open);
            say(updateOpen ? "Recent new updates closed." : "Recent new updates open, right here at the top. Read them, then tap Continue.");
          }}
          className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
        >
          Recent new updates
        </button>
        <p className="mt-2 text-base font-medium">
          Front door walks you outside, then Map has Auto Walk to every shop and place. Quests has starter quests and three small quests every day. Friends lists every player with an Add button. Phone is for texts and calls. Public Chat has everyone in it automatically. Remodel Home has paints, flooring, countertops, furniture, and room names.
        </p>
        <p className="mt-2 text-base text-[var(--dim)]">
          {player.name}{player.isCreator ? " · Creator badge" : ""}{player.lookDescription ? ` — ${player.lookDescription}` : ""} · {SEASON_LABELS[player.season]} · Money: {money(player.moneyCents)}
        </p>
        {/* character stats hidden: chime + plain notices instead */}
        <p className="mt-3 text-base">
          You're wearing: {outfitParts.join(", ")}. Your {player.wornShoes} make your walking sound.
        </p>
      </header>

      <SocialAnnouncer
        area={view === "place" && currentPlace ? currentPlace : view === "home" || view === "wardrobe" || view === "balcony" ? "home" : view}
        areaLabel={view === "place" && currentPlace ? PLACE_DETAILS[currentPlace].heading : view === "home" || view === "wardrobe" || view === "balcony" ? "at home" : VIEW_TITLES[view]}
        say={say}
      />
      {(topTab !== "game" || view === "place" || view === "store" || view === "music" || view === "wardrobe") && (
        <button type="button" className="mt-3 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-semibold"
          aria-label="Back — back to the game, never closes the website"
          onClick={() => { if (topTab !== "game") { setTopTab("game"); say("Back to the game, right where you left off."); } else { setTopTab("map"); say("Back outside. Map tab — pick where to go next."); } }}>
          Back — back to the game
        </button>
      )}
      {topTab === "mychildren" && <MyChildrenTab children={children} say={say} invalidate={invalidate} />}
      {topTab === "phone" && (<><FindMyChild children={children} others={otherKids} say={say} onGoHome={() => { setTopTab("game"); setView("home"); }} onGoPlace={(placeKey) => { setTopTab("game"); void autoWalkTo(placeKey as DestKey); }} /><TalkToKids children={children} say={say} invalidate={invalidate} /><DeliveryApp say={say} invalidate={invalidate} /><JobsApp say={say} invalidate={invalidate}><JobsPanel player={player} say={say} invalidate={invalidate} heading="Jobs app — all jobs in Marina Coast" /></JobsApp></>)}
      <PhoneSystem
        say={say}
        playerName={player.name}
        activeTab={topTab === "people" || topTab === "phone" || topTab === "chat" ? topTab : null}
        onOpenTab={(tab) => setTopTab(tab)}
      />

      {topTab === "help" ? (
        <section aria-labelledby="help-heading" className="mt-6">
          <h2 id="help-heading" className="font-display text-2xl font-semibold">Help — how to play Marina Coast</h2>
          <p className="mt-1 text-base leading-relaxed">Open a category below and read exactly what to tap. Help and Settings are always at the very top. The Game tab takes you right back where you left off — opening Help never moves you in the beach town.</p>
          {[
            ["Getting around — front door, Map, Auto Walk", "Front door — walk outside is at the top of the Game tab. Then open Map — Auto Walk: every shop and place is grouped by area, with its plain label underneath, like Supreme Reads, bookstore. Tap Auto Walk to a place and the game walks you there with shoe sounds, then tap its entrance button to go in. Walk step-by-step is beside each Auto Walk if you want to walk it yourself. Everything is open 24 hours. Back buttons at the top of tabs never close the website."],
            ["Home and kitchen — rooms, cooking, groceries", "Kitchen: Walk to kitchen first, then only categories — Fridge, Pantry, Cabinets, Counter, Stove, Table, Recipes. Recipes are step by step in Breakfast (cereal is in Breakfast), Lunch, Dinner all cuisines, Desserts, and Snacks; plates go on your two-chair dining table, then Walk to table and eat. Guests ask for something specific from what you actually have, plates for guests and kids go on the table automatically, and there is no Serve button. Garage options only show when you click Garage. The tank is public on the Map: Go to tank — public tank, shared by everyone. Talk to your child is at the top of Your children and in your Phone beside Find my child; kids age one year every real week. If you have children, the My children tab at the top lets you text them and they text back about their room and everything; kids running at home make little running-feet sounds. Creative cooking: counter ingredients have Put in pot and Put in pan, joining what is already cooking, as many as you want with no limit. Built-in recipes have Start cooking beside each one and Order ingredients when something is missing. Fresh and Go has a herb section and a search box — amount and Add to cart right beside each result. Eating sounds match the food: crunchy crunches, soup sips, drinks gulp. At home, rooms are in order: living room, bedroom, linen closet, bathroom, patio or balcony door, then kitchen. The talking mirror is between the closet and bedroom: Ask the mirror and it judges exactly what you are wearing. Groceries come home to your kitchen after checkout: tap Place beside each one and choose pantry, kitchen cabinets, fridge, or counter. Tap a stored ingredient to bring it to the counter, then cook at the stove — mix ingredients freely, or tap Don't know what to cook? beside the stove for step-by-step recipes. Remodel Home, at the top, has paints, flooring, countertops, cabinets, room names, adding, removing, and expanding rooms, and moving furniture."],
            ["Shopping and checkout — stores, cart, baskets", "In every store, Checkout is at the top, right under Leave and the store name. Tap Checkout and scanning is automatic — listen to the beeps — then Pay. After you pay, Bag everything and take it home sends groceries to your kitchen. At Fresh and Go, Previous aisle and Next aisle move between aisles, every item in the aisle is listed, tap an item to open it, choose how many with One fewer and One more, then Add to cart. Send a basket is at the top of every store: pick the player first, put anything in the basket, then Pay and send — it goes to their mailbox by their front door."],
            ["Jobs and quests — earning money", "Quests — earn money is at the top: starter quests plus three small quests every day, each with a Go button that Auto Walks you there and walks you in. Quest money pays automatically — there is no Claim button. Job Center — all jobs is at the top too: tap Apply and the job is yours, then its button says Clock in. Clock in at your workplace to work a shift and earn. At the bakery, clocking in hides the customer Grab a tray option, Close shop stops new customers while you prep, Open shop lets them in, and End shift at the top of the counter pays you and finishes."],
            ["Friends, phone, Public Chat, and notifications", "Friends — all players lists every player with Add, Text, and Call beside their username. Phone — texts and calls is your Marina Coast 18 Pro: everyone gets one automatically. Public Chat — everyone has everybody in it automatically, no joining; the message box, Send, tag buttons, and Read back are together at the top. For real phone notifications in real time: add Marina Coast to your home screen (Safari, Share, Add to Home Screen), open it from your home screen, then Settings at the top, Turn on real phone notifications, and allow them. Texts, calls, knocks, invites, and gifts then buzz your actual phone even with the game closed. Your phone picks the sound — a web game cannot choose a custom ringtone."],
            ["Apartments, visiting, gifts, and mailbox", "Apartments — Harbor Complex lists every apartment and house with who lives there. Tap a home for Knock, Ring the doorbell, Invite, and Send a basket to that player. The resident can Open door or say Not now; accepting an invite tells you where to come. Together activities work anywhere: amenities, beach, eating together, going places together. When another player is in the same area, a chime tells you. Gifts wait in the mailbox by your front door: You have mail, Check mailbox hears who sent it and what is inside, then Collect gift."],
            ["Beach, pier, nets, aquarium, and pets", "Harbor Bay beach: walk endlessly, Auto Walk anywhere after stopping, and a shell basket comes with you automatically — keep shells or sell them by rarity. Buy small, medium, and large nets at Fresh and Go; bought nets auto-equip. Leave a net at the pier or Casting Dock, come back, and hear your catches. Sea Shop — sea creature shop buys your catches and sells creatures for your tank or cooking. At home, your aquarium has Care for all, Breed all, and a journal. The pet shop has regular pets and supplies with normal cart and checkout; name your pet there."],
            ["Money, bank, houses, and settings", "Your money is shown at the top of the Game tab. Harbor Bank and the ATM handle cards and house loans; houses in Marina Bay are bought later — everybody starts in a basic one-bedroom apartment. Settings, at the very top beside Help, has background music on or off first, then music loudness, sound effects, waves loudness, mirror loudness, sound volume, and real phone notifications. Every Settings choice is saved on this phone. Recent new updates, at the top, reopens the list of what is new any time."],
          ].map(([title, body]) => (
            <details key={title} className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <summary className="min-h-12 cursor-pointer text-lg font-semibold">{title}</summary>
              <p className="mt-2 text-base leading-relaxed">{body}</p>
            </details>
          ))}
        </section>
      ) : settingsOpen ? (
        <section aria-labelledby="settings-heading" className="mt-6">
          <h2 id="settings-heading" className="font-display text-2xl font-semibold">Settings</h2>
          <p className="mt-1 text-base leading-relaxed">
            Background music first, then sound effects and loudness. Every choice here is saved on this
            phone. The Game tab above takes you right back to where you left off — opening Settings
            never moves you in the beach town.
          </p>
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-lg">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={musicOn}
            aria-label="Background music"
            onChange={(event) => {
              setMusicOn(event.target.checked);
              // Apply RIGHT NOW, inside this tap, so the music
              // stops or resumes in the same moment.
              setBackgroundMusicEnabled(event.target.checked);
              say(
                event.target.checked
                  ? "Background music on. Eight songs take turns around Marina Coast — Cheery Monday, George Street Shuffle, Brightly Fancy, Chee Zee Beach, Feelin Good, Dreamy Flashback, Water Lily, and Frozen Star — playing clearly over the soft waves at home, on the street, and in places around the beach town, and holding one constant level. Inside the pet shop, its own ten songs take over instead, including Beach Party, Hep Cats, and Teddy Bear Waltz. Inside the café, its own three songs take over instead — Gymnopedie No. 1 on solo piano, Cool Vibes, the slow jazz trio, and Vibing Over Venus, the jazzy lounge one. Wherever you are now, the music has already started again."
                  : "Background music off. All the background music has stopped right away — around Marina Coast, inside the pet shop, and inside the café. Sound effects and the waves are unchanged, and your choice is saved on this phone.",
              );
            }}
          />
          Background music on — around Marina Coast, inside the pet shop, and in the café
        </label>
        <p className="text-sm text-[var(--dim)]">
          This switch controls the game's background music: "Cheery Monday," "George Street Shuffle,"
          "Brightly Fancy," "Chee Zee Beach," "Feelin Good," "Dreamy Flashback," "Water Lily," and
          "Frozen Star" taking turns clearly over the soft waves — at home, on the street, and in
          places around the beach town — the ten-song rotation inside the pet shop, which takes
          over while you're in the shop, and the three café songs — "Gymnopedie No. 1," "Cool
          Vibes," and "Vibing Over Venus" — inside the café, which take over while you're there. It holds one constant level, takes effect
          immediately, and your choice is saved on this phone.
        </p>
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-lg">
          <input type="checkbox" className="h-6 w-6" checked={autoPutAway} aria-label="Automatically put groceries and pharmacy things away"
            onChange={(e)=>{setAutoPutAway(e.target.checked); say(e.target.checked?"Automatic put-away on. When you pay and bag your shopping, groceries and pharmacy things go where they belong — pantry, fridge, freezer, bathroom, or the medicine cabinet next to the bathroom door — and the game tells you, like 5 packets of wipes in the bathroom.":"Automatic put-away off. Groceries will wait in your kitchen for you to place yourself with the Place buttons.");}} />
          Automatically put groceries and pharmacy things away — and tell me where they went
        </label>
        <p className="text-sm text-[var(--dim)]">Meats go in the freezer, bacon and sausage in the fridge, medicines in the medicine cabinet next to the bathroom door, wipes in the bathroom. Saved on this phone.</p>
        <div className="mt-2">
          <p className="text-lg">Music loudness: {musicVol} percent</p>
          <div className="mt-2 flex gap-4">
            {/* Slider she asked for by name ("like a slider situation
                with your finger up and down"): a native range input
                is an adjustable control for VoiceOver — focus it,
                then swipe UP for louder and DOWN for quieter, and
                VoiceOver announces the percent itself (so no say()
                here: an announcement would duck the music and talk
                over the value). Dragging the thumb with a finger
                works too. The gain changes immediately in the same
                gesture; step=10 keeps re-renders to one per step,
                exactly like the stepper buttons beside it, which
                stay as backup. */}
            <input
              type="range"
              className="loudness-slider"
              min={0}
              max={100}
              step={5}
              value={musicVol}
              aria-label="Music loudness slider"
              aria-orientation="vertical"
              aria-valuetext={`${musicVol} percent`}
              onChange={(event) => {
                const next = Number(event.target.value);
                setMusicVol(next);
                setMusicVolume(next / 100);
              }}
            />
            <div className="flex flex-1 flex-col gap-3">
            <button
              type="button"
              aria-label="Music quieter"
              onClick={() => {
                const next = Math.max(0, musicVol - 10);
                setMusicVol(next);
                // Apply RIGHT NOW, inside this tap, through the
                // WebAudio gain — and noDuck, so the announcement
                // does not mask the new loudness she is listening
                // for (same rule as the other loudness steppers).
                setMusicVolume(next / 100);
                say(
                  next === musicVol
                    ? `Music loudness is already at ${musicVol} percent — that is the quietest it goes.`
                    : `Music loudness: ${next} percent. Listen — the music is quieter now.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              − Music quieter
            </button>
            <button
              type="button"
              aria-label="Music louder"
              onClick={() => {
                const next = Math.min(100, musicVol + 10);
                setMusicVol(next);
                setMusicVolume(next / 100);
                say(
                  next === musicVol
                    ? `Music loudness is already at ${musicVol} percent — that is the loudest it goes.`
                    : `Music loudness: ${next} percent. Listen — the music is louder now.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              + Music louder
            </button>
            </div>
          </div>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Slide the Music loudness slider up for louder and down for quieter — with VoiceOver,
            focus the slider and swipe up or down, and it tells you the percent. Or use the Music
            quieter and Music louder buttons. Each slider step changes all the music by 5 percent,
            each button tap by 10 percent: the
            songs around Marina Coast, the music inside the pet shop, and the café songs. This
            is only for the music — the waves and sound effects keep their own
            loudness below, and your choice is saved on this phone. The music holds one constant level.
          </p>
        </div>
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-lg">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={soundOn}
            onChange={(event) => setSoundOn(event.target.checked)}
          />
          Sound effects on
        </label>
        <button
          type="button"
          onClick={() => void testSound()}
          className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
        >
          <span className="block text-xl font-semibold">Test sound — ring the doorbell</span>
          <span className="block text-sm opacity-90">
            Tap this to check sound on your phone: it plays your doorbell chime all the way through
          </span>
        </button>
        {/* Plain text, NOT role="status": this line's wording changes
            as sounds start and stop, and a live region here made
            VoiceOver announce it spontaneously over her browsing.
            The game has exactly ONE live region — the sr-only
            announcer at the top — and only say() speaks through it. */}
        <p className="mt-2 text-base">
          Sound status:{" "}
          {!soundOn
            ? "sound effects are switched off — turn Sound effects on above."
            : !audioStatus.unlocked
              ? "not started yet. Your phone only allows sound after a tap — tap the Test sound button and it will start."
              : audioStatus.effectPlaying
                ? "working — a sound is playing right now."
                : "working and unlocked — sounds will play out loud."}
        </p>
        <p className="mt-3 text-base">
          Marina Coast is a beach town: the background is music plus soft beach waves — the wave
          recordings you picked, mixed up so they never repeat in a pattern, with no gaps. No weather
          soundscape.
        </p>
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-lg">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={wavesOn}
            aria-label="Beach waves"
            onChange={(event) => {
              setWavesOn(event.target.checked);
              setWavesEnabled(event.target.checked);
              say(
                event.target.checked
                  ? "Beach waves on. Your picked soft waves loop all the time under the music, mixed up with no gaps, outside and in."
                  : "Beach waves off. The waves have stopped. The music and sound effects are unchanged.",
              );
            }}
          />
          Beach waves on — soft waves under the music, all the time
        </label>
        <p className="text-sm text-[var(--dim)]">
          Waves right now:{" "}
          {audioStatus.wavesPlaying
            ? "playing — soft waves looping under the music, mixed up with no gaps. They duck to a whisper under announcements so they never cover VoiceOver."
            : wavesOn
              ? "switched on, but not playing yet — they start with your next tap."
              : "off."}
        </p>
        <div className="mt-2">
          <p className="text-lg">Waves loudness: {wavesVol} percent</p>
          <div className="mt-2 flex gap-4">
            <input
              type="range"
              className="loudness-slider"
              min={0}
              max={100}
              step={5}
              value={wavesVol}
              aria-label="Waves loudness slider"
              aria-orientation="vertical"
              aria-valuetext={`${wavesVol} percent`}
              onChange={(event) => {
                const next = Number(event.target.value);
                setWavesVol(next);
                setWavesVolume(next / 100);
              }}
            />
            <div className="flex flex-1 flex-col gap-3">
            <button
              type="button"
              aria-label="Waves quieter"
              onClick={() => {
                const next = Math.max(0, wavesVol - 10);
                setWavesVol(next);
                setWavesVolume(next / 100);
                say(
                  next === wavesVol
                    ? `Waves loudness is already at ${wavesVol} percent — that is the quietest it goes.`
                    : `Waves loudness: ${next} percent. Listen — the waves are quieter now.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              − Waves quieter
            </button>
            <button
              type="button"
              aria-label="Waves louder"
              onClick={() => {
                const next = Math.min(100, wavesVol + 10);
                setWavesVol(next);
                setWavesVolume(next / 100);
                say(
                  next === wavesVol
                    ? `Waves loudness is already at ${wavesVol} percent — that is the loudest it goes.`
                    : `Waves loudness: ${next} percent. Listen — the waves are louder now.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              + Waves louder
            </button>
            </div>
          </div>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Slide the Waves loudness slider up for louder and down for quieter — with VoiceOver,
            focus the slider and swipe up or down, and it tells you the percent. Or use the Waves
            quieter and Waves louder buttons. Each slider step changes the waves by 5
            percent, each button tap by 10 percent.
            This is only for the beach waves — it changes nothing else, and your choice is
            saved on this phone.
          </p>
        </div>
        <div className="mt-3">
          <p className="text-lg">Mirror loudness: {mirrorVol} percent</p>
          <div className="mt-2 flex gap-4">
            <input
              type="range"
              className="loudness-slider"
              min={0}
              max={100}
              step={5}
              value={mirrorVol}
              aria-label="Mirror loudness slider"
              aria-orientation="vertical"
              aria-valuetext={`${mirrorVol} percent`}
              onChange={(event) => {
                const next = Number(event.target.value);
                setMirrorVol(next);
                setMirrorVolume(next / 100);
              }}
            />
            <div className="flex flex-1 flex-col gap-3">
            <button
              type="button"
              aria-label="Mirror quieter"
              onClick={() => {
                const next = Math.max(0, mirrorVol - 10);
                setMirrorVol(next);
                setMirrorVolume(next / 100);
                say(
                  next === mirrorVol
                    ? `Mirror loudness is already at ${mirrorVol} percent — that is the quietest it goes.`
                    : `Mirror loudness: ${next} percent.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              − Mirror quieter
            </button>
            <button
              type="button"
              aria-label="Mirror louder"
              onClick={() => {
                const next = Math.min(100, mirrorVol + 10);
                setMirrorVol(next);
                setMirrorVolume(next / 100);
                say(
                  next === mirrorVol
                    ? `Mirror loudness is already at ${mirrorVol} percent — that is the loudest it goes.`
                    : `Mirror loudness: ${next} percent.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              + Mirror louder
            </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Hear the talking mirror"
            onClick={async () => {
              unlockAudio();
              primeMirrorVoice();
              await playMirrorVoice();
              await delay(ANNOUNCE_GAP_MS);
              const spoken = `That was Princess Voice 5, the mirror voice you picked, at ${mirrorVol} percent — just a sample here in Settings. Ask the mirror at home and it judges exactly what you are wearing, nothing else.`;
              say(spoken, { assertive: true });
            }}
            className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
          >
            Hear the talking mirror
          </button>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Slide the Mirror loudness slider up for louder and down for quieter — with VoiceOver,
            focus the slider and swipe up or down, and it tells you the percent. Or use the Mirror
            quieter and Mirror louder buttons. Each slider step changes the talking mirror by 5
            percent, each button tap by 10 percent. Tap Hear the talking mirror to check it.
            This is only for the talking mirror — it changes nothing else, and your choice is
            saved on this phone.
          </p>
        </div>
        <div className="mt-3">
          <p className="text-lg">Sound volume: {volume} percent</p>
          <div className="mt-2 flex gap-3">
            <button
              type="button"
              aria-label="Sound volume quieter"
              onClick={() => {
                const next = Math.max(0, volume - 10);
                setVolume(next);
                setSoundVolume(next / 100);
                say(
                  next === volume
                    ? `Sound volume is already at ${volume} percent — that is the quietest it goes.`
                    : `Sound volume: ${next} percent.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              − Sound quieter
            </button>
            <button
              type="button"
              aria-label="Sound volume louder"
              onClick={() => {
                const next = Math.min(100, volume + 10);
                setVolume(next);
                setSoundVolume(next / 100);
                say(
                  next === volume
                    ? `Sound volume is already at ${volume} percent — that is the loudest it goes.`
                    : `Sound volume: ${next} percent.`,
                  { noDuck: true },
                );
              }}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              + Sound louder
            </button>
          </div>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Use the Sound quieter and Sound louder buttons — each tap changes sound effects, the
            background music around Marina Coast, the music at the pet shop, and the café
            songs by 10 percent,
            and your choice is saved on this phone. Sounds play one at a time and always finish before
            announcements speak, so they don't fight VoiceOver.
          </p>
        </div>
                <NotificationsPanel say={say} />
        </section>
      ) : topTab === "map" ? (
        <section aria-labelledby="map-tab-heading" className="mt-6">
          <h2 id="map-tab-heading" className="font-display text-2xl font-semibold">Map — Auto Walk</h2>
          <p className="mt-1 text-base leading-relaxed">
            Every shop and place in Marina Coast, grouped by area. Tap Auto Walk to a place and
            the game walks you there — at least six seconds of walking in your shoes — then tap
            its entrance button to go in. Everything is open 24 hours.
          </p>
          {MAP_GROUPS.map((group) => (
            <div key={group.title} className="mt-6">
              <h3 className="font-display text-xl font-semibold">{group.title}</h3>
              <div className="mt-3 space-y-3">
                {group.keys.map((key) => {
                  const place = PLACES[key];
                  const here = stepsBetween(mapFromPos(), place.pos) === 0 && view !== "home";
                  return (
                    <div key={key} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                      <p className="text-lg font-medium capitalize">{place.label}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {here ? (
                          <button type="button" onClick={() => mapEnter(key)}
                            aria-label={`${place.enterLabel} — you are already here`}
                            className="min-h-12 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-semibold text-[var(--on-accent)]">
                            {place.enterLabel}
                          </button>
                        ) : (
                          <>
                            <button type="button" disabled={traveling} onClick={() => mapAutoWalk(key)}
                              aria-label={`Auto Walk to ${place.label}`}
                              className="min-h-12 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-semibold text-[var(--on-accent)]">
                              Auto Walk to {place.label}
                            </button>
                            <button type="button" disabled={traveling} onClick={() => mapStepByStep(key)}
                              aria-label={`Walk step by step to ${place.label}`}
                              className="min-h-12 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                              Walk step-by-step
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ) : topTab === "apartments" ? (
        <SocialApartmentsPanel
          player={player}
          wardrobe={wardrobe}
          cart={cart}
          say={say}
          invalidate={invalidate}
          onGoPlace={() => setTopTab("map")}
        />
      ) : topTab === "jobs" ? (
        <section aria-labelledby="jobs-tab-heading" className="mt-6">
          <h2 id="jobs-tab-heading" className="font-display text-2xl font-semibold">Job Center — job center</h2>
          <p className="mt-1 text-base leading-relaxed">
            Every job in Marina Coast, right here beside Quests. Tap Apply and the job is
            yours — then Clock in to work shifts and earn. Your ID card and driver's license
            are at the Job Center building on the Map.
          </p>
          <div className="mt-4">
            <JobsPanel player={player} say={say} invalidate={invalidate} heading="All jobs in Marina Coast" />
          </div>
        </section>
      ) : topTab === "quests" ? (
        <QuestsPanel player={player} wardrobe={wardrobe} completedQuestIds={completedQuestIds} smallQuests={smallQuests} say={say} invalidate={invalidate} onGo={(place) => void goToQuestPlace(place)} />
      ) : topTab === "remodel" ? (
        <section aria-labelledby="remodel-tab-heading" className="mt-6">
          <h2 id="remodel-tab-heading" className="font-display text-2xl font-semibold">Remodel Home</h2>
          <p className="mt-1 text-base leading-relaxed">
            Everything for changing your home, all in one tidy place: paints, flooring,
            countertops, moving furniture, renaming rooms, and storage. The Game tab takes you
            right back where you left off.
          </p>
          <RemodelPanel player={player} wardrobe={wardrobe} say={say} invalidate={invalidate} />
          <h3 className="font-display mt-8 text-xl font-semibold">Move your furniture</h3>
          <FurniturePanel wardrobe={wardrobe} say={say} invalidate={invalidate} />
          <StoragePanel player={player} wardrobe={wardrobe} say={say} invalidate={invalidate} />
        </section>
      ) : topTab !== "game" ? null : (
        <>
      {truckPhase === "passing" && (
        <section aria-labelledby="truck-heading" className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--accent-soft)] px-4 py-4">
          <h2 id="truck-heading" className="font-display text-xl font-semibold">The ice cream truck is passing!</h2>
          <p className="mt-1 text-base">It rolls by quietly, no music. You have about 15 seconds — tap the button to stop it.</p>
          <button type="button" onClick={callTruck} className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
            <span className="block text-lg font-semibold">Call for the truck</span>
            <span className="block text-sm opacity-90">Wave it down and stop it — about 15 seconds before it rolls on</span>
          </button>
        </section>
      )}
      {truckPhase === "stopped" && (
        <section aria-labelledby="truck-menu-heading" className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h2 id="truck-menu-heading" className="font-display text-xl font-semibold">The ice cream truck stopped for you</h2>
          <p className="mt-1 text-base text-[var(--dim)]">The driver is waiting at the window. Pick your ice cream:</p>
          <div className="mt-3 space-y-3">
            {ICE_CREAM_MENU.map((item) => (
              <button key={item.id} type="button" disabled={buyIceCream.isPending} onClick={() => buyIceCream.mutate(item.id)} className="min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]" aria-label={`Buy a ${item.label} for ${item.price}`}>
                {item.label} — {item.price}
              </button>
            ))}
            <button type="button" onClick={() => { setTruck("none"); say("You wave the ice cream truck on its way, and it rolls quietly down the street — it'll come around again another time."); }} className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg">
              Wave the truck on — no ice cream today
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby="story-heading" className="mt-6">
        <h2 id="story-heading" className="font-display text-xl font-semibold">
          What's happening
        </h2>
        <ol className="mt-2 space-y-2">
          {log.slice(0, 4).map((entry, i) => (
            <li
              key={entry.id}
              className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base leading-relaxed ${i > 0 ? "text-[var(--dim)]" : ""}`}
            >
              {entry.text}
            </li>
          ))}
        </ol>
      </section>

      {view === "home" && (
        <>
          <HomePanel player={player} wardrobe={wardrobe} say={say} invalidate={invalidate} onGoOutside={goOutside} onOpenWardrobe={openWardrobe} onBalcony={goBalcony} fireplaceLit={fireplaceLit} onToggleFireplace={toggleFireplace} seaCreatures={seaCreatures} breedingJournal={breedingJournal} shells={shells} kitchenSlot={<KitchenSection player={player} wardrobe={wardrobe} petList={pets} say={say} invalidate={invalidate} />} />
          <KidAskPopup requests={childRequests} say={say} invalidate={invalidate} /><KidsPanel children={children} wardrobe={wardrobe} say={say} invalidate={invalidate} isHouse={player.homeKind === "house"} /><KitchenHome say={say} invalidate={invalidate} wardrobe={wardrobe} children={children} /><LibraryLearn say={say} invalidate={invalidate} wardrobe={wardrobe} /><LinenCloset say={say} invalidate={invalidate} wardrobe={wardrobe} /><GaragePanel say={say} invalidate={invalidate} wardrobe={wardrobe} /><LifePanel player={player} wardrobe={wardrobe} childList={children} childRequests={childRequests} petList={pets} learnedFacts={learnedFacts} discoveredRecipes={discoveredRecipes} say={say} invalidate={invalidate} onOpenPeople={() => setTopTab("people")} onOpenPhone={() => setTopTab("phone")} />
        </>
      )}
      {view === "outside" && (
        <OutsidePanel
          player={player}
          say={say}
          traveling={traveling}
          streetPos={streetPos}
          guideDest={guideDest}
          carBorrowed={carBorrowed}
          onGoInside={goInside}
          onGoInsideCard={goInsideWithCard}
          onEnterPlace={enterPlace}
          onAutoWalk={autoWalkTo}
          onStartStepByStep={startStepByStep}
          onWalkNextStep={walkNextStep}
          onStepDirection={stepDirection}
          onCancelGuide={() => {
            setGuideDest(null);
            say("Okay, no more guiding — you're just walking the street now. The direction buttons still move you block by block, and Map and Walk step-by-step are here whenever you want them.");
          }}
          onBorrowCar={() => {
            setCarBorrowed(true);
            say("You borrow a car from the apartment complex office — they hand you the keys with a smile. Auto Drive and Drive Myself are in the Need a car section. Map stays Auto Walk only.");
          }}
          onReturnCar={() => {
            setCarBorrowed(false);
            say("You park the borrowed car back at the complex and hand the keys back at the office. \"Any time,\" they say.");
          }}
          onDriveTo={driveTo}
        />
      )}
      {view === "balcony" && <BalconyPanel player={player} wardrobe={wardrobe} say={say} invalidate={invalidate} onGoInside={leaveBalcony} />}
      {view === "store" && (
        <StorePanel
          player={player}
          cart={cart}
          inCart={inCart}
          onCounter={onCounter}
          scanned={scanned}
          paid={paid}
          bagged={bagged}
          basketItems={basketItems}
          section={section}
          onSectionChange={changeSection}
          say={say}
          invalidate={invalidate}
          onLeave={() => leaveToOutside("the clothing store", PLACES.store.pos)}
        />
      )}
      {view === "music" && (
        <MusicShopPanel
          player={player}
          wardrobe={wardrobe}
          cart={cart}
          inCart={inCart}
          onCounter={onCounter}
          scanned={scanned}
          paid={paid}
          bagged={bagged}
          basketItems={basketItems}
          say={say}
          invalidate={invalidate}
          onLeave={() => leaveToOutside("the music shop", PLACES.music.pos)}
        />
      )}
      {view === "place" && currentPlace && (<>
        <KidAskPopup requests={childRequests} say={say} invalidate={invalidate} />
        <KidsPanel children={children} wardrobe={wardrobe} say={say} invalidate={invalidate} placeKey={currentPlace} isHouse={player.homeKind === "house"} />
        {currentPlace === "tank" && <PublicTankPanel seaCreatures={seaCreatures} say={say} invalidate={invalidate} />}
        <GenericPlacePanel
          placeKey={currentPlace}
          player={player}
          petList={pets}
          cart={cart}
          inCart={inCart}
          onCounter={onCounter}
          scanned={scanned}
          paid={paid}
          bagged={bagged}
          basketItems={basketItems}
          say={say}
          invalidate={invalidate}
          onLeave={() => leaveToOutside(PLACES[currentPlace].label, PLACES[currentPlace].pos)}
          seaCreatures={seaCreatures}
          shells={shells}
          nets={nets}
          seaShopStock={seaShopStock}
          wardrobe={wardrobe}
          ownedHouses={ownedHouses}
        />
      </>)}
      {view === "wardrobe" && (
        <WardrobePanel
          player={player}
          wardrobe={wardrobe}
          say={say}
          invalidate={invalidate}
          onBack={async () => {
            const sound = playShortStep(player.shoeSound);
            setView("home");
            await sayAfterSound(sound, `You close your closets and step back into your living room.${clockTickText}`);
          }}
        />
      )}
        </>
      )}
      <footer className="mt-12 border-t border-[var(--border)] pt-6">
        <button
          type="button"
          aria-expanded={creditsOpen}
          onClick={() => {
            setCreditsOpen(!creditsOpen);
            say(creditsOpen ? "Credits closed." : "Credits open, at the very bottom of the game: Marina Coast was created by Selena, and every song and sound used in Marina Coast, with its maker and license.");
          }}
          className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
        >
          {creditsOpen ? "Hide credits" : "View credits"}
        </button>
        {creditsOpen && <CreditsPanel />}
      </footer>
    </div>
  );
}

/** All game credits, kept at the very bottom behind the View credits
 *  button so they never mix with the game. Every song and picked
 *  recording used in Marina Coast, with maker and license. */
function CreditsPanel() {
  const music: [string, string[]][] = [
    ["Background music — around Marina Coast", [
      '"Cheery Monday" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"George Street Shuffle" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Brightly Fancy" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Chee Zee Beach" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Feelin Good" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Dreamy Flashback" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Water Lily" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Frozen Star" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
    ]],
    ["the pet shop music (ten songs)", [
      '"That Happy Song" — Music by Joystock - https://joystock.org',
      '"Monkeys Spinning Monkeys" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Merry Go" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Carefree" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Wholesome" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Brightly Fancy" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Rainbows" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Beach Party" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Hep Cats" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Teddy Bear Waltz" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
    ]],
    ["Beach waves — Selena's picks, looping mixed up with no gaps", [
      'Beach 2: "Small waves and beach #1" by Joseph Sardin (bigsoundbank.com), CC0.',
      'Beach 3: "Small Waves, Froth and Beach" by Joseph Sardin (bigsoundbank.com), CC0.',
      'Beach 5: "Small waves, rocks and beach" by Joseph Sardin (bigsoundbank.com), CC0.',
      'Beach 7: "Gentle ocean waves birdsong and gull" by jackmichaelking (freesound.org), CC0.',
      'Beach 8: "Gentle Ocean Waves Mix (2018)" by esh9419 (freesound.org), CC0 — a mix of two real beach recordings.',
      'Beach 10: "Small Waves Back to the Ocean" by Joseph Sardin (bigsoundbank.com), CC0.',
      'Beach 11: "Sea Waves with Tern Calls" by DenisChardonnet (bigsoundbank.com), CC0.',
      'Beach 13: "Ocean gentle waves on beach fizzing bubbles" by jackmichaelking (freesound.org), CC0.',
    ]],
    ["Café music", [
      '"Gymnopedie No. 1" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Cool Vibes" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
      '"Vibing Over Venus" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/',
    ]],
  ];
  const sounds: string[] = [
    'Flour scooping: "Sugar jar" by lreeve (freesound.org), CC0.',
    'Whisking: "Whisking_in_glass_bowl.wav" by madumcc (freesound.org), licensed under CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (trimmed).',
    'Dough mixing: "Kneading dough in metal pot" by jb_stems (freesound.org), CC0.',
    'Milk pouring: "pouring-water-into-glass" by BogumilaMerc (freesound.org), CC0.',
    'Egg crack: "Egg Shell - opened and crunched.wav" by nicoproson (freesound.org), CC0.',
    'Oven open and close: "Opening and closing an oven" by zeteny_zpx (freesound.org), CC0.',
    'Timer ding: "Kitchen Timer — Done!" by dland (freesound.org), CC0.',
    'Bagging: "supermarket pack cart paper bag of groceries handling and down.flac" by kyles (freesound.org), CC0.',
    'Tray put down: cafeteria tray by designerschoice (Nicholas Judy / The Designer\'s Choice) (freesound.org), licensed under CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (trimmed).',
    'Bacon and ham frying: "BACON" by stomachache (freesound.org), CC0.',
    'Register beeps: "cash register beep sound.wav" by videofueralle (freesound.org), CC0.',
    'Espresso: "Coffee Espresso Machine Wave 44100hz.wav" by Cafezz (freesound.org), CC0.',
    'Shop bell: "shop_door_bell.wav" by 3bagbrew (freesound.org), CC0.',
    'Cardboard packing: "CardboardBox" by 190042 (freesound.org), licensed under CC BY (trimmed).',
    'Spreading butter: "Spreading Toast (Knife Butter)" by Sheyvan (freesound.org), CC0.',
    'Rolling dough: "Teig ausrollen.wav" by gruenebanane (freesound.org), CC0.',
    'Fridge open and close: "Fridge Door Open Close" by squareal (freesound.org), CC0.',
    'Dishwasher: "Running Dishwasher" by Sheyvan (freesound.org), CC0.',
    'Sink rinsing: "Sink Faucet Running" by JacksonML (freesound.org), CC0.',
    'Bread slicing: "bread slice serrated knife cut and rip" by spanrucker (freesound.org), CC0.',
    'Toaster: "Pop up Toaster.aif" by DJ Burnham (freesound.org), CC0.',
    'Kettle: "kettle whistles as water boils" by mycompasstv (freesound.org), CC0.',
    'Microwave popcorn: "Popcorn Real.wav" by Kevinflo (freesound.org), CC0.',
    'Can opener: "Food Can Opening" by unfa (freesound.org), CC0.',
    'Flake cereal pouring (Rice Krispies, Choco Krispies, Raisin Bran style): "Pouring Cereal Into Bowl" by swiftoid (freesound.org), CC0.',
    'Round cereal pouring (Cheerios and pebble style): "Pouring Cereal" by parkersenk (freesound.org), CC0.',
    'Chips crunch: "eating chips.WAV" by krb21 (freesound.org), CC0.',
    'Plates stacking: "porcelain-plates-stacking" by BogumilaMerc (freesound.org), CC0.',
    'Sweeping: "sweeping_tile_floor_with_broom.wav" by daboy291 (freesound.org), CC0.',
    'Door knocking: "Knock_the_door.wav" by anagar (freesound.org), CC0.',
    'Soup and boiling: "Crock Pot Boil Taps and Kitchen Ambience" by CVLTIV8R (freesound.org), CC0.',
    'Grilling sausages: "Barbecue - 2 (longer version)" by HarmonicMess (freesound.org), CC0.',
    'Peeling apples and potatoes: "PeelingPotatoes.wav" by hollyjurbergs (freesound.org), CC0.',
    'Squeezing oranges, lemons, and fruit: "Squeezing Lemon" by PhilllChabbb (freesound.org), CC0.',
    'Pouring orange juice: "juice_glass_1.wav" by amorralteixe (freesound.org), CC0.',
    'Eggs, tortas with refried beans, and hash browns frying: "Egg frying in pan" by Squidems (freesound.org), CC0.',
    'Pasta and noodle water: "Boiling Water" by bolkmar (freesound.org), CC0.',
    'Carbonated drinks: "Opening soda can 1.wav" by beansqueso31 (freesound.org), CC0.',
    'Cookie dough scooping: ice cream scooper sound by designerschoice (Nicholas Judy / The Designer\'s Choice) (freesound.org), licensed under CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (trimmed).',
    'Grilled cheese: "Sizzling Cheese 01" by aglinder (freesound.org), CC0.',
    'Bunny boing: "Boing 2" by magnuswaker (freesound.org), CC0.',
    'Achievement tada fanfare: "Tada Fanfare A" by plasterbrain (freesound.org), CC0.',
    'Phone sparkle ringtone: "magical sound effect.mp3" by reasanka (freesound.org), CC0, looped four times.',
    "The doorbell, doors, walking shoes, shower, toilet, hot tub, cart, car, beach waves, fireplace, and book page sounds are recordings Selena auditioned and chose for Marina Coast.",
  ];
  return (
    <div className="mt-4">
      <h2 className="font-display text-2xl font-semibold">Credits</h2>
      <p className="mt-2 text-lg font-medium">Marina Coast was created by Selena.</p>
      <p className="mt-1 text-base">In the game, Phoenix has the Creator badge.</p>
      {music.map(([heading, lines]) => (
        <div key={heading} className="mt-4">
          <h3 className="text-lg font-semibold">{heading}</h3>
          <ul className="mt-1 list-disc space-y-1 pl-6 text-base leading-relaxed">
            {lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      ))}
      <div className="mt-4">
        <h3 className="text-lg font-semibold">Kitchen, bakery, and effect sounds</h3>
        <ul className="mt-1 list-disc space-y-1 pl-6 text-base leading-relaxed">
          {sounds.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
    </div>
  );
}


function OutsidePanel(props: {
  player: Player;
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  traveling: boolean;
  streetPos: StreetPos;
  guideDest: DestKey | null;
  carBorrowed: boolean;
  onGoInside: () => void;
  onGoInsideCard: () => void;
  onEnterPlace: (dest: PlaceKey) => void;
  onAutoWalk: (dest: DestKey) => void;
  onStartStepByStep: (dest: DestKey) => void;
  onWalkNextStep: () => void;
  onStepDirection: (dir: Dir) => void;
  onCancelGuide: () => void;
  onBorrowCar: () => void;
  onReturnCar: () => void;
  onDriveTo: (dest: PlaceKey, mode: "self" | "auto") => void;
}) {
  const { player, traveling, streetPos, guideDest, carBorrowed } = props;
  const seasonStreet: Record<Player["season"], string> = {
    winter: "Cool sea air and soft waves under the music. Palm trees and pine trees line the street, sand dusts the sidewalk edges, and warm light glows in the shop windows.",
    spring: "Rain-fresh sea air, birds singing in the palm trees, and puddles shining on the sidewalk, with soft waves under the music.",
    summer: "Warm sun on your shoulders, kids laughing somewhere down the street, a soft sea breeze in the palms, and gentle waves under the music.",
    fall: "Crisp sea air that smells like cinnamon and leaves, dry leaves skittering along the sidewalk, and soft waves under the music.",
  };
  // Every place at this corner — Harbor Bank and the ATM next to it
  // share a corner, so both entrances must show.
  const hereKeys = (Object.keys(PLACES) as DestKey[]).filter(
    (k) => PLACES[k].pos.x === streetPos.x && PLACES[k].pos.y === streetPos.y,
  );
  const hereKey = hereKeys[0];
  const guide = guideDest ? PLACES[guideDest] : null;
  // Two travel buttons side by side (Selena, Dec 2026): MAP opens
  // ONLY Auto options (Auto Walk to each place; Auto Drive too when a
  // car is borrowed), and WALK STEP-BY-STEP right next to it opens
  // ONLY step-by-step options. Opening one closes the other, so the
  // two kinds of travel never mix in one list.
  const [travelPanel, setTravelPanel] = useState<"auto" | "step" | null>(null);
  const [driveMyselfOpen, setDriveMyselfOpen] = useState(false);
  const guideLeft = guideDest ? stepsBetween(streetPos, PLACES[guideDest].pos) : 0;
  const guideNextDir = guideDest ? nextStepDir(streetPos, PLACES[guideDest].pos) : null;

  return (
    <section aria-labelledby="outside-heading" className="mt-8">
      <h2 id="outside-heading" className="font-display text-2xl font-semibold">
        On the street in Marina Coast
      </h2>
      <p className="mt-1 text-base leading-relaxed">{seasonStreet[player.season]}</p>
      <p className="mt-2 text-base leading-relaxed">
        {describePos(streetPos)}
      </p>
      <p className="mt-1 text-base text-[var(--dim)]">
        You're wearing your {player.wornShoes}, so walking makes its own sound — the whole footsteps recording
        plays altogether, never chopped up, then I tell you where you are. Auto Walk keeps the walking flowing
        continuously the whole way.
      </p>

      {hereKeys.filter((k) => k !== "home").map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => props.onEnterPlace(k as PlaceKey)}
          className="mt-5 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
        >
          <span className="block text-lg font-semibold">{PLACES[k].enterLabel}</span>
          <span className="block text-sm opacity-90">You're standing right in front of it</span>
        </button>
      ))}
      {hereKey === "home" && (
        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={() => props.onGoInside()}
            className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
          >
            <span className="block text-lg font-semibold">Open door with key</span>
            <span className="block text-sm opacity-90">Your chosen key-in-the-door recording, then you're home</span>
          </button>
          <button
            type="button"
            onClick={() => props.onGoInsideCard()}
            className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
          >
            <span className="block text-lg font-medium">Open door with key card</span>
            <span className="block text-sm text-[var(--dim)]">Beep at the reader, then the door opens and you're home</span>
          </button>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <button
          type="button"
          aria-expanded={travelPanel === "auto"}
          aria-label={travelPanel === "auto" ? "Map — Auto Walk only, double-tap to close" : "Map — double-tap to open Auto Walk to each place"}
          onClick={() => {
            if (travelPanel === "auto") {
              setTravelPanel(null);
            } else {
              setTravelPanel("auto");
              props.say("Map open. Auto Walk only — every button below says Auto Walk to a place. Tap one and the game walks you there. Everything in Marina Coast is open 24 hours, so every place is open whenever you arrive, day or night.");
            }
          }}
          className="min-h-16 rounded-xl bg-[var(--accent)] px-4 py-4 text-left text-[var(--on-accent)]"
        >
          <span className="block text-2xl font-bold">Map</span>
          <span className="block text-base opacity-90">
            {travelPanel === "auto" ? "Auto Walk open below — double-tap to close" : "Auto Walk to each place"}
          </span>
        </button>
        <button
          type="button"
          aria-expanded={travelPanel === "step"}
          aria-label={travelPanel === "step" ? "Walk step-by-step — step-by-step options only, double-tap to close" : "Walk step-by-step — double-tap to open step-by-step options only: walk step by step to each place"}
          onClick={() => {
            if (travelPanel === "step") {
              setTravelPanel(null);
            } else {
              setTravelPanel("step");
              props.say("Walk step-by-step open. Every button below says Walk step by step to a place. Tap one and I guide you one step at a time.");
            }
          }}
          className="min-h-16 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4 text-left"
        >
          <span className="block text-2xl font-bold">Walk step-by-step</span>
          <span className="block text-base text-[var(--dim)]">
            {travelPanel === "step" ? "Step-by-step options open below — double-tap to close" : "Step by step only — I guide each step"}
          </span>
        </button>
      </div>

      {travelPanel !== null && (
      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h3 className="text-lg font-semibold">
          {travelPanel === "auto" ? "Auto Walk to where?" : "Walk step by step to where?"}
        </h3>
        <p className="mt-1 text-base text-[var(--dim)]">
          {travelPanel === "auto"
            ? "Auto Walk only. Tap a place and the game walks you there on its own. Everything in Marina Coast is open 24 hours — shops, jobs, and services never close, day or night."
            : "Step by step only. Tap a place and I guide you one step at a time. Everything in Marina Coast is open 24 hours — shops, jobs, and services never close, day or night."}
        </p>
        <div className="mt-3 space-y-2">
          {MAP_GROUPS.flatMap((g) => g.keys).map((key) => {
            const place = PLACES[key];
            const isHere = stepsBetween(streetPos, place.pos) === 0;
            const label = travelPanel === "auto"
              ? `Auto Walk to ${place.label}${isHere ? " — you're already here" : ""}`
              : `Walk step by step to ${place.label}${isHere ? " — you're already here" : ""}`;
            return (
              <button
                key={key}
                type="button"
                disabled={traveling}
                onClick={() => {
                  if (isHere) {
                    props.say(`You're already standing in front of ${place.label}. Use the entrance button at the top of this screen to go in.`);
                  } else if (travelPanel === "auto") {
                    props.onAutoWalk(key);
                  } else {
                    props.onStartStepByStep(key);
                  }
                }}
                className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]"
                aria-label={label}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      )}

      <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4" aria-label="Walk around the street">
        <h3 className="text-lg font-semibold">Walk — step by step, your way</h3>
        {guide && guideDest ? (
          <>
            <p className="mt-1 text-base">
              Guiding you to {guide.label}: {guideLeft} step{guideLeft === 1 ? "" : "s"} to go
              {guideNextDir ? <> — next, head {guideNextDir}</> : ""}. Press Walk next step and I'll walk you
              there one step at a time.
            </p>
            <button
              type="button"
              onClick={props.onWalkNextStep}
              className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
            >
              <span className="block text-lg font-semibold">
                Walk next step{guideNextDir ? ` — head ${guideNextDir}` : ""}
              </span>
              <span className="block text-sm opacity-90">
                One step toward {guide.label} · {guideLeft} to go
              </span>
            </button>
          </>
        ) : (
          <p className="mt-1 text-base text-[var(--dim)]">
            These four buttons always move you one block. Use the Walk step-by-step button above and pick a
            place and I'll guide you; or just wander — I'll tell you what you're passing and when you're in
            front of a place you can enter.
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(
            [
              ["north", "Walk north"],
              ["south", "Walk south"],
              ["west", "Walk west"],
              ["east", "Walk east"],
            ] as const
          ).map(([dir, label]) => (
            <button
              key={dir}
              type="button"
              onClick={() => props.onStepDirection(dir)}
              className="min-h-14 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg font-medium"
            >
              {label}
            </button>
          ))}
        </div>
        {guide && (
          <button
            type="button"
            onClick={props.onCancelGuide}
            className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg"
          >
            Stop guiding me — I'll walk on my own
          </button>
        )}
      </div>

      <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h3 className="text-lg font-semibold">Need a car?</h3>
        {carBorrowed ? (
          <>
            <p className="mt-1 text-base text-[var(--dim)]">
              You've borrowed a car from the apartment complex. Map stays Auto Walk only, so the car
              choices live here: Auto Drive, or Drive myself.
            </p>
            <div className="mt-3 space-y-2">
              {MAP_GROUPS.flatMap((g) => g.keys).filter((key) => key !== "home").map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={traveling}
                  onClick={() => props.onDriveTo(key as PlaceKey, "auto")}
                  className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg font-medium"
                  aria-label={`Auto Drive to ${PLACES[key].label}`}
                >
                  Auto Drive to {PLACES[key].label}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-expanded={driveMyselfOpen}
              aria-label={driveMyselfOpen ? "Drive myself — double-tap to close the list of places" : "Drive myself — double-tap to open the list of places to drive to"}
              onClick={() => {
                setDriveMyselfOpen(!driveMyselfOpen);
                if (!driveMyselfOpen) props.say("Drive myself open. Pick a place and you press the pedal yourself, with the inside-the-car driving sound.");
              }}
              className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg font-medium"
            >
              Drive myself — pick a place
            </button>
            {driveMyselfOpen && (
              <div className="mt-3 space-y-3">
                {MAP_GROUPS.flatMap((g) => g.keys).filter((key) => key !== "home").map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={traveling}
                    onClick={() => props.onDriveTo(key as PlaceKey, "self")}
                    className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
                  >
                    Drive myself to {PLACES[key].label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              disabled={traveling}
              onClick={props.onReturnCar}
              className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg font-medium"
            >
              Return the borrowed car
            </button>
          </>
        ) : (
          <>
            <p className="mt-1 text-base text-[var(--dim)]">
              You don't own a car yet — no problem. The apartment complex lends cars to residents.
            </p>
            <button
              type="button"
              disabled={traveling}
              onClick={props.onBorrowCar}
              className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
            >
              <span className="block text-lg font-medium">Borrow a car</span>
              <span className="block text-sm opacity-90">Then Auto Drive or Drive myself, here in Need a car</span>
            </button>
          </>
        )}
      </div>

      {traveling && (
        <p className="mt-4 text-base" role="status">
          On your way…
        </p>
      )}
    </section>
  );
}

function BalconyPanel({
  player,
  wardrobe,
  say,
  invalidate,
  onGoInside,
}: {
  player: Player;
  wardrobe: State["wardrobe"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  onGoInside: () => void;
}) {
  const seasonBalcony: Record<Player["season"], string> = {
    winter: "Cold, clean air and a light snow drifting down. The street below is hushed, and the town's windows glow warm gold.",
    spring: "Soft fresh air, birds singing somewhere nearby, and the smell of rain on the pavement below.",
    summer: "Warm evening air, crickets starting up, and the last light stretching long across the rooftops.",
    fall: "Crisp air that smells like cinnamon and wood smoke, with leaves drifting past the railing.",
  };
  return (
    <section aria-labelledby="balcony-heading" className="mt-8">
      <h2 id="balcony-heading" className="font-display text-2xl font-semibold">
        Standing on your balcony
      </h2>
      <p className="mt-1 text-base leading-relaxed">
        The sliding glass door is open behind you. {seasonBalcony[player.season]} You can stay out here as long as you
        want — nothing will hurry you back in.
      </p>
      <div className="mt-5 space-y-3">
        <button
          type="button"
          onClick={() =>
            say("You lean on the railing and just breathe for a while. Down below, Marina Coast goes about its quiet evening. There's no rush at all.")
          }
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
        >
          <span className="block text-lg font-medium">Stay a while and enjoy the air</span>
          <span className="block text-sm text-[var(--dim)]">No timer, no hurry — just stand here</span>
        </button>
        <button
          type="button"
          onClick={() =>
            say("You listen to the town: a door closing somewhere below, soft voices passing on the sidewalk, a dog's tags jingling, and the wind moving through the pines.")
          }
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
        >
          <span className="block text-lg font-medium">Listen to the town below</span>
          <span className="block text-sm text-[var(--dim)]">The everyday sounds of Marina Coast from up here</span>
        </button>
        <button
          type="button"
          onClick={onGoInside}
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
        >
          <span className="block text-lg font-semibold">Go back inside and close the balcony door</span>
          <span className="block text-sm opacity-90">Sliding glass door · your chosen sliding door sound</span>
        </button>
      </div>
      {player.homeKind !== "house" && (
        <StoragePanel player={player} wardrobe={wardrobe} say={say} invalidate={invalidate} />
      )}
    </section>
  );
}

/** Rooms and spots furniture can be put in — mirrors the server's
 *  FURNITURE_PLACEMENTS. Chosen when buying (delivered automatically
 *  to the player's own home, no house number typed) or later here. */
const FURNITURE_PLACEMENTS = [
  "living room, by the window",
  "living room, against the wall",
  "living room, in the corner",
  "bedroom, beside the bed",
  "bedroom, by the window",
  "bedroom, in the corner",
  "linen closet, along the wall",
  "kitchen, in the corner",
  "kitchen, by the table",
  "bathroom, by the sinks",
  "bathroom, in the corner",
  "aquarium room, beside the tank",
  "balcony, by the railing",
  "nursery, by the crib",
  "nursery, in the corner",
  "kids' room, beside the bed",
  "kids' room, by the window",
  "dining area, by the table",
  "entryway, beside the front door",
  "garage, along the wall",
  "garage, in the corner",
  "balcony storage unit, on the shelf",
  "kitchen cabinets, on the shelf",
  "pantry, on the shelf",
] as const;
type FurniturePlacement = (typeof FURNITURE_PLACEMENTS)[number];

/** The talking mirror at home, between the bedroom and the materials
 *  closet in every apartment and every beach house. It judges ONLY
 *  what the player is actually wearing (wornPieces of the saved
 *  outfit), so it can never name a color or piece that is not worn. */
function HomeMirror({ player, say }: { player: Player; say: (text: string, opts?: { assertive?: boolean; logOnly?: boolean }) => void }) {
  // The verdict is tied to the exact outfit it judged. If the outfit
  // changes, the old verdict disappears instead of being read aloud
  // as if it were about the new clothes (the mirror glitch).
  const [verdictState, setVerdictState] = useState<{ outfitKey: string; verdict: MirrorVerdict } | null>(null);
  const outfit = {
    wornTop: player.wornTop,
    wornBottom: player.wornBottom,
    wornDress: player.wornDress,
    wornShoes: player.wornShoes,
    wornAccessories: player.wornAccessories,
  };
  const wearing = wornList(outfit);
  const outfitKey = wearing.join(" | ");
  const verdict = verdictState && verdictState.outfitKey === outfitKey ? verdictState.verdict : null;
  const ask = async () => {
    primeMirrorVoice();
    // Home mirror: color feedback on the actual outfit only — it
    // never offers to bring an assistant. That offer is only at
    // the clothing store.
    const v = askMirror(wornPieces(outfit), player.season, "home");
    const detail = v.detail;
    // Princess Voice 5's fixed sample sentence names a pink skirt
    // whatever is worn, so it must NEVER play before a verdict —
    // that was the inaccuracy Selena heard. It lives in Settings as
    // her sample only. Here: chime, then the accurate verdict
    // announcement (assertive, so it is actually spoken), then the
    // verdict card. Inserting the card before the announcement was
    // swallowing the polite live-region update on iOS.
    await playMirrorChime();
    await delay(ANNOUNCE_GAP_MS);
    const spoken = `The talking mirror looks at exactly what you are wearing: ${wearing.join(", ")}. ${v.headline} ${detail}`;
              say(spoken, { assertive: true });
    setVerdictState({ outfitKey, verdict: v });
  };
  return (
    <div className="mt-8">
      <h3 className="font-display text-xl font-semibold">Talking mirror — between your bedroom and your linen closet</h3>
      <p className="mt-1 text-base leading-relaxed">
        The honest talking mirror lives here in every apartment and every beach house, right between
        your bedroom and your linen closet, so you can get its feedback any time you get dressed.
        It knows exactly what you are wearing — right now: {wearing.join(", ")} — and it only ever
        talks about those pieces. It gives you color-matching suggestions and honest feedback on
        your actual outfit, right here at home.
      </p>
      <button
        type="button"
        onClick={() => void ask()}
        aria-label="Ask the talking mirror about what I am wearing right now"
        className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
      >
        <span className="block text-lg font-semibold">Ask the talking mirror about what I'm wearing</span>
        <span className="block text-sm opacity-90">Honest feedback on exactly what you have equipped right now</span>
      </button>
      {verdict && (
        <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-base leading-relaxed">
            <span className="font-semibold">The mirror says: {verdict.headline}</span> {verdict.detail}
          </p>
          <button type="button"
            aria-label="Hear the talking mirror verdict again"
            onClick={async () => {
              await playMirrorChime();
              await delay(ANNOUNCE_GAP_MS);
              say(`The talking mirror says: ${verdict.headline} ${verdict.detail}`, { assertive: true });
            }}
            className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg font-medium">
            Hear the mirror again
          </button>
        </div>
      )}
    </div>
  );
}

/** Furniture in the home, each piece sitting where the player put it,
 *  with a plain way to move it to another room or spot. */
function FurniturePanel({ wardrobe, say, invalidate }: {
  wardrobe: State["wardrobe"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const [spots, setSpots] = useState<Record<number, FurniturePlacement>>({});
  const move = useMutation({
    mutationFn: async (args: { id: number; placement: FurniturePlacement }) => await api.placeFurniture(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const furniture = wardrobe.filter((w) => w.category === "furniture");
  if (furniture.length === 0) {
    return (
      <p className="mt-2 text-base leading-relaxed">
        No furniture yet — this living room is ready for it. Buy a piece at Comfort Overall —
        furniture shop, choose which room and spot it goes in, and it will be delivered there
        automatically when you finish checkout. The game already knows which home is yours, so
        you never type a house number.
      </p>
    );
  }
  return (
    <>
      <p className="mt-2 text-base leading-relaxed">
        Your furniture, each piece where you put it. To move a piece, pick a new room and spot
        beside it, then tap Put it there.
      </p>
      <ul className="mt-3 space-y-3">
        {furniture.map((item) => {
          const label = `${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()}`;
          const spot = spots[item.id] ?? (item.placement as FurniturePlacement | null) ?? "living room, against the wall";
          return (
            <li key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <p className="text-lg capitalize">
                {label}
                <span className="block text-sm normal-case text-[var(--dim)]">
                  {item.placement ? `In the ${item.placement}` : "Not placed yet — choose where it goes below"}
                </span>
              </p>
              <label htmlFor={`furniture-spot-${item.id}`} className="mt-2 block text-base font-medium">
                Move the {label} to
              </label>
              <select
                id={`furniture-spot-${item.id}`}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg"
                value={spot}
                onChange={(event) => {
                  const next = event.target.value as FurniturePlacement;
                  setSpots((prev) => ({ ...prev, [item.id]: next }));
                  say(`The ${label} will go in the ${next}. Tap Put it there to move it.`);
                }}
              >
                {FURNITURE_PLACEMENTS.map((placement) => (
                  <option key={placement} value={placement}>{placement}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={move.isPending}
                onClick={() => move.mutate({ id: item.id, placement: spot })}
                aria-label={`Put the ${label} in the ${spot}`}
                className="mt-2 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              >
                Put it there — {spot}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Remodel Home tab (Selena, 2026-12-28): paints, flooring,
 *  countertops, room renaming/conversion — everything remodel in
 *  one tidy tab instead of clumped in the living room. Furniture
 *  moving and storage sit right below this in the same tab. */
function RemodelPanel({ player, wardrobe, say, invalidate }: {
  player: Player;
  wardrobe: State["wardrobe"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const remodel = useMutation({
    mutationFn: async (args: { wallColor?: string; flooring?: string; countertop?: string }) => await api.remodelHome(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const remodelRoom = useMutation({
    mutationFn: async (args: { roomKey: string; name: string; kind: "bedroom" | "nursery" | "living room" | "guest room" | "office" | "playroom" | "kids' room" | "dining room" | "kitchen" | "bathroom"; wallColor?: string; flooring?: string }) => await api.remodelRoom(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const changeLayout = useMutation({
    mutationFn: async (args: { action: "add" | "remove" | "expand"; roomKey?: string; name?: string; kind?: "bedroom" | "nursery" | "living room" | "guest room" | "office" | "playroom" | "kids' room" | "dining room" }) => await api.changeRoomLayout(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const wallColors = ["soft sandy cream", "ocean blue", "sage green", "warm peach", "lavender", "sunny yellow", "rose pink", "crisp white", "deep teal", "terracotta"];
  const floorings = ["warm pale wood", "dark walnut wood", "white tile", "ocean-blue tile", "soft gray carpet", "bamboo", "marble-look tile", "checkerboard tile"];
  const countertops = ["warm butcher block", "white marble", "black granite", "ocean-blue quartz", "butcher-block oak", "sparkling white quartz", "soft gray stone", "terrazzo with beach colors"];
  const bedrooms = player.homeKind === "house" ? player.houseBedrooms : player.apartmentBedrooms;
  const extraKeys = Object.keys(player.roomCustomizations).filter((k) => k.startsWith("extra-") && player.roomCustomizations[k]?.kind !== "removed");
  const allRooms: { key: string; defaultName: string; defaultKind: string; removable: boolean }[] = [
    { key: "living-room", defaultName: "Living room", defaultKind: "living room", removable: false },
    { key: "kitchen", defaultName: "Kitchen", defaultKind: "kitchen", removable: false },
    { key: "bathroom", defaultName: "Bathroom", defaultKind: "bathroom", removable: false },
    ...Array.from({ length: Math.max(1, bedrooms) }, (_, i) => ({
      key: `bedroom-${i + 1}`, defaultName: `Bedroom ${i + 1}`, defaultKind: "bedroom", removable: true,
    })).filter((r) => player.roomCustomizations[r.key]?.kind !== "removed"),
    ...extraKeys.map((key) => ({
      key, defaultName: player.roomCustomizations[key]?.name || "Extra room",
      defaultKind: player.roomCustomizations[key]?.kind || "bedroom", removable: true,
    })),
  ];
  const [roomNames, setRoomNames] = useState<Record<string, string>>({});
  const [roomKinds, setRoomKinds] = useState<Record<string, string>>({});
  const [roomWalls, setRoomWalls] = useState<Record<string, string>>({});
  const [roomFloors, setRoomFloors] = useState<Record<string, string>>({});
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomKind, setNewRoomKind] = useState("bedroom");
  void wardrobe;
  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Remodel all your rooms</h3>
      <p className="mt-1 text-base leading-relaxed">
        Every room is here: living room, kitchen, bathroom, every bedroom, and any room you
        add. Rename a room, convert it, repaint just that room, put in new flooring just in
        that room, expand it bigger, or remove it. You can also add a brand-new room.
        Right now your whole-home walls are {player.houseWallColor}, floors are {player.houseFlooring},
        and kitchen countertops are {player.houseCountertop}.
      </p>

      <h4 className="mt-6 text-lg font-semibold">Add a room — $250</h4>
      <label htmlFor="new-room-name" className="mt-2 block text-base font-medium">Name your new room</label>
      <input id="new-room-name" value={newRoomName} maxLength={60} placeholder="For example: Sunny guest room"
        onChange={(event) => setNewRoomName(event.target.value)}
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" />
      <label htmlFor="new-room-kind" className="mt-3 block text-base font-medium">Make the new room a</label>
      <select id="new-room-kind" value={newRoomKind} onChange={(event) => setNewRoomKind(event.target.value)}
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg">
        {["bedroom", "nursery", "living room", "guest room", "office", "playroom", "kids' room", "dining room"].map((k) => (
          <option key={k} value={k}>{k}</option>
        ))}
      </select>
      <button type="button" disabled={changeLayout.isPending}
        aria-label={`Add a new room, a ${newRoomKind}, for $250`}
        onClick={() => changeLayout.mutate({ action: "add", name: newRoomName.trim() || "New room", kind: newRoomKind as "bedroom" })}
        className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
        Add a room — $250
      </button>

      <div className="mt-6 space-y-4">
        {allRooms.map((room) => {
          const current = player.roomCustomizations[room.key];
          const name = roomNames[room.key] ?? current?.name ?? room.defaultName;
          const kind = roomKinds[room.key] ?? current?.kind ?? room.defaultKind;
          const wall = roomWalls[room.key] ?? current?.wallColor ?? player.houseWallColor;
          const floor = roomFloors[room.key] ?? current?.flooring ?? player.houseFlooring;
          return (
            <div key={room.key} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-4">
              <p className="text-lg font-semibold">
                {current?.name || room.defaultName} — {kind}{current?.size ? `, ${current.size}` : ""}
              </p>
              <p className="mt-1 text-base">Walls: {wall}. Flooring: {floor}.</p>
              <label htmlFor={`room-name-${room.key}`} className="mt-2 block text-base font-medium">Rename this room to</label>
              <input id={`room-name-${room.key}`} value={name} maxLength={60}
                onChange={(event) => setRoomNames((prev) => ({ ...prev, [room.key]: event.target.value }))}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg" />
              <label htmlFor={`room-kind-${room.key}`} className="mt-3 block text-base font-medium">Make this room a</label>
              <select id={`room-kind-${room.key}`} value={kind}
                onChange={(event) => setRoomKinds((prev) => ({ ...prev, [room.key]: event.target.value }))}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg">
                {["bedroom", "nursery", "living room", "guest room", "office", "playroom", "kids' room", "dining room", "kitchen", "bathroom"].map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
              <label htmlFor={`room-wall-${room.key}`} className="mt-3 block text-base font-medium">Paint this room</label>
              <select id={`room-wall-${room.key}`} value={wall}
                onChange={(event) => setRoomWalls((prev) => ({ ...prev, [room.key]: event.target.value }))}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg capitalize">
                {wallColors.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <label htmlFor={`room-floor-${room.key}`} className="mt-3 block text-base font-medium">Flooring in this room</label>
              <select id={`room-floor-${room.key}`} value={floor}
                onChange={(event) => setRoomFloors((prev) => ({ ...prev, [room.key]: event.target.value }))}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg capitalize">
                {floorings.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <button type="button" disabled={remodelRoom.isPending}
                aria-label={`Save remodel for ${name || room.defaultName}: a ${kind}, walls ${wall}, flooring ${floor}`}
                onClick={() => {
                  if (!name.trim()) { say(`Type a name for this room first, then tap Save.`); return; }
                  remodelRoom.mutate({ roomKey: room.key, name: name.trim(), kind: kind as "bedroom", wallColor: wall, flooring: floor });
                }}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
                Save {name || room.defaultName} — {kind}
              </button>
              <button type="button" disabled={changeLayout.isPending}
                aria-label={`Expand ${name || room.defaultName} bigger for $250`}
                onClick={() => changeLayout.mutate({ action: "expand", roomKey: room.key })}
                className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium">
                Expand this room bigger — $250
              </button>
              {room.removable && (
                <button type="button" disabled={changeLayout.isPending}
                  aria-label={`Remove ${name || room.defaultName} from my home`}
                  onClick={() => changeLayout.mutate({ action: "remove", roomKey: room.key })}
                  className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium">
                  Remove this room
                </button>
              )}
            </div>
          );
        })}
      </div>

      <h3 className="font-display mt-8 text-xl font-semibold">Whole home — paints, flooring, and countertops</h3>
      <p className="mt-4 text-lg font-medium">Repaint all the walls</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {wallColors.map((color) => (
          <button key={color} type="button" disabled={remodel.isPending}
            onClick={() => remodel.mutate({ wallColor: color })}
            aria-label={`Repaint my home walls ${color}`}
            className="min-h-12 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg capitalize">
            Walls: {color}
          </button>
        ))}
      </div>
      <p className="mt-4 text-lg font-medium">Tear off the flooring and put in new flooring, whole home</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {floorings.map((flooring) => (
          <button key={flooring} type="button" disabled={remodel.isPending}
            onClick={() => remodel.mutate({ flooring })}
            aria-label={`Tear off the old flooring and put in new ${flooring} flooring`}
            className="min-h-12 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg capitalize">
            Flooring: {flooring}
          </button>
        ))}
      </div>
      <p className="mt-4 text-lg font-medium">Kitchen countertops</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {countertops.map((countertop) => (
          <button key={countertop} type="button" disabled={remodel.isPending}
            onClick={() => remodel.mutate({ countertop })}
            aria-label={`Put in new ${countertop} kitchen countertops`}
            className="min-h-12 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg capitalize">
            Countertops: {countertop}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Garage (beach houses) and balcony storage unit (apartments):
 *  store couches, tables, strollers, anything you don't want out —
 *  bring it back any time, or resell it and earn money. */
function StoragePanel({ player, wardrobe, say, invalidate }: {
  player: Player;
  wardrobe: State["wardrobe"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const isHouse = player.homeKind === "house";
  const placeKey = isHouse ? "garage" : "balcony-storage";
  const placeLabel = isHouse ? "garage" : "balcony storage unit";
  const place = useMutation({
    mutationFn: async (args: { id: number; place: "garage" | "balcony-storage" | "closet" }) => await api.placeHomeItem(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const sell = useMutation({
    mutationFn: async (id: number) => await api.sellOwnedItem({ id }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const [open, setOpen] = useState(false);
  const stored = wardrobe.filter((w) => w.homePlace === placeKey);
  const storable = wardrobe.filter((w) =>
    w.homePlace !== placeKey && w.homePlace !== "counter" &&
    !(w.equipped && ["top", "bottom", "dress", "shoes", "outerwear", "accessory"].includes(w.category)));
  const label = (w: State["wardrobe"][number]) => `${w.color ? `${w.color} ` : ""}${w.name.toLowerCase()}`;
  return (
    <div className="mt-8">
      <h3 className="font-display text-xl font-semibold">
        {isHouse ? "Your garage — storage for your beach house" : "Balcony storage unit — right outside on your balcony"}
      </h3>
      <p className="mt-1 text-base leading-relaxed">
        {isHouse
          ? "Every beach house has a garage. Store couches, tables, strollers, and anything you don't want out right now. Bring things back any time, or resell them and earn money."
          : "Your apartment has a little storage unit right outside on the balcony. Store couches, tables, strollers, and anything you don't want out right now. Bring things back any time, or resell them and earn money."}
      </p>
      {!open && (
        <button type="button" onClick={() => { setOpen(true); say(`${isHouse ? "Garage" : "Balcony storage"} open. Put-in, bring-back, and resell options are only in here, never a long list at the bottom of home.`); }}
          className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
          Open {placeLabel} — put things away, bring back, resell
        </button>
      )}
      {open && <>
      <h4 className="mt-4 text-lg font-semibold">In your {placeLabel} now</h4>
      {stored.length === 0 ? (
        <p className="mt-1 text-base">Nothing stored yet — your {placeLabel} is empty and ready.</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {stored.map((item) => (
            <li key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <p className="text-lg capitalize">{label(item)}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={place.isPending}
                  aria-label={`Bring the ${label(item)} back from the ${placeLabel}`}
                  onClick={() => place.mutate({ id: item.id, place: "closet" })}
                  className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                  Bring it back
                </button>
                <button type="button" disabled={sell.isPending}
                  aria-label={`Resell the ${label(item)} and earn money`}
                  onClick={() => sell.mutate(item.id)}
                  className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)]">
                  Resell it — earn {money(Math.max(100, Math.floor(item.priceCents / 2)))}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h4 className="mt-5 text-lg font-semibold">Place something in your {placeLabel}</h4>
      {storable.length === 0 ? (
        <p className="mt-1 text-base">Nothing to store right now.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {storable.map((item) => (
            <li key={item.id}>
              <button type="button" disabled={place.isPending}
                aria-label={`Place the ${label(item)} in my ${placeLabel}`}
                onClick={() => place.mutate({ id: item.id, place: placeKey })}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg capitalize">
                Place in {placeLabel}: {label(item)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => { setOpen(false); say(`${isHouse ? "Garage" : "Balcony storage"} closed.`); }}
        className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg">
        Close {placeLabel}
      </button>
      </>}
    </div>
  );
}

function HomePanel({
  player,
  wardrobe,
  say,
  invalidate,
  onGoOutside,
  onOpenWardrobe,
  onBalcony,
  fireplaceLit,
  onToggleFireplace,
  seaCreatures,
  breedingJournal,
  shells,
  kitchenSlot,
}: {
  player: Player;
  wardrobe: State["wardrobe"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  onGoOutside: () => void;
  onOpenWardrobe: () => void;
  onBalcony: () => void;
  fireplaceLit: boolean;
  onToggleFireplace: () => void;
  seaCreatures: State["seaCreatures"];
  breedingJournal: State["breedingJournal"];
  shells: State["shells"];
  kitchenSlot: ReactNode;
}) {
  const [temp, setTemp] = useState(String(player.temperatureF));
  const activity = useMutation({
    mutationFn: async (args: { activity: "eat" | "sleep" | "shower" | "showerheads" | "toilet" | "balcony" | "clock" | "doorbell" | "knock" | "keydoor" | "hottub" | "tub" | "pool" | "sauna" | "gym" | "elevator" | "thermostat"; temperatureF?: number }) =>
      await api.doActivity(args),
    onSuccess: async (result) => {
      await playActivitySound(result.sound, player.shoeSound);
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const seasonChange = useMutation({
    mutationFn: async (season: Player["season"]) => await api.setSeason({ season }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });

  const activities = {
    eat: ["Eat a warm meal", "Kitchen · fixes hunger"],
    sleep: ["Sleep in your bed", "Bedroom · restores energy"],
    shower: ["Take a shower — waterfall shower head", "Bathroom · your chosen waterfall shower sound, gets you fully clean"],
    showerheads: ["Take a shower — detachable double shower heads", "Bathroom · the detachable double heads, warm water from both sides"],
    tub: ["Sit in the bathtub", "Bathroom · a deep soak, as long as you like · bubbles sound"],
    toilet: ["Use the toilet and flush", "Bathroom · your chosen flush and tank filling sound"],
    doorbell: ["Hear the doorbell — a visitor is here", "Front door · your chosen wired chime doorbell"],
    knock: ["Hear a knock at the door", "Front door · knock, knock, knock — a friendly visitor"],
    keydoor: ["Open your front door with your key", "Front door · your chosen key and door sound"],
    elevator: ["Ride the elevator", "Harbor Complex — apartment complex · the building elevator, with a soft ding"],
    pool: ["Swim in the pool", "Amenities, first floor · everyone gets access · slow laps in the water"],
    hottub: ["Soak in the hot tub", "Amenities · everyone gets access · your chosen peaceful bubbles sound"],
    sauna: ["Sit in the sauna", "Amenities, first floor · everyone gets access · dry heat and steam"],
    gym: ["Work out in the gym", "Amenities, first floor · everyone gets access · treadmill and weights"],
  } as const;
  type ActivityKey = keyof typeof activities;
  const activityButton = (value: ActivityKey) => (
    <button
      key={value}
      type="button"
      disabled={activity.isPending}
      onClick={() => activity.mutate({ activity: value })}
      className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
    >
      <span className="block text-lg font-medium">{activities[value][0]}</span>
      <span className="block text-sm text-[var(--dim)]">{activities[value][1]}</span>
    </button>
  );
  const bedrooms = player.homeKind === "house" ? player.houseBedrooms : player.apartmentBedrooms;
  const isHouse = player.homeKind === "house";

  return (
    <section aria-labelledby="home-heading" className="mt-8">
      <h2 id="home-heading" className="font-display text-2xl font-semibold">
        Around your {isHouse ? "beach house" : "apartment"}
      </h2>
      <p className="mt-1 text-base leading-relaxed">{player.apartmentDescription}</p>
      <p className="mt-2 text-base leading-relaxed">
        Your home in order, room by room, so it never feels cluttered: living room, bedroom, the
        talking mirror between the bedroom and the linen closet, linen closet, bathroom,
        the aquarium right next to the bathroom, the patio door for the balcony between the
        aquarium and the kitchen, and the kitchen last. The thermostat is set to{" "}
        {player.temperatureF} degrees.
      </p>

      <h3 className="font-display mt-8 text-xl font-semibold">Walk to a room</h3>
      <p className="mt-1 text-base leading-relaxed">
        Tap a room and you walk there — about six seconds of your walking shoes — then that
        room's things are right there together, so nothing gets mixed up.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {([
          ["room-living", "Living room"],
          ...Array.from({ length: Math.max(1, bedrooms) }, (_, i) => {
            const custom = player.roomCustomizations[`bedroom-${i + 1}`];
            return [`room-bedroom-${i + 1}`, custom ? `${custom.name} — ${custom.kind}` : `Bedroom ${i + 1}`] as [string, string];
          }),
          ["room-bathroom", "Bathroom — shower and toilet together"],
          ["room-kitchen", "Kitchen — pantry, cabinets, fridge, and stove"],
          ...(isHouse ? [["room-garage", "Garage"] as [string, string]] : []),
        ] as [string, string][]).map(([targetId, label]) => (
          <button key={targetId} type="button"
            aria-label={`Walk to the ${label}`}
            onClick={async () => {
              say(`Walking to the ${label}. Listen to your ${player.wornShoes} on the floor.`);
              startWalkLoop(player.shoeSound);
              await delay(6000);
              stopWalkLoop();
              await delay(ANNOUNCE_GAP_MS);
              document.getElementById(targetId)?.focus();
              say(`You are in the ${label} now. Everything for this room is right here.`);
            }}
            className="min-h-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
            Walk to {label}
          </button>
        ))}
      </div>

      <h3 id="room-living" tabIndex={-1} className="font-display mt-8 text-xl font-semibold">Living room — your furniture goes here</h3>
      <p className="mt-1 text-base leading-relaxed">
        {wardrobe.filter((w) => w.category === "furniture" && w.homePlace !== "garage" && w.homePlace !== "balcony-storage").length > 0
          ? `Your furniture here: ${wardrobe.filter((w) => w.category === "furniture" && w.homePlace !== "garage" && w.homePlace !== "balcony-storage").map((w) => `${w.color ? `${w.color} ` : ""}${w.name.toLowerCase()}${w.placement ? ` in the ${w.placement}` : ""}`).join("; ")}.`
          : "No furniture yet — buy a piece at Comfort Overall — furniture shop and it will be delivered here automatically."}{" "}
        To repaint, change flooring or countertops, move furniture, or rename rooms, use the
        Remodel Home tab at the top — everything remodel lives there, tidy and unclumped.
      </p>
      {player.apartmentTier === "luxury" || isHouse ? (
        <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h4 className="text-lg font-semibold">Your built-in fireplace</h4>
          <p className="mt-1 text-base">
            {fireplaceLit
              ? "Your fireplace is lit — the fire is crackling warmly in the hearth, pops and snaps over a low warm hush. Cozy doesn't cover it."
              : "Your living room has a built-in fireplace. Light it and the fire crackles while you're home — the coziest sound in Marina Coast."}
          </p>
          <button
            type="button"
            onClick={onToggleFireplace}
            className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
            aria-label={fireplaceLit ? "Put out the fireplace" : "Light the fireplace"}
          >
            <span className="block text-lg font-semibold">{fireplaceLit ? "Put out the fireplace" : "Light the fireplace"}</span>
            <span className="block text-sm opacity-90">
              {fireplaceLit ? "The crackling fades and the embers go dark" : "Real crackling fire sound while it's lit"}
            </span>
          </button>
        </div>
      ) : (
        <p className="mt-3 text-base text-[var(--dim)]">
          This basic apartment doesn't have a fireplace — built-in fireplaces come with the luxury apartments
          at Harbor Complex — apartment complex. You can view them at the leasing office.
        </p>
      )}

      <h3 id="room-bedroom-1" tabIndex={-1} className="font-display mt-8 text-xl font-semibold">
        {Array.from({ length: Math.max(1, bedrooms) }, (_, i) => {
          const custom = player.roomCustomizations[`bedroom-${i + 1}`];
          return custom ? `${custom.name} (${custom.kind})` : `Bedroom ${i + 1}`;
        }).join(", ")} — {bedrooms} bedroom{bedrooms === 1 ? "" : "s"} to rename or convert in Remodel Home
      </h3>
      <p className="mt-1 text-base leading-relaxed">
        {bedrooms === 1
          ? "Your one bedroom, calm and uncluttered. Your clothing closet is here. Rename it or turn it into a nursery or another living room in the Remodel Home tab."
          : `Your ${bedrooms} bedrooms, calm and uncluttered. Your clothing closet is here. Rename any of them, or turn one into a nursery or another living room, in the Remodel Home tab.`}
      </p>
      <div className="mt-3 space-y-3">
        {activityButton("sleep")}
        <button
          type="button"
          onClick={onOpenWardrobe}
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
        >
          <span className="block text-lg font-medium">Open clothing closet</span>
          <span className="block text-sm text-[var(--dim)]">In your bedroom · clothes, shoes, bows, and brooches · then the talking mirror, then the linen closet</span>
        </button>
      </div>

      <HomeMirror player={player} say={say} />

      <h3 className="font-display mt-8 text-xl font-semibold">Linen closet — next to your bedroom</h3>
      <p className="mt-1 text-base leading-relaxed">
        Baskets, towels, tools, and useful things you own, kept here instead of scattered around.
        Casting nets equip themselves automatically when you buy them, so they are always with you
        and ready — no closet step.
      </p>
      <div className="mt-3 space-y-3">
        <button
          type="button"
          onClick={onOpenWardrobe}
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
        >
          <span className="block text-lg font-medium">Open linen closet</span>
          <span className="block text-sm text-[var(--dim)]">Baskets, towels, tools, and useful things you own · equip whatever you need, more than one item</span>
        </button>
      </div>
      {shells.length > 0 && (
        <div className="mt-4">
          <ShellsPanel shells={shells} say={say} invalidate={invalidate} />
        </div>
      )}

      <h3 id="room-bathroom" tabIndex={-1} className="font-display mt-8 text-xl font-semibold">Bathroom — shower and toilet right here together</h3>
      <p className="mt-1 text-base leading-relaxed">All the bathroom things are in the bathroom: the shower, the bathtub, and the toilet are right here together, never scattered around the home.</p>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h4 className="text-lg font-semibold">Medicine cabinet — next to the bathroom door</h4>
        <p className="mt-1 text-base">{wardrobe.filter((w)=>w.homePlace==="medicine-cabinet").length>0?`Inside: ${wardrobe.filter((w)=>w.homePlace==="medicine-cabinet").map((w)=>w.name.toLowerCase()).join(", ")}.`:"Nothing in here yet — medicines and first aid from the pharmacy — pharmacy go straight in here when you check out."}{wardrobe.filter((w)=>w.homePlace==="bathroom").length>0?` In the bathroom: ${wardrobe.filter((w)=>w.homePlace==="bathroom").map((w)=>w.name.toLowerCase()).join(", ")}.`:""}</p>
        <button type="button" className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]"
          aria-label="Open the medicine cabinet next to the bathroom door"
          onClick={()=>{const meds=wardrobe.filter((w)=>w.homePlace==="medicine-cabinet"); const bath=wardrobe.filter((w)=>w.homePlace==="bathroom"); say(`You open the medicine cabinet next to the bathroom door. ${meds.length>0?`Inside: ${meds.map((w)=>w.name.toLowerCase()).join(", ")}.`:"It is empty — buy medicines at the pharmacy and they will be put right here."}${bath.length>0?` In the bathroom: ${bath.map((w)=>w.name.toLowerCase()).join(", ")}.`:""}`);}}>
          Open the medicine cabinet
        </button>
      </div>
      <div className="mt-3 space-y-3">
        {activityButton("shower")}
        {activityButton("showerheads")}
        {activityButton("tub")}
        {activityButton("toilet")}
      </div>

      <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h3 className="font-display text-xl font-semibold">Tank — now on the Map</h3>
        <p className="mt-1 text-base">No more tank cluttering your home. The tank is public now: Map, Harbor Bay area, Go to tank — public tank. Put your catches in for everyone, take creatures out to cook.</p>
      </div>

      <h3 className="font-display mt-8 text-xl font-semibold">Patio door for the balcony — between the bathroom and the kitchen</h3>
      <div className="mt-3 space-y-3">
        <button
          type="button"
          onClick={onBalcony}
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
        >
          <span className="block text-lg font-medium">Open the patio door and step out on the balcony</span>
          <span className="block text-sm text-[var(--dim)]">Sliding glass patio door, between the bathroom and the kitchen · stay out as long as you like, close it when you're ready</span>
        </button>
      </div>

      <h3 id="room-kitchen" tabIndex={-1} className="font-display mt-8 text-xl font-semibold">Kitchen — pantry, cabinets, fridge, counter, and stove</h3>
      <div className="mt-3 space-y-3">{activityButton("eat")}</div>
      <details className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        <summary className="min-h-12 cursor-pointer text-lg font-medium">Mailbox, groceries, and more kitchen tools — tap to open</summary>
        {kitchenSlot}
      </details>

      {isHouse && (
        <>
          <h3 id="room-garage" tabIndex={-1} className="font-display mt-8 text-xl font-semibold">Garage</h3>
          <StoragePanel player={player} wardrobe={wardrobe} say={say} invalidate={invalidate} />
        </>
      )}
      <h3 className="font-display mt-8 text-xl font-semibold">Front door, building, and season</h3>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h4 className="text-lg font-semibold">Mailbox by your front door — ingredients and deliveries</h4>
        {wardrobe.filter((w) => w.homePlace === "mailbox").length > 0 ? (
          <>
            <p className="mt-1 text-base">You have mail: {wardrobe.filter((w) => w.homePlace === "mailbox").map((w) => w.name.toLowerCase()).join(", ")}.</p>
            <button type="button" className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]"
              aria-label="Grab everything from the mailbox — put away automatically in my kitchen"
              onClick={async () => { const r = await api.grabMailbox({ autoPutAway: autoPutAwayEnabled() }); say(r.narration); invalidate(); }}>
              Grab everything from the mailbox — put away automatically
            </button>
            {wardrobe.filter((w) => w.homePlace === "mailbox").map((m) => (
              <button key={m.id} type="button" className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg"
                aria-label={`Grab ${m.name} from the mailbox — put away automatically where it belongs`}
                onClick={async () => { const r = await api.grabMailbox({ id: m.id, autoPutAway: autoPutAwayEnabled() }); say(r.narration); invalidate(); }}>
                Grab {m.name} from the mailbox — put away automatically
              </button>
            ))}
          </>
        ) : (
          <p className="mt-1 text-base">No ingredient deliveries right now. When you order ingredients automatically in the kitchen, they arrive here right away and you will hear, You have mail.</p>
        )}
      </div>
      <MailboxPanel say={say} invalidate={invalidate} />
      <div className="mt-3 space-y-3">
        <button
          type="button"
          onClick={onGoOutside}
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
        >
          <span className="block text-lg font-semibold">Open the front door and go outside</span>
          <span className="block text-sm opacity-90">Front door · your key sound · then walk, Auto Walk, or borrow a car</span>
        </button>
        {activityButton("doorbell")}
        {activityButton("knock")}
        {activityButton("keydoor")}
        {activityButton("elevator")}
        {activityButton("pool")}
        {activityButton("hottub")}
        {activityButton("sauna")}
        {activityButton("gym")}
      </div>
      <form
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(temp);
          if (!Number.isFinite(value) || value < 55 || value > 90) {
            say("The thermostat takes temperatures between 55 and 90 degrees.");
            return;
          }
          activity.mutate({ activity: "thermostat", temperatureF: value });
        }}
      >
        <label htmlFor="thermostat" className="text-lg font-medium">
          Set the thermostat (degrees Fahrenheit)
        </label>
        <div className="mt-2 flex gap-2">
          <input
            {...FIELDS.doActivity.temperatureF}
            id="thermostat"
            inputMode="numeric"
            className="w-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg"
            value={temp}
            onChange={(event) => setTemp(event.target.value)}
          />
          <button type="submit" className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
            Set temperature
          </button>
        </div>
        <p className="mt-3 text-base text-[var(--dim)]">Or step it instead of typing — each tap moves the setting 2 degrees, then Set temperature applies it:</p>
        <div className="mt-2 flex gap-3">
          <button
            type="button"
            aria-label="Thermostat cooler"
            onClick={() => {
              const next = Math.max(55, (Number(temp) || player.temperatureF) - 2);
              setTemp(String(next));
              say(`Thermostat setting: ${next} degrees. Tap Set temperature to apply it.`);
            }}
            className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
          >
            − Cooler
          </button>
          <button
            type="button"
            aria-label="Thermostat warmer"
            onClick={() => {
              const next = Math.min(90, (Number(temp) || player.temperatureF) + 2);
              setTemp(String(next));
              say(`Thermostat setting: ${next} degrees. Tap Set temperature to apply it.`);
            }}
            className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
          >
            + Warmer
          </button>
        </div>
      </form>

      <fieldset className="mt-6">
        <legend className="text-lg font-medium">Change the season</legend>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(Object.keys(SEASON_LABELS) as Player["season"][]).map((value) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
            >
              <input
                type="radio"
                name="season-home"
                className="sr-only"
                value={value}
                checked={player.season === value}
                onChange={() => seasonChange.mutate(value)}
              />
              {SEASON_LABELS[value]}
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-[var(--dim)]">Pick any season, any time of year. The clothing store restocks to match.</p>
      </fieldset>
    </section>
  );
}

/** Client mirror of the server's job list (server/src/actions.ts JOBS).
 *  Pay is per shift. The Job Center job board and the Jobs list at home
 *  both render from this one list. */
const JOBS_CLIENT = [
  { id: "cashier", label: "Cashier", payCents: 6000, where: "Fresh and Go — grocery store and the shops", blurb: "Run the register, scan, take cards on the card machine, and bag with a smile." },
  { id: "shop-assistant", label: "Shop assistant", payCents: 5600, where: "the clothing store", blurb: "Help shoppers, fetch what the talking mirror suggests, and keep the racks lovely." },
  { id: "truck-driver", label: "Truck driver", payCents: 8500, where: "the roads around town", blurb: "Drive diesel trucks full of deliveries. Choose to drive to the destination yourself, or automatically be there. A commercial license from the DMV is the trucker's license for this work." },
  { id: "delivery-driver", label: "Delivery driver", payCents: 6800, where: "all over town", blurb: "An Amazon-style delivery person: load the van, follow the route, and bring packages to doors." },
  { id: "doctor", label: "Doctor", payCents: 24000, where: "the hospital", blurb: "See patients, listen carefully, and help people feel better." },
  { id: "veterinarian", label: "Veterinarian", payCents: 18000, where: "the hospital pet area", blurb: "Be the animal doctor in the hospital pet area: checkups for sick animals, gentle treatment for minor illnesses like sneezing, and shots and vaccinations — and tell every player when their pet's shots are due." },
  { id: "nurse", label: "Nurse", payCents: 14000, where: "the hospital", blurb: "Care for patients ward by ward — checks, comfort, and calm." },
  { id: "cleaner", label: "Cleaner", payCents: 6000, where: "the hospital", blurb: "Keep every hospital room safe and spotless; the work that makes all the other work possible." },
  { id: "janitor", label: "Janitor", payCents: 5800, where: "the hospital", blurb: "The hospital's janitor: floors, halls, and waiting rooms kept gleaming and safe." },
  { id: "daycare-teacher", label: "Daycare worker", payCents: 6400, where: "Little Snowflakes Daycare", blurb: "Stories, songs, snacks, and nap time with the little ones." },
  { id: "chef", label: "Chef", payCents: 9000, where: "the restaurant and café kitchens", blurb: "Cook table orders step by step — patty on the grill, fries, drinks — and hand the tray to the server." },
  { id: "server", label: "Restaurant server", payCents: 5600, where: "the restaurant, the café, and the bakery", blurb: "Seat customers, take orders, cook, serve, and run the card machine — worked hands-on inside the restaurant, café, or bakery." },
  { id: "barista", label: "Barista", payCents: 5400, where: "the café", blurb: "Steam the milk, pour mochas and boba, and learn every regular's usual at the pet-friendly café." },
  { id: "baker", label: "Baker", payCents: 6200, where: "the bakery", blurb: "Up before dawn at the Mexican-style bakery: conchas, churros, pan dulce, cakes to order, and the counter. Counter shifts pay $20.00 for every two customers you serve." },
  { id: "librarian", label: "Librarian", payCents: 6600, where: "the library", blurb: "Run the desk: check books in and out, run the braille shelves, recommend the perfect story." },
  { id: "bank-teller", label: "Bank teller", payCents: 7000, where: "Harbor Bank — bank", blurb: "Welcome customers at Harbor Bank, handle accounts and cards, and read every number aloud, carefully." },
  { id: "music-assistant", label: "Music shop assistant", payCents: 5800, where: "the music shop", blurb: "Polish the brass, tune the strings, and help players find their instrument." },
  { id: "city-hall-clerk", label: "Job Center clerk", payCents: 7200, where: "Job Center — job center", blurb: "Keep Marina Coast working from the Job Center: job postings, ID cards, driver's licenses, and a friendly front desk for the whole beach town." },
  { id: "beach-cleaner", label: "Beach cleaner", payCents: 2500, where: "the beach at Harbor Bay", blurb: "Clean the beach at Harbor Bay — litter picked up, sand raked smooth, shore left beautiful. Pays $25.00 for every 10 minutes. Work it hands-on at the beach." },
  { id: "hospital-supply-manager", label: "Hospital supply manager", payCents: 8000, where: "Marina Coast Hospital — hospital", blurb: "Watch hospital supplies, spot what is running low like Tylenol, and place the order." },
  { id: "pet-shop-worker", label: "Pet shop worker", payCents: 7200, where: "the pet shop", blurb: "Hands-on at the pet shop: clean the cat, dog, bunny, bird, and turtle areas, and clean the fish tanks and aquarium step by step, filter included. $12.00 for every area you finish." },
] as const;
type JobClientId = (typeof JOBS_CLIENT)[number]["id"];

function JobsPanel({ player, say, invalidate, heading }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void; heading: string }) {
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const apply = useMutation({
    mutationFn: async (jobId: JobClientId) => await api.applyForJob({ jobId }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const work = useMutation({
    mutationFn: async (mode?: "self" | "auto") => await api.workShift(mode ? { mode } : {}),
    onSuccess: async (result) => {
      await playActivitySound(result.sound, player.shoeSound);
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  return (
    <div>
      <h3 className="font-display text-xl font-semibold">{heading}</h3>
      <p className="mt-1 text-base text-[var(--dim)]">
        {player.currentJobLabel
          ? `Your job right now: ${player.currentJobLabel}. Tap Clock in to work your shift. Apply for a different job any time — the new one replaces the old, and then its button says Clock in too.`
          : "You don't have a job yet. Pick a posting, tap Apply, and the job is yours — then Clock in to work shifts and earn."}
      </p>
      {player.currentJob && player.currentJob !== "server" && player.currentJob !== "truck-driver" && player.currentJob !== "pet-shop-worker" && player.currentJob !== "beach-cleaner" && (
        <button type="button" onClick={() => work.mutate(undefined)} className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
          <span className="block text-lg font-semibold">Clock in — {player.currentJobLabel} shift</span>
          <span className="block text-sm opacity-90">Four hours of work — the pay lands in your account when the shift ends</span>
        </button>
      )}
      {player.currentJob === "truck-driver" && (
        <div className="mt-3 space-y-3">
          <button type="button" onClick={() => work.mutate("self")} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
            <span className="block text-lg font-semibold">Clock in — truck shift, drive myself</span>
            <span className="block text-sm opacity-90">You drive the diesel truck to the destination yourself</span>
          </button>
          <button type="button" onClick={() => work.mutate("auto")} className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
            <span className="block text-lg font-medium">Clock in — truck shift, Auto, be there automatically</span>
            <span className="block text-sm text-[var(--dim)]">Auto · the driving happens for you and you arrive at the destination</span>
          </button>
        </div>
      )}
      {player.currentJob === "server" && (
        <p className="mt-3 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-base">
          Server shifts are hands-on: go to the restaurant, the café, or the bakery and use the "Work a serving shift" panel there — you'll seat customers, take orders, cook, serve, and run the card machine yourself.
        </p>
      )}
      {player.currentJob === "pet-shop-worker" && (
        <p className="mt-3 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-base">
          Pet shop shifts are hands-on: go to the pet shop and use the "Work at the pet shop" panel there — clean each animal area and the fish tanks step by step, filter included, and earn $12.00 for every area you finish.
        </p>
      )}
      <ul className="mt-4 space-y-3">
        <JobDepth jobLabel={player.currentJobLabel} say={say} /><SideQuests say={say} />{(player.currentJob==="truck-driver"||player.currentJob==="delivery-driver")&&<TruckInteractive say={say} invalidate={invalidate} />}{JOBS_CLIENT.map((job) => (
          <li key={job.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-lg font-medium">{job.label} — {job.id === "pet-shop-worker" ? "$12.00 for every area you clean" : job.id === "baker" ? "$20.00 for every two counter customers" : `${money(job.payCents)} per shift`}</p>
            <p className="mt-1 text-base text-[var(--dim)]">Workplace: {job.where}. {job.blurb}</p>
            {player.currentJob === job.id ? (
              <button type="button"
                aria-label={`Clock in to my ${job.label} shift at ${job.where}`}
                onClick={() => {
                  if (["server", "pet-shop-worker", "beach-cleaner", "baker"].includes(job.id)) {
                    say(`This is your job. Go to ${job.where} and tap Clock in there to work your hands-on shift.`);
                  } else if (job.id === "truck-driver") {
                    say("This is your job. Use the Clock in truck buttons at the top of this list — drive myself, or Auto.");
                  } else {
                    work.mutate(undefined);
                  }
                }}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
                Clock in — {job.label} (your job)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => apply.mutate(job.id)}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
                aria-label={`Apply for the ${job.label} job at ${job.where}${job.id === "pet-shop-worker" ? ", $12.00 for every area you clean" : job.id === "baker" ? ", $20.00 for every two counter customers" : `, ${money(job.payCents)} per shift`}`}
              >
                Apply for {job.label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const QUESTS_CLIENT = [
  { id: "starter-welcome", title: "Welcome to Marina Coast — starter quest", rewardCents: 5000, place: "home", goLabel: "Go home", description: "Pick your character and move in — this starter quest gives you $50 as soon as you start, paid automatically. Everybody starts in a basic one-bedroom apartment and works toward bigger places." },
  { id: "bank-card", title: "Get your bank card and earn $200", rewardCents: 20000, place: "bank", goLabel: "Go to Harbor Bank — bank", description: "Tap Go to Harbor Bank — bank and the game takes you there. Tap Get my debit card — it is free — and the $200 welcome bonus is paid automatically. The ATM next to Harbor Bank transfers money onto your card and lets you withdraw cash." },
  { id: "first-job", title: "Apply for your first job and earn $75", rewardCents: 7500, place: "cityhall", goLabel: "Go to Job Center — job center", description: "Tap Go to Job Center — job center, or apply from the Jobs list at home. The $75 signing bonus is paid automatically when you hold a job." },
  { id: "cook-a-meal", title: "Buy groceries and cook a meal and earn $40", rewardCents: 4000, place: "grocery", goLabel: "Go to Fresh and Go — grocery store", description: "Tap Go to Fresh and Go — grocery store, buy food, bring it home, and cook a meal in your kitchen. The $40 is paid automatically." },
  { id: "dmv-id", title: "Get your ID at the Job Center and earn $50", rewardCents: 5000, place: "cityhall", goLabel: "Go to Job Center — job center", description: "Tap Go to Job Center — job center and get your ID card there. You can get your driver's license there too. The $50 is paid automatically." },
  { id: "visit-park", title: "Go to the park and earn $25", rewardCents: 2500, place: "park", goLabel: "Go to the park", description: "Tap Go to the park and the game takes you there and walks you in. The $25 is paid automatically." },
] as const;
type QuestClientId = (typeof QUESTS_CLIENT)[number]["id"];

function questReady(id: QuestClientId, player: Player, wardrobe: State["wardrobe"]): boolean {
  switch (id) {
    case "starter-welcome": return true;
    case "bank-card": return player.hasDebitCard || wardrobe.some((w) => w.name.toLowerCase().includes("bank account"));
    case "first-job": return player.currentJob !== null;
    case "cook-a-meal": return player.mealsCooked >= 1;
    case "dmv-id": return player.hasId || wardrobe.some((w) => w.name.toLowerCase().includes("id card"));
    case "visit-park": return player.parkVisits >= 1;
  }
}

function QuestsPanel({ player, wardrobe, completedQuestIds, smallQuests, say, invalidate, onGo }: { player: Player; wardrobe: State["wardrobe"]; completedQuestIds: string[]; smallQuests: State["smallQuests"]; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void; onGo: (place: string) => void }) {
  const claim = useMutation({
    mutationFn: async (questId: QuestClientId) => await api.completeQuest({ questId }),
    onSuccess: async (result) => {
      await playFanfare();
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: () => invalidate(),
    onSettled: invalidate,
  });
  const claimSmall = useMutation({
    mutationFn: async (questId: string) => await api.claimSmallQuest({ questId }),
    onSuccess: async (result) => {
      await playFanfare();
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: () => invalidate(),
    onSettled: invalidate,
  });
  // Money pays AUTOMATICALLY the moment a quest is complete (Selena,
  // 2026-12-29) — no Claim button. Go-to-place quests pay on walking
  // in (server recordVisit); every other ready quest pays itself here
  // as soon as Quests sees it ready. Each id fires once per mount.
  const autoPaidRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const quest of QUESTS_CLIENT) {
      if (completedQuestIds.includes(quest.id)) continue;
      if (quest.id === "visit-park") continue; // pays on walking in
      if (!questReady(quest.id, player, wardrobe)) continue;
      if (autoPaidRef.current.has(quest.id)) continue;
      autoPaidRef.current.add(quest.id);
      claim.mutate(quest.id);
    }
    for (const smallQuest of smallQuests) {
      if (smallQuest.claimed || !smallQuest.ready) continue;
      if (autoPaidRef.current.has(smallQuest.id)) continue;
      autoPaidRef.current.add(smallQuest.id);
      claimSmall.mutate(smallQuest.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedQuestIds, smallQuests, player, wardrobe]);
  const current = QUESTS_CLIENT.find((q) => !completedQuestIds.includes(q.id));
  return (
    <section aria-labelledby="quests-heading" className="mt-6">
      <h2 id="quests-heading" className="font-display text-2xl font-semibold">Quests — earn money</h2>
      <p className="mt-1 text-base leading-relaxed">
        Every quest has a Go button. Tap Go to the bank, Go to the bakery, or Go
        to a specific store, and the game takes you there and walks you in. Right when you
        complete the quest, the money is paid automatically — there is no Claim button.
      </p>
      <p className="mt-2 text-base leading-relaxed">
        {current
          ? `Your current starter quest: ${current.title} — reward ${money(current.rewardCents)}. ${current.description}`
          : "You've completed every starter quest. Marina Coast is proud of you — the city is yours now: work, shop, cook, and live."}
      </p>
      <p className="mt-3 text-base leading-relaxed">Today's three little quests — new ones every day, all kinds: go to the bakery, go to a specific store, cook, read, and more, so you learn every place and keep adding money.</p>
      {smallQuests.map((smallQuest, i) => (
        <div key={smallQuest.id} className="mt-4 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4">
          <p className="text-lg font-semibold">Today's quest {i + 1} of {smallQuests.length}: {smallQuest.title} — reward {money(smallQuest.rewardCents)}</p>
          <p className="mt-1 text-base leading-relaxed">{smallQuest.description}</p>
          {smallQuest.claimed ? (
            <p className="mt-2 text-base font-medium">Completed — {money(smallQuest.rewardCents)} paid automatically. Nice work.</p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onGo(smallQuest.place)}
                className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
                aria-label={`${smallQuest.goLabel} — quest ${i + 1}: ${smallQuest.title}, earn ${money(smallQuest.rewardCents)}, paid automatically when you complete it`}
              >
                {smallQuest.goLabel} — earn {money(smallQuest.rewardCents)}
              </button>
              <p className="mt-2 text-base">{smallQuest.ready ? "Done — your money is being paid automatically." : "Tap Go and the game takes you there. The money pays automatically when you complete it."}</p>
            </>
          )}
        </div>
      ))}
      <h3 className="font-display mt-8 text-xl font-semibold">Starter quests</h3>
      <ul className="mt-3 space-y-3">
        {QUESTS_CLIENT.map((quest) => {
          const done = completedQuestIds.includes(quest.id);
          const ready = !done && questReady(quest.id, player, wardrobe);
          return (
            <li key={quest.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="text-lg font-medium">Quest: {quest.title} — reward {money(quest.rewardCents)}</p>
              <p className="mt-1 text-base text-[var(--dim)]">{quest.description}</p>
              {done ? (
                <p className="mt-2 text-base font-medium">Completed — reward paid automatically. Nice work.</p>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onGo(quest.place)}
                    className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
                    aria-label={`${quest.goLabel} — quest: ${quest.title}, earn ${money(quest.rewardCents)}, paid automatically when you complete it`}
                  >
                    {quest.goLabel} — earn {money(quest.rewardCents)}
                  </button>
                  <p className="mt-2 text-base">{ready ? "Done — your money is being paid automatically." : "Tap Go and the game takes you there. The money pays automatically when you complete it."}</p>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ApartmentsPanel({ player, say, invalidate }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const units = useQuery({ queryKey: ["apartments"], queryFn: () => api.viewApartments({}) });
  const homes = useQuery({
    queryKey: ["home-labels"],
    queryFn: () => api.listHomes({ deviceSecret: phoneDeviceSecret() }),
  });
  const myHome = homes.data?.me;
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const move = useMutation({
    mutationFn: async (unitKey: "b1" | "b2" | "b3" | "l1" | "l2" | "l3") => await api.switchApartment({ unitKey }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const payRent = useMutation({
    mutationFn: async () => await api.payRent({}),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  return (
    <div>
      <h3 className="font-display text-xl font-semibold">Harbor Complex — apartment complex</h3>
      <p className="mt-1 text-base leading-relaxed">
        {myHome
          ? <>Your home is labeled <strong>{myHome.homeLabel} — {myHome.username} lives here, this is you</strong>. </>
          : <>Your home — {player.name} lives here, this is you. </>}
        Your apartment now: {player.apartmentDescription}
      </p>
      <button type="button" onClick={() => payRent.mutate()} className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
        <span className="block text-lg font-semibold">Pay rent — {player.firstMonthFree ? "first month free" : money(player.rentCents)}</span>
        <span className="block text-sm opacity-90">
          {player.firstMonthFree
            ? "Your first month is free — tapping just starts it, and you pay $0"
            : `One tap pays this month${player.petDepositPaid ? ", plus $50 pet rent per pet" : ""}. No forms, no fuss`}
        </span>
      </button>
      <h4 className="mt-6 text-lg font-semibold">Available apartments — view before you rent</h4>
      <p className="mt-1 text-base text-[var(--dim)]">
        Basic apartments are on floors 1 and 2; luxury on floors 3 and 4 — no middle tier. Moving in takes a simple deposit of one month's rent. Every apartment is over 800 square feet, with tile floors and no carpet.
      </p>
      {units.isPending && <p className="mt-3 text-base">Asking the leasing office…</p>}
      {units.error && (
        <p className="mt-3 text-base" role="alert">
          The apartment list couldn't be loaded.{" "}
          <button type="button" className="underline" onClick={() => units.refetch()}>Try again</button>
        </p>
      )}
      <ul className="mt-3 space-y-3">
        {units.data?.units.map((unit) => (
          <li key={unit.key} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-lg font-medium capitalize">
              Available {unit.tier} apartment at Harbor Complex — floor {unit.floor}, {unit.bedrooms} bedroom{unit.bedrooms === 1 ? "" : "s"}, {money(unit.rentCents)} a month — nobody lives here yet
            </p>
            <p className="mt-1 text-base leading-relaxed">{unit.description}</p>
            <button
              type="button"
              onClick={() => move.mutate(unit.key as "b1" | "b2" | "b3" | "l1" | "l2" | "l3")}
              className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              aria-label={`Move into this available ${unit.tier} apartment at Harbor Complex, floor ${unit.floor}, ${unit.bedrooms} bedroom${unit.bedrooms === 1 ? "" : "s"}, nobody lives here yet — deposit ${money(unit.rentCents)}`}
            >
              Move into this apartment — deposit {money(unit.rentCents)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The kitchen, last in the home layout: pantry/fridge/counter,
 *  cooking from groceries, and experimenting at the stove. Moved out
 *  of Your life so the home reads room by room in order. */
function KitchenSection({ player, wardrobe, petList, say, invalidate }: {
  player: Player;
  wardrobe: State["wardrobe"];
  petList: Pet[];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const [experimentIds, setExperimentIds] = useState<number[]>([]);
  const cook = useMutation({
    mutationFn: async (id: number) => await api.cookMeal({ foodItemId: id }),
    onSuccess: async (result) => { await playActivitySound(result.sound, player.shoeSound); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const clean = useMutation({
    mutationFn: async (area: "floors" | "shower" | "bathroom") => await api.cleanHome({ area }),
    onSuccess: async (result) => { await playActivitySound(result.sound, player.shoeSound); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const experiment = useMutation({
    mutationFn: async (ids?: number[]) => await api.experimentCook({ ingredientIds: ids ?? experimentIds }),
    onSuccess: async (result) => { await playActivitySound(result.sound, player.shoeSound); await delay(ANNOUNCE_GAP_MS); say(result.narration); setExperimentIds([]); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const foods = wardrobe.filter((w) => w.category === "food");
  return (
    <>
      <KitchenPanel
        wardrobe={wardrobe}
        petList={petList}
        say={say}
        cook={(id) => cook.mutate(id)}
        experiment={(ids) => experiment.mutate(ids)}
        clean={(area) => clean.mutate(area)}
        invalidate={invalidate}
      />

      <KitchenInteractive wardrobe={wardrobe} say={say} invalidate={invalidate} />
      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Cook from your groceries</h3>
        <p className="mt-1 text-base text-[var(--dim)]">Meals you've cooked at home so far: {player.mealsCooked}. Cooking uses up one food you bought and fills you up properly.</p>
        {foods.length === 0 ? (
          <p className="mt-2 text-base">No groceries at home yet. Buy food at Fresh and Go — grocery store, check out, and it will be here waiting to cook.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {foods.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => cook.mutate(item.id)} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg" aria-label={`Cook a meal with the ${item.name.toLowerCase()}`}>
                  Cook a meal with the {item.name.toLowerCase()}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h4 className="text-lg font-semibold">Experiment at the stove — mix anything</h4>
          <p className="mt-1 text-base text-[var(--dim)]">
            Cooking freedom: tick as many of your groceries as you want — no limit — then mix them and see what happens. Some
            combinations invent brand-new dishes — discovered recipes are saved below, forever — and every
            experiment grows your cooking knowledge. The picked ingredients get used up either way.
          </p>
          {foods.length === 0 ? (
            <p className="mt-2 text-base">No groceries to experiment with yet.</p>
          ) : (
            <>
              <div className="mt-3 space-y-2">
                {foods.map((item) => (
                  <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-lg">
                    <input
                      type="checkbox"
                      className="h-6 w-6"
                      checked={experimentIds.includes(item.id)}
                      aria-label={`Use the ${item.name.toLowerCase()} in my experiment`}
                      onChange={(event) => {
                        setExperimentIds((prev) =>
                          event.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id),
                        );
                      }}
                    />
                    {item.name}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-base">Picked for the pan: {experimentIds.length} ingredient{experimentIds.length === 1 ? "" : "s"} — as many as you want, no limit.</p>
              <button
                type="button"
                disabled={experiment.isPending}
                onClick={() => {
                  if (experimentIds.length < 1) { say("Tick at least one ingredient first — as many as you want, no limit."); return; }
                  experiment.mutate(experimentIds);
                }}
                className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]"
              >
                Mix them and see what happens
              </button>
            </>
          )}
        </div>
      </div>

    </>
  );
}

function LifePanel({ player, wardrobe, childList, childRequests, petList, learnedFacts, discoveredRecipes, say, invalidate, onOpenPeople, onOpenPhone }: { player: Player; wardrobe: State["wardrobe"]; childList: Child[]; childRequests: State["childRequests"]; petList: Pet[]; learnedFacts: State["learnedFacts"]; discoveredRecipes: State["discoveredRecipes"]; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void; onOpenPeople: () => void; onOpenPhone: () => void }) {
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const [apartmentsOpen, setApartmentsOpen] = useState(false);
  const [roommateNameError, setRoommateNameError] = useState("");
  const [allowanceInputs, setAllowanceInputs] = useState<Record<number, string>>({});
  const [friendUsernames, setFriendUsernames] = useState<Record<number, string>>({});
  const [friendChildNames, setFriendChildNames] = useState<Record<number, string>>({});
  const [roommateNameInput, setRoommateNameInput] = useState("");
  const clean = useMutation({
    mutationFn: async (area: "floors" | "shower" | "bathroom") => await api.cleanHome({ area }),
    onSuccess: async (result) => { await playActivitySound(result.sound, player.shoeSound); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const laundry = useMutation({
    mutationFn: async () => await api.doLaundry({}),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const familyMut = useMutation({
    mutationFn: async (run: () => Promise<{ narration: string }>) => await run(),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const roommateMut = useMutation({
    mutationFn: async () => await api.inviteRoommate({ name: roommateNameInput.trim() }),
    onSuccess: (result) => { say(result.narration); setRoommateNameInput(""); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const visitor = useMutation({
    mutationFn: async (args: { mode: "invite" | "serve" | "hangout"; foodItemId?: number }) => await api.hostVisitor(args),
    onSuccess: async (result) => { await playActivitySound(result.sound, player.shoeSound); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const readBook = useMutation({
    mutationFn: async (topic: "history" | "cooking" | "science" | "music" | "gardening") => await api.readBook({ topic }),
    onSuccess: async (result) => { await playBookOpen(); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const foods = wardrobe.filter((w) => w.category === "food");
  const dirtText = player.floorDirtiness <= 10 ? "spotless" : player.floorDirtiness <= 35 ? "a little dusty from coming and going" : player.floorDirtiness <= 65 ? "noticeably dirty — footprints on the tile" : "filthy — time for a good mop";
  return (
    <section aria-labelledby="life-heading" className="mt-10">
      <h2 id="life-heading" className="font-display text-2xl font-semibold">Your life in Marina Coast</h2>
      <p className="mt-1 text-base text-[var(--dim)]">Jobs, cleaning, laundry, family, pets, visitors, and your apartment. Cooking lives in your kitchen, at the end of your home layout above.</p>

      <div className="mt-6">
        <JobsPanel player={player} say={say} invalidate={invalidate} heading="Jobs — apply and work shifts" />
      </div>

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Your knowledge — read and learn</h3>
        <p className="mt-1 text-base text-[var(--dim)]">
          Reading makes you smarter, book by book. Each book teaches you a real fact in its subject and raises
          that knowledge by one. Facts and discovered recipes are saved here. You can also read at the library
          and at Supreme Reads — bookstore.
        </p>
        <ul className="mt-3 space-y-1 text-lg">
          {(
            [
              ["History", player.knowledge.history],
              ["Cooking", player.knowledge.cooking],
              ["Science", player.knowledge.science],
              ["Music", player.knowledge.music],
              ["Gardening", player.knowledge.gardening],
            ] as const
          ).map(([label, level]) => (
            <li key={label}>
              {label} knowledge: {level} — {level === 0 ? "just starting out" : level < 3 ? "learning the ropes" : level < 6 ? "getting knowledgeable" : "a real expert in the making"}
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-3">
          {(
            [
              ["history", "Read a history book", "Turning Points — real moments that changed the world"],
              ["cooking", "Read a cookbook", "The Patient Cook — technique that makes everything taste better"],
              ["science", "Read a science book", "The Curious Universe — wonders, explained plainly"],
              ["music", "Read a music book", "Listening Deeply — how music really works"],
              ["gardening", "Read a gardening book", "The Year-Round Garden — grow things with confidence"],
            ] as const
          ).map(([topic, label, hint]) => (
            <button
              key={topic}
              type="button"
              disabled={readBook.isPending}
              onClick={() => readBook.mutate(topic)}
              className="min-h-13 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
              aria-label={`${label}: ${hint}`}
            >
              <span className="block text-lg font-medium">{label}</span>
              <span className="block text-sm text-[var(--dim)]">{hint} · your chosen book sound plays first</span>
            </button>
          ))}
        </div>
        {learnedFacts.length > 0 && (
          <p className="mt-2 text-base">Intelligence by subject: {[...new Set(learnedFacts.map((f) => f.topic))].sort().map((t) => `${t} ${learnedFacts.filter((f) => f.topic === t).length}`).join(", ")}. Reading is endless — every fact grows that subject.</p>
        )}
        {learnedFacts.length > 0 && (
          <>
            <h4 className="mt-5 text-lg font-semibold">Facts you've learned</h4>
            <ul className="mt-2 space-y-2">
              {learnedFacts.map((fact) => (
                <li key={fact.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base leading-relaxed">
                  <span className="font-medium capitalize">{fact.topic}: </span>
                  {fact.text}
                </li>
              ))}
            </ul>
          </>
        )}
        {discoveredRecipes.length > 0 && (
          <>
            <h4 className="mt-5 text-lg font-semibold">Recipes you've discovered</h4>
            <ul className="mt-2 space-y-2">
              {discoveredRecipes.map((recipe) => (
                <li key={recipe.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base leading-relaxed">
                  <span className="font-medium">{recipe.name}</span> — made from {recipe.ingredients}.
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Cleaning and laundry</h3>
        <p className="mt-1 text-base">Your tile floors are {dirtText} ({player.floorDirtiness} of 100 dirty). Coming and going tracks the street in — just like real floors.</p>
        <div className="mt-3 space-y-3">
          <button type="button" onClick={() => clean.mutate("floors")} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">Mop the tile floors<span className="block text-sm font-normal text-[var(--dim)]">Needs cleaning supplies from Fresh and Go — grocery store</span></button>
          <button type="button" onClick={() => clean.mutate("shower")} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">Clean the shower<span className="block text-sm font-normal text-[var(--dim)]">Scrub the waterfall shower until it sparkles</span></button>
          <button type="button" onClick={() => clean.mutate("bathroom")} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">Clean the bathroom<span className="block text-sm font-normal text-[var(--dim)]">Both double sinks, mirror, and all</span></button>
        </div>
        <p className="mt-4 text-base">
          Laundry basket: {player.dirtyClothes === 0 ? "empty — nice." : `${player.dirtyClothes} outfit${player.dirtyClothes === 1 ? "" : "s"} waiting to wash.`}{" "}
          {player.laundryBasket ? `Your basket: the ${player.laundryBasket}.` : "You don't own a laundry basket yet — Fresh and Go — grocery store and Comfort Overall — furniture shop sell rolling and carry baskets."}{" "}
          Clothes land in the basket when you shower or change — that's your signal it's time to change.
        </p>
        <button type="button" onClick={() => laundry.mutate()} className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
          Do the laundry{player.apartmentTier === "luxury" ? " — free, in your own washer and dryer" : " — $10 a load at the shared laundromat"}
        </button>
      </div>

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Family and pets</h3>
        <p className="mt-1 text-base leading-relaxed">
          Adopt infants, toddlers, pre-teens, and teens at the Marina Family Center — adoption center on
          the Map, in City services and family — each child described by age, looks, and ethnicity.
          Kids 12 and older can have an allowance and ask you yes or no before buying things. Kids
          can play together with friends' kids at the park or the beach, and you are always told
          where your child is and who they are with.
        </p>
        {childRequests.length > 0 && (
          <div className="mt-4 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4">
            <h4 className="text-lg font-semibold">Shopping requests waiting for your answer</h4>
            <ul className="mt-3 space-y-3">
              {childRequests.map((req) => (
                <li key={req.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <p className="text-lg">{req.childName} asks: "Can I please buy {req.itemName}? It costs {money(req.priceCents)}."</p>
                  <div className="mt-2 flex gap-3">
                    <button type="button" disabled={familyMut.isPending} onClick={() => familyMut.mutate(() => api.respondShoppingRequest({ requestId: req.id, approve: true }))} aria-label={`Yes — ${req.childName} may buy ${req.itemName} for ${money(req.priceCents)}`} className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">Yes — buy it</button>
                    <button type="button" disabled={familyMut.isPending} onClick={() => familyMut.mutate(() => api.respondShoppingRequest({ requestId: req.id, approve: false }))} aria-label={`No — ${req.childName} may not buy ${req.itemName} this time`} className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg font-semibold">No — not this time</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {childList.length === 0 ? (
          <p className="mt-2 text-base">No children yet. Family lives right here in the same city — the Marina Family Center — adoption center, daycare for the little ones, playdates at the park and beach, all of it.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {childList.map((c) => (
              <li key={c.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
                <p className="text-lg font-medium">
                  {c.name}, age {c.age}{c.ethnicity ? `, ${c.ethnicity}` : ""}
                  {c.lookDescription ? <span className="block text-base font-normal">Looks: {c.lookDescription}.</span> : null}
                  <span className="block text-base font-normal">
                    Right now: {c.name} is {c.whereabouts}{c.withWhom ? `, playing with ${c.withWhom}` : ", with you"}.
                  </span>
                  {c.age >= 12 && (
                    <span className="block text-base font-normal">
                      Allowance: {c.allowanceCents > 0 ? `${money(c.allowanceCents)} a week` : "not set yet"} · {c.name} has {money(c.allowanceBalanceCents)} saved.
                    </span>
                  )}
                </p>
                <div className="mt-3 space-y-2">
                  <button type="button" disabled={familyMut.isPending} onClick={() => familyMut.mutate(() => api.childWhereabouts({ childId: c.id }))} aria-label={`Where is ${c.name} right now, and who is ${c.name} with?`} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg font-medium">
                    Where is {c.name} right now?
                  </button>
                  {c.withWhom && (
                    <button type="button" disabled={familyMut.isPending} onClick={() => familyMut.mutate(() => api.bringChildHome({ childId: c.id }))} aria-label={`Bring ${c.name} home from the playdate`} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg font-medium">
                      Bring {c.name} home
                    </button>
                  )}
                </div>
                <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                  <p className="text-lg font-medium">Play together with a friend's kid</p>
                  <label htmlFor={`friend-username-${c.id}`} className="mt-2 block text-base font-medium">Your friend's username</label>
                  <input id={`friend-username-${c.id}`} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg" value={friendUsernames[c.id] ?? ""} onChange={(e) => setFriendUsernames((prev) => ({ ...prev, [c.id]: e.target.value }))} autoComplete="off" maxLength={40} />
                  <label htmlFor={`friend-child-${c.id}`} className="mt-3 block text-base font-medium">Their child's name</label>
                  <input id={`friend-child-${c.id}`} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg" value={friendChildNames[c.id] ?? ""} onChange={(e) => setFriendChildNames((prev) => ({ ...prev, [c.id]: e.target.value }))} autoComplete="off" maxLength={30} />
                  <div className="mt-3 flex gap-3">
                    {(["park", "beach"] as const).map((place) => (
                      <button
                        key={place}
                        type="button"
                        disabled={familyMut.isPending}
                        aria-label={`${c.name} plays with my friend's kid at the ${place}`}
                        onClick={() => {
                          const friendUsername = (friendUsernames[c.id] ?? "").trim();
                          const friendChildName = (friendChildNames[c.id] ?? "").trim();
                          if (!friendUsername || !friendChildName) {
                            say(`Type your friend's username and their child's name first, then ${c.name} can play together with them at the ${place} — and you will be told exactly where ${c.name} is and who ${c.name} is with.`);
                            return;
                          }
                          familyMut.mutate(() => api.childPlaydate({ childId: c.id, place, friendUsername, friendChildName }));
                        }}
                        className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
                      >
                        Play at the {place}
                      </button>
                    ))}
                  </div>
                </div>
                {c.age >= 12 && (
                  <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                    <p className="text-lg font-medium">Allowance — {c.name} is 12 or older</p>
                    <label htmlFor={`allowance-${c.id}`} className="mt-2 block text-base font-medium">Weekly allowance for {c.name}, in dollars</label>
                    <div className="mt-1 flex gap-2">
                      <input id={`allowance-${c.id}`} inputMode="numeric" type="number" min={0} max={200} step={1} className="w-28 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-lg" value={allowanceInputs[c.id] ?? String(Math.round(c.allowanceCents / 100))} onChange={(e) => setAllowanceInputs((prev) => ({ ...prev, [c.id]: e.target.value }))} />
                      <button type="button" disabled={familyMut.isPending} aria-label={`Set ${c.name}'s weekly allowance`} onClick={() => {
                        const amount = Number(allowanceInputs[c.id] ?? Math.round(c.allowanceCents / 100));
                        if (!Number.isInteger(amount) || amount < 0 || amount > 200) { say("Allowance is a whole number of dollars, from 0 to 200 a week."); return; }
                        familyMut.mutate(() => api.setAllowance({ childId: c.id, amountDollars: amount }));
                      }} className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium">Set allowance</button>
                    </div>
                    <button type="button" disabled={familyMut.isPending} onClick={() => familyMut.mutate(() => api.giveAllowance({ childId: c.id }))} aria-label={`Give ${c.name} this week's allowance`} className="mt-2 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
                      Give {c.name} this week's allowance{c.allowanceCents > 0 ? ` — ${money(c.allowanceCents)}` : ""}
                    </button>
                    <button type="button" disabled={familyMut.isPending} onClick={() => familyMut.mutate(() => api.childShoppingRequest({ childId: c.id }))} aria-label={`${c.name} asks to buy something — you answer yes or no`} className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium">
                      {c.name} asks to buy something — you answer yes or no
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {petList.length > 0 && (
          <ul className="mt-4 space-y-1 text-lg">
            {petList.map((pt) => (<li key={pt.id}>{pt.name} the {pt.kind} — {pt.healthText}</li>))}
          </ul>
        )}
        <p className="mt-3 text-base leading-relaxed">
          To adopt a pet, go to the pet shop on the Map — naming your pet happens there, when you
          actually adopt. To welcome a child, go to the Marina Family Center — adoption center on the
          Map — naming happens there, when you actually adopt. Nothing to name pops up at home.
        </p>
      </div>

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Roommate and visitors</h3>
        {player.roommateName ? (
          <p className="mt-1 text-base">{player.roommateName} lives here with you as your roommate.</p>
        ) : (
          <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <label htmlFor="roommate-name" className="text-lg font-medium">Invite a roommate to move in — their name</label>
            <input {...FIELDS.inviteRoommate.name} id="roommate-name" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" value={roommateNameInput} onChange={(e) => setRoommateNameInput(e.target.value)} autoComplete="off" />
            {roommateNameError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{roommateNameError}</p>}
            <button
              type="button"
              onClick={() => { if (!roommateNameInput.trim()) { setRoommateNameError("Give your roommate a name first."); return; } setRoommateNameError(""); roommateMut.mutate(); }}
              className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
            >
              Invite them to move in
            </button>
          </div>
        )}
        <div className="mt-3 space-y-3">
          <button type="button" onClick={() => visitor.mutate({ mode: "invite" })} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">Invite a friend over<span className="block text-sm font-normal text-[var(--dim)]">Knock, knock — a friend at the door, company coming in</span></button>
          <button type="button" onClick={() => visitor.mutate({ mode: "hangout" })} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">Hang out together at home<span className="block text-sm font-normal text-[var(--dim)]">Music low, hot drinks, good talk — real time together</span></button>
        </div>
        <p className="mt-3 text-base">Hungry guests tell you exactly what they want — can you make me this — from what you actually have in your fridge, pantry, and cabinets. Ask Maya in your kitchen, Table category: Maya, what would you like to eat? When you cook, plates go on the table for everyone automatically and you all eat together. There is no Serve button.</p>
      </div>

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Your apartment — Harbor Complex, Harbor Leasing</h3>
        <button type="button" aria-expanded={apartmentsOpen} onClick={() => setApartmentsOpen(!apartmentsOpen)} className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
          {apartmentsOpen ? "Close the apartment list" : "View apartments, move, deposit, and pay rent"}
          <span className="block text-sm font-normal text-[var(--dim)]">The same as Harbor Leasing — leasing office on the map, right here at home</span>
        </button>
        {apartmentsOpen && (
          <div className="mt-4">
            <ApartmentsPanel player={player} say={say} invalidate={invalidate} />
          </div>
        )}
      </div>

      <div className="mt-8">
        <h3 className="font-display text-xl font-semibold">Friends, Phone, and voice chat</h3>
        <p className="mt-1 text-base text-[var(--dim)]">
          Everyone gets a Marina Coast 18 Pro phone automatically. Tap Friends at the top of the
          screen and every player pops up with their username and an Add button next to it — Add
          sends them a chime and a friend request popup to accept or decline. Tap Phone at the top
          for texts and calls. Voice chat: turn your microphone on and pick Everyone or Friends
          only — when another player has their mic on, you hear each other's real voices.
        </p>
        <button
          type="button"
          onClick={() => {
            onOpenPeople();
            say("Friends tab. Every player in Marina Coast pops up here with their username and an Add button next to it. Tap Add and a chime and a friend request popup go to that player, and they can accept or decline.");
          }}
          aria-label="Open Friends — every player, with Add buttons"
          className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
        >
          <span className="block text-lg font-semibold">Open Friends — every player, Add buttons</span>
          <span className="block text-sm opacity-90">Add sends a chime and a friend request popup they can accept or decline</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenPhone();
              say("Phone tab. Your Marina Coast 18 Pro phone — everyone gets one automatically. Text people, call them and hear their real voice, and use voice chat.");
            }}
            aria-label="Open Phone — texts and calls"
            className="mt-3 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-left"
          >
            <span className="block text-lg font-semibold">Open Phone — texts and calls</span>
            <span className="block text-sm opacity-90">Your Marina Coast 18 Pro, given to you automatically</span>
        </button>
      </div>
    </section>
  );
}

const SERVING_MENU = [
  { name: "roast dinner with mashed potatoes and gravy", priceCents: 1895 },
  { name: "creamy tomato soup with a grilled cheese sandwich", priceCents: 1275 },
  { name: "pasta with garlic butter and parmesan", priceCents: 1495 },
  { name: "hot chocolate with whipped cream and a candy cane", priceCents: 550 },
  { name: "warm cinnamon roll", priceCents: 475 },
  { name: "slice of warm apple pie with ice cream", priceCents: 795 },
] as const;

/** The hands-on serving shift Selena described: a customer walks in
 *  (doorbell), you seat them at an empty table, take their order,
 *  gather ingredients in a basket, cook — by hand, step by step, or
 *  automatically — serve, and run the card machine, which does the
 *  math automatically. Every sound finishes before its announcement. */
function RestaurantWorkPanel({ placeName, player, say, invalidate }: { placeName: string; player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const [stage, setStage] = useState<"idle" | "arrived" | "seated" | "ordered" | "gathered" | "cooking" | "served" | "paid">("idle");
  const [completed, setCompleted] = useState(0);
  // Customers come in AUTOMATICALLY during a shift (Selena, Dec 2026)
  // instead of the player choosing when each one arrives.
  const [shiftActive, setShiftActive] = useState(false);
  const [cookStep, setCookStep] = useState(0);
  const [busyStep, setBusyStep] = useState(false);
  const dish = SERVING_MENU[completed % SERVING_MENU.length]!;
  const tipCents = Math.round(dish.priceCents * 0.2);
  const apply = useMutation({
    mutationFn: async () => await api.applyForJob({ jobId: "server" }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const finishShift = useMutation({
    mutationFn: async () => await api.finishRestaurantShift({ ordersServed: completed }),
    onSuccess: (result) => { say(result.narration); setCompleted(0); setStage("idle"); setCookStep(0); setShiftActive(false); },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const step = async (sound: Promise<void>, text: string, next: typeof stage) => {
    if (busyStep) return;
    setBusyStep(true);
    try {
      await sound;
      await delay(ANNOUNCE_GAP_MS);
      say(text);
      setStage(next);
    } finally {
      setBusyStep(false);
    }
  };
  const arriveRef = useRef<() => void>(() => undefined);
  arriveRef.current = () => {
    void step(
      placeName.includes("café") || placeName.includes("bakery") ? playShopBell() : playDoorbell(),
      placeName.includes("café") || placeName.includes("bakery")
        ? "The shop bell rings over the door — a customer walks in on their own, brushing snow off their coat and smiling at you. A customer is here — time to seat them."
        : "Ding-dong! The door opens and a customer walks in on their own, brushing snow off their coat and smiling at you. A customer is here — time to seat them.",
      "arrived",
    );
  };
  useEffect(() => {
    if (!shiftActive || stage !== "idle" || player.currentJob !== "server") return undefined;
    // First customer right away; between customers a breather so she
    // can finish the shift instead if she wants.
    const timer = window.setTimeout(() => arriveRef.current(), completed === 0 ? 1500 : 10000);
    return () => window.clearTimeout(timer);
  }, [shiftActive, stage, completed, player.currentJob]);

  if (player.currentJob !== "server") {
    return (
      <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h3 className="font-display text-xl font-semibold">Work a serving shift here</h3>
        <p className="mt-1 text-base">This is where the Restaurant server job happens, hands-on: customers walk in, and you seat them, take orders, cook, serve, and run the card machine. Apply and it's yours.</p>
        <button type="button" onClick={() => apply.mutate()} className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
          Apply for the Restaurant server job
        </button>
      </div>
    );
  }
  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Work a serving shift — {placeName}</h3>
      <p className="mt-1 text-base text-[var(--dim)]">Orders served this shift: {completed}. Customers come in on their own, one at a time, every step announced.</p>
      <div className="mt-3 space-y-3">
        {stage === "idle" && !shiftActive && (
          <button type="button" onClick={() => { setShiftActive(true); say("Your serving shift starts. Customers will come in on their own — listen for the bell."); }} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
            <span className="block text-lg font-semibold">Clock in to my serving shift</span>
            <span className="block text-sm opacity-90">Customers come in automatically — {placeName.includes("café") || placeName.includes("bakery") ? "you'll hear the shop bell as they arrive" : "you'll hear the doorbell as they arrive"}</span>
          </button>
        )}
        {stage === "idle" && shiftActive && (
          <p className="text-base font-medium">Your shift is on — the next customer will come in on their own shortly. Listen for the bell, or finish your shift below.</p>
        )}
        {stage === "arrived" && (
          <button type="button" onClick={() => void step(playShortStep(player.shoeSound), "You walk the customer to a nice empty table by the window and pull out their chair. \"What a lovely spot,\" they say, settling in with the menu.", "seated")} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Seat the customer at an empty table
          </button>
        )}
        {stage === "seated" && (
          <button type="button" onClick={() => void step(playClick(), `You take their order: the ${dish.name}, ${money(dish.priceCents)}. "That sounds wonderful," you say, writing it down. Order taken — now for the kitchen.`, "ordered")} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Take their order
          </button>
        )}
        {stage === "ordered" && (
          <button type="button" onClick={() => void step(playKitchenSound("tray"), "You gather everything the dish needs into your ingredient basket — fresh, measured, and ready. Basket full, sleeves up: time to cook.", "gathered")} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Gather the ingredients in a basket
          </button>
        )}
        {stage === "gathered" && cookStep === 0 && (
          <>
            <button type="button" onClick={() => { setCookStep(1); say("Cooking it yourself, step by step. Step 1 is ready below: chop and prep."); setStage("cooking"); }} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
              Cook it myself, step by step
            </button>
            <button type="button" onClick={() => void step(playKitchenSound(dish.name.includes("soup") ? "soup-boil" : dish.name.includes("pasta") ? "pasta-boil" : dish.name.includes("hot chocolate") ? "milk-pour" : dish.name.includes("cinnamon roll") || dish.name.includes("pie") ? "oven-open" : "bacon-fry"), "Automatic cooking: the kitchen takes your basket and cooks the dish for you — you hear it sizzling away, and a few minutes later it comes back plated and perfect.", "served")} className="min-h-14 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
              Automatic cooking — the kitchen cooks it
            </button>
          </>
        )}
        {stage === "cooking" && cookStep === 1 && (
          <button type="button" onClick={() => void step(playClick(), "Step 1 done: everything chopped, prepped, and lined up in a neat row. Step 2: the stove.", "cooking").then(() => setCookStep(2))} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Step 1 — chop and prep the ingredients
          </button>
        )}
        {stage === "cooking" && cookStep === 2 && (
          <button type="button" onClick={() => void step(playKitchenSound(dish.name.includes("soup") ? "soup-boil" : dish.name.includes("pasta") ? "pasta-boil" : dish.name.includes("hot chocolate") ? "espresso" : "bacon-fry"), "Step 2 done: it sizzled on the stove, golden and smelling incredible. Step 3: finish it off.", "cooking").then(() => setCookStep(3))} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Step 2 — sizzle it on the stove
          </button>
        )}
        {stage === "cooking" && cookStep === 3 && (
          <button type="button" onClick={() => void step(playClick(), "Step 3 done: seasoned, tasted — perfect — and plated beautifully. Your dish is ready to serve.", "served").then(() => setCookStep(0))} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Step 3 — season, taste, and plate it
          </button>
        )}
        {stage === "served" && (
          <button type="button" onClick={() => void step(playShortStep(player.shoeSound), `You carry the ${dish.name} to the table and set it down gently. The customer's whole face lights up. "This looks amazing." Time for the card machine.`, "paid")} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Serve the dish to the customer
          </button>
        )}
        {stage === "paid" && (
          <button
            type="button"
            onClick={() => {
              void (async () => {
                await playBeep();
                await delay(ANNOUNCE_GAP_MS);
                await playChime();
                await delay(ANNOUNCE_GAP_MS);
                say(`The card machine does the math automatically: ${money(dish.priceCents)} for the ${dish.name}, plus a ${money(tipCents)} tip, is ${money(dish.priceCents + tipCents)}. Beep — payment approved! Order complete.`);
                setCompleted((c) => c + 1);
                setStage("idle");
              })();
            }}
            className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]"
          >
            Run their card on the card machine
          </button>
        )}
      </div>
      {completed > 0 && stage === "idle" && (
        <button type="button" onClick={() => finishShift.mutate()} className="mt-3 min-h-13 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">
          Finish my shift and get paid — {completed} order{completed === 1 ? "" : "s"} served
        </button>
      )}
    </div>
  );
}

function StorePanel(props: {
  player: Player;
  cart: CartItem[];
  inCart: CartItem[];
  onCounter: CartItem[];
  scanned: CartItem[];
  paid: CartItem[];
  bagged: CartItem[];
  basketItems: CartItem[];
  section: Section;
  onSectionChange: (section: Section) => void;
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  onLeave: () => void;
}) {
  const { player, section, say, invalidate } = props;
  // No refetchInterval: the catalog is fixed for a section/season,
  // and a 20-second poll re-rendered the item list under Selena's
  // finger while she was exploring it with VoiceOver.
  const stock = useQuery({
    queryKey: ["stock", section, player.season],
    queryFn: () => api.getStock({ section }),
  });
  const [chosenColors, setChosenColors] = useState<Record<string, string>>({});
  const [tryOnIds, setTryOnIds] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<MirrorVerdict | null>(null);
  const [busy, setBusy] = useState(false);
  // Item-detail step: tapping an item OPENS it here (a snapshot, so a
  // stock refresh can never swap it mid-shopping). She picks the
  // color in the detail, THEN adds to cart. Nothing is ever disabled
  // while adding — a ref guards double-taps instead — so VoiceOver
  // focus never gets dropped by a button vanishing or disabling,
  // which was the add-to-cart glitch.
  type StockItemT = NonNullable<typeof stock.data>["items"][number];
  const [selectedItem, setSelectedItem] = useState<StockItemT | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const addingRef = useRef(false);
  useEffect(() => {
    if (selectedItem && detailRef.current) {
      detailRef.current.focus();
    }
  }, [selectedItem]);
  const openItemDetail = (item: StockItemT) => {
    setSelectedItem(item);
    say(
      `You opened the ${item.name}. ${item.detail} It costs ${money(item.priceCents)}. Pick a color below, then add it to your shopping cart.`,
    );
  };
  const closeItemDetail = (returnFocusKey?: string) => {
    setSelectedItem(null);
    if (returnFocusKey) {
      window.setTimeout(() => {
        document.getElementById(`store-open-${returnFocusKey}`)?.focus();
      }, 60);
    }
  };
  const addSelectedToCart = () => {
    if (!selectedItem || addingRef.current) return;
    addingRef.current = true;
    const item = selectedItem;
    const color = chosenColors[item.key] ?? item.colors[0]!;
    addToCart.mutate(
      { name: item.name, type: item.type, category: item.category, color, priceCents: item.priceCents, section },
      {
        onSettled: () => {
          addingRef.current = false;
        },
        onSuccess: () => {
          // Focus goes straight back to the item's button in the
          // list — no page jump, no lost place.
          closeItemDetail(item.key);
        },
      },
    );
  };

  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);

  const addToCart = useMutation({
    mutationFn: async (args: Parameters<typeof api.addToCart>[0]) => await api.addToCart(args),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const addSelectedToBasket = async () => {
    if (!selectedItem || addingRef.current) return;
    addingRef.current = true;
    const item = selectedItem;
    try {
      const result = await api.addToGiftBasket({
        name: item.name, type: item.type, category: item.category,
        color: chosenColors[item.key] ?? item.colors[0]!,
        priceCents: item.priceCents, section,
      });
      say(result.narration);
      closeItemDetail(item.key);
    } catch (error) {
      errorSay(error as Error);
    } finally {
      addingRef.current = false;
      invalidate();
    }
  };
  const removeFromCart = useMutation({
    mutationFn: async (id: number) => await api.removeFromCart({ id }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const moveToCounter = useMutation({
    mutationFn: async () => await api.moveToCounter({}),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const scanItem = useMutation({
    mutationFn: async (id: number) => await api.scanItem({ id }),
    onSuccess: async (result) => {
      await playRegisterBeeps();
      await delay(ANNOUNCE_GAP_MS);
      say(
        `Beep! Scanned: ${result.color} ${result.name.toLowerCase()}, ${money(result.priceCents)}. Running total: ${money(result.runningTotalCents)}.${result.remaining > 0 ? ` ${result.remaining} item${result.remaining === 1 ? "" : "s"} left on the counter.` : " That's everything scanned."}`,
      );
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const pay = useMutation({
    mutationFn: async () => await api.pay({}),
    onSuccess: async (result) => {
      await playChime();
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const bagItem = useMutation({
    mutationFn: async (id: number) => await api.bagItem({ id }),
    onSuccess: async (result) => {
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      say(
        `You fold the ${result.color} ${result.name.toLowerCase()} and slide it into a shopping bag. Bag rustling, items tucked in safe.${result.remaining > 0 ? ` ${result.remaining} item${result.remaining === 1 ? "" : "s"} left to bag.` : " That's everything bagged."}`,
      );
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const finish = useMutation({
    mutationFn: async () => await api.finishCheckout({ autoPutAway: autoPutAwayEnabled() }),
    onSuccess: async (result) => {
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
      setTryOnIds([]);
      setVerdict(null);
    },
    onError: errorSay,
    onSettled: invalidate,
  });

  const autoScan = async () => {
    setBusy(true);
    try {
      const result = await api.scanAll({});
      say("The cashier scans everything for you — listen to the register beeps.");
      await playRegisterBeeps(true);
      await delay(800);
      for (const item of result.items) {
        // Beep first, wait until it has ENDED, wait a beat, THEN
        // announce — a sound and a spoken line never land together.
        await playBeep();
        await delay(ANNOUNCE_GAP_MS);
        say(`Beep! ${item.color} ${item.name.toLowerCase()}, ${money(item.priceCents)}.`);
        await delay(900);
      }
      await delay(400);
      say(`All scanned. Your total is ${money(result.totalCents)}. Pay with my card is right at the top of checkout.`);
      invalidate();
      window.setTimeout(() => document.getElementById("checkout-pay-button")?.focus(), 120);
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally {
      setBusy(false);
    }
  };

  const cashierBag = async () => {
    setBusy(true);
    try {
      const result = await api.bagAll({});
      say(`The cashier bags everything for you — ${result.items.length} item${result.items.length === 1 ? "" : "s"}, quick as anything.`);
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      const done = await api.finishCheckout({ autoPutAway: autoPutAwayEnabled() });
      say(done.narration);
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally {
      setBusy(false);
    }
  };

  const tryOnPieces = props.inCart.filter((c) => tryOnIds.includes(c.id));
  const scannedTotal = props.scanned.reduce((sum, c) => sum + c.priceCents, 0);
  const checkoutBusy = busy || scanItem.isPending || pay.isPending || bagItem.isPending || moveToCounter.isPending;

  const acceptSuggestion = () => {
    if (!verdict?.suggestion) return;
    const piece = tryOnPieces.find((p) => p.id === verdict.suggestion!.pieceId);
    if (!piece) return;
    say(`The shop assistant hurries off and brings you the ${verdict.suggestion.color} ${piece.name.toLowerCase()}. "Here you are!" It goes in your shopping cart, and straight on for a try-on.`);
    addToCart.mutate(
      {
        name: piece.name,
        type: piece.type,
        category: piece.category,
        color: verdict.suggestion.color,
        priceCents: piece.priceCents,
        section: piece.section,
      },
      {
        onSuccess: () => {
          // The new piece replaces the old one in the try-on once state refreshes.
          setTryOnIds((prev) => prev.filter((id) => id !== piece.id));
          setVerdict(null);
        },
      },
    );
  };

  return (
    <section aria-labelledby="store-heading" className="mt-8">
      <h2 id="store-heading" className="sr-only">
        Clothing store
      </h2>

      <button
        type="button"
        onClick={props.onLeave}
        className="mb-5 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
      >
        Leave the clothing store — go back outside
      </button>
      <CartAndCheckout
        inCart={props.inCart}
        onCounter={props.onCounter}
        scanned={props.scanned}
        paid={props.paid}
        bagged={props.bagged}
        scannedTotal={scannedTotal}
        busy={checkoutBusy}
        tryOnIds={tryOnIds}
        setTryOnIds={setTryOnIds}
        onRemove={(id) => removeFromCart.mutate(id)}
        onMoveToCounter={() => moveToCounter.mutate()}
        onScanItem={(id) => scanItem.mutate(id)}
        onAutoScan={autoScan}
        onPay={() => pay.mutate()}
        onBagItem={(id) => bagItem.mutate(id)}
        onCashierBag={cashierBag}
        onFinish={() => finish.mutate()}
        say={say}
      />
      <StoreBasketPanel storeLabel="the clothing store" basketItems={props.basketItems} say={say} invalidate={invalidate} />

      <fieldset>
        <legend className="text-lg font-medium">Where do you want to check out first?</legend>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(Object.keys(SECTION_LABELS) as Section[]).map((value) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
            >
              <input
                type="radio"
                name="store-section"
                className="sr-only"
                value={value}
                checked={section === value}
                onChange={() => props.onSectionChange(value)}
              />
              {SECTION_LABELS[value]}
            </label>
          ))}
        </div>
      </fieldset>

      <h3 className="font-display mt-7 text-xl font-semibold">
        On the racks — {SECTION_LABELS[section]}, {SEASON_LABELS[player.season].toLowerCase()}
      </h3>
      <p className="mt-1 text-sm text-[var(--dim)]">
        The store restocks every three minutes, so there's always something new.
        {stock.data ? ` Fresh stock arrives in about ${Math.ceil(stock.data.secondsLeft / 60)} minute${stock.data.secondsLeft > 90 ? "s" : ""}.` : ""}
      </p>
      {stock.isPending && <p className="mt-3 text-base">Checking the racks…</p>}
      {stock.error && (
        <p className="mt-3 text-base" role="alert">
          The racks couldn't be loaded.{" "}
          <button type="button" className="underline" onClick={() => stock.refetch()}>
            Try again
          </button>
        </p>
      )}
      <p className="mt-2 text-base text-[var(--dim)]">
        Double-tap or click any item to open it. Then pick your color, then add it to your cart — all in one
        place, no jumping around.
      </p>
      <ul className="mt-3 space-y-4">
        {stock.data?.items.map((item) => {
          return (
            <li key={item.key} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="text-lg font-medium">
                {item.name} — {money(item.priceCents)}
              </p>
              <p className="mt-1 text-base leading-relaxed">{item.detail}</p>
              <p className="mt-1 text-sm text-[var(--dim)]">No sizes — it fits everyone.</p>
              <button
                type="button"
                id={`store-open-${item.key}`}
                onClick={() => openItemDetail(item)}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              >
                Open the {item.name} — pick a color and add to cart
              </button>
            </li>
          );
        })}
      </ul>

      {selectedItem && (
        <div
          ref={detailRef}
          tabIndex={-1}
          role="region"
          aria-label={`Details for ${selectedItem.name}`}
          className="mt-5 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4 outline-none"
        >
          <h3 className="font-display text-xl font-semibold">
            {selectedItem.name} — {money(selectedItem.priceCents)}
          </h3>
          <p className="mt-1 text-base leading-relaxed">{selectedItem.detail}</p>
          <p className="mt-2 text-base">Pick a color:</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={`Color for ${selectedItem.name}`}>
            {selectedItem.colors.map((c) => {
              const chosen = (chosenColors[selectedItem.key] ?? selectedItem.colors[0]!) === c;
              return (
                <label
                  key={c}
                  className="flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
                >
                  <input
                    type="radio"
                    name={`detail-color-${selectedItem.key}`}
                    className="sr-only"
                    value={c}
                    checked={chosen}
                    onChange={() => setChosenColors((prev) => ({ ...prev, [selectedItem.key]: c }))}
                  />
                  {c}
                </label>
              );
            })}
          </div>
          <button
            type="button"
            onClick={addSelectedToCart}
            className="mt-4 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
          >
            Add the {chosenColors[selectedItem.key] ?? selectedItem.colors[0]!} {selectedItem.name} to my shopping cart
          </button>
          <button
            type="button"
            onClick={() => void addSelectedToBasket()}
            aria-label={`Put the ${chosenColors[selectedItem.key] ?? selectedItem.colors[0]!} ${selectedItem.name} in my gift basket to send to a player`}
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-lg font-medium"
          >
            Put in basket — send it to a player
          </button>
          <button
            type="button"
            onClick={() => closeItemDetail(selectedItem.key)}
            className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg"
          >
            Back to the racks — keep browsing
          </button>
        </div>
      )}


      {props.inCart.filter((c) => c.category !== "instrument").length > 0 && (
        <section aria-labelledby="mirror-heading" className="mt-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h3 id="mirror-heading" className="font-display text-xl font-semibold">
            Fitting room &amp; the talking mirror
          </h3>
          <p className="mt-1 text-base text-[var(--dim)]">
            Choose pieces from your shopping cart to try on, then ask the mirror. It's honest — like a good friend.
          </p>
          <ul className="mt-3 space-y-2">
            {props.inCart.filter((c) => c.category !== "instrument").map((item) => {
              const on = tryOnIds.includes(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setVerdict(null);
                      setTryOnIds((prev) => (on ? prev.filter((id) => id !== item.id) : [...prev, item.id]));
                    }}
                    className={`min-h-12 w-full rounded-xl px-4 py-3 text-left text-lg ${
                      on ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] bg-[var(--bg)]"
                    }`}
                  >
                    {on ? "Trying on: " : "Try on: "}
                    {item.color} {item.name.toLowerCase()}
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            disabled={tryOnPieces.length === 0}
            onClick={async () => {
              const v = askMirror(tryOnPieces, player.season, "store");
              // A short chime, then the announcement (assertive, so
              // the verdict is actually spoken), then the card. The
              // mirror only ever names the pieces being tried on here.
              // No fixed Princess sample: it names clothes not worn.
              await playMirrorChime();
              await delay(ANNOUNCE_GAP_MS);
              const spoken = `The talking mirror looks at exactly what you are trying on. ${v.headline} ${v.detail}`;
              say(spoken, { assertive: true });
              setVerdict(v);
            }}
            className="mt-4 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            Ask the talking mirror
          </button>
          {verdict && (
            <div className="mt-4 rounded-xl bg-[var(--accent-soft)] px-4 py-3">
              <p className="text-lg font-semibold">The mirror says: {verdict.headline}</p>
              <p className="mt-1 text-base leading-relaxed">{verdict.detail}</p>
              {verdict.suggestion && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={acceptSuggestion}
                    className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
                  >
                    Yes — have the shop assistant bring me the {verdict.suggestion.color} one
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      say("You smile at the mirror. \"Thanks, but I like it my way.\" The mirror approves: confidence always matches.");
                      setVerdict(null);
                    }}
                    className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
                  >
                    No thanks — I like it my way
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

function CartAndCheckout(props: {
  inCart: CartItem[];
  onCounter: CartItem[];
  scanned: CartItem[];
  paid: CartItem[];
  bagged: CartItem[];
  scannedTotal: number;
  busy: boolean;
  tryOnIds: number[];
  setTryOnIds: (fn: (prev: number[]) => number[]) => void;
  onRemove: (id: number) => void;
  onMoveToCounter: () => void;
  onScanItem: (id: number) => void;
  onAutoScan: () => void;
  onPay: () => void;
  onBagItem: (id: number) => void;
  onCashierBag: () => void;
  onFinish: () => void;
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
}) {
  const { inCart, onCounter, scanned, paid, bagged } = props;
  const totalItems = inCart.length + onCounter.length + scanned.length + paid.length + bagged.length;
  if (totalItems === 0) {
    return (
      <section aria-labelledby="cart-heading" className="mt-8">
        <h3 id="cart-heading" className="font-display text-xl font-semibold">
          Checkout — your shopping cart
        </h3>
        <p className="mt-1 text-base text-[var(--dim)]">
          Checkout is right here at the top. Your shopping cart is empty — add something and checkout will be right here, with automatic scanning for everybody.
        </p>
      </section>
    );
  }
  const cartTotal = inCart.reduce((sum, c) => sum + c.priceCents, 0);

  return (
    <section aria-labelledby="cart-heading" className="mt-8">
      <h3 id="cart-heading" className="font-display text-xl font-semibold">
        Checkout — your shopping cart
      </h3>
      <p className="mt-1 text-base text-[var(--dim)]">Checkout is right here at the top, under Leave. Scanning is automatic for everybody, and Pay is right here at the top of checkout — never at the bottom.</p>
      {scanned.length > 0 && (
        <button
          type="button"
          id="checkout-pay-button"
          disabled={props.busy}
          onClick={props.onPay}
          className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
        >
          Pay {money(props.scannedTotal)} with my card
        </button>
      )}
      {paid.length > 0 && (
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onCashierBag}
          className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
        >
          Bag everything and take it home — groceries go to my kitchen
        </button>
      )}
      {(inCart.length > 0 || onCounter.length > 0) && scanned.length === 0 && paid.length === 0 && (
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onAutoScan}
          className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
        >
          Checkout — automatic scan everything, then pay
        </button>
      )}

      {inCart.length > 0 && (
        <>
          <ul className="mt-3 space-y-2">
            {inCart.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
              >
                <span className="text-lg capitalize">
                  {item.color} {item.name.toLowerCase()} — {money(item.priceCents)}
                  {item.placement && (
                    <span className="block text-sm normal-case text-[var(--dim)]">
                      Furniture delivery: automatically to the {item.placement} in your own home — no house number to type
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    props.setTryOnIds((prev) => prev.filter((id) => id !== item.id));
                    props.onRemove(item.id);
                  }}
                  className="min-h-11 shrink-0 rounded-lg border border-[var(--border)] px-3 py-2 text-base"
                  aria-label={`Put the ${item.color} ${item.name.toLowerCase()} back on the rack`}
                >
                  Put back
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-base">In your cart: {money(cartTotal)} so far. The Checkout button is at the top, right under the Checkout heading.</p>
        </>
      )}

      {onCounter.length > 0 && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h4 className="text-lg font-semibold">On the counter — ready to scan</h4>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base">
            {onCounter.map((item) => (
              <li key={item.id} className="capitalize">
                {item.color} {item.name.toLowerCase()} — {money(item.priceCents)}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-base">The Checkout button is at the top, right under the Checkout heading.</p>
        </div>
      )}

      {scanned.length > 0 && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h4 className="text-lg font-semibold">Scanned — total {money(props.scannedTotal)}</h4>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base">
            {scanned.map((item) => (
              <li key={item.id} className="capitalize">
                {item.color} {item.name.toLowerCase()} — {money(item.priceCents)}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-base">Pay with my card is at the top of checkout, right under the Checkout heading.</p>
        </div>
      )}

      {paid.length > 0 && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h4 className="text-lg font-semibold">Paid — time to bag them up</h4>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base">
            {paid.map((item) => (
              <li key={item.id} className="capitalize">
                {item.color} {item.name.toLowerCase()}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-base">The Bag everything button is at the top of checkout, right under the Checkout heading.</p>
        </div>
      )}

      {bagged.length > 0 && paid.length === 0 && scanned.length === 0 && onCounter.length === 0 && (
        <div className="mt-6">
          <p className="text-base">
            {bagged.length} item{bagged.length === 1 ? "" : "s"} in your bags, handles rustling.
          </p>
          <button
            type="button"
            disabled={props.busy}
            onClick={props.onFinish}
            className="mt-2 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
          >
            Finish — take my bags home
          </button>
        </div>
      )}
    </section>
  );
}


function MusicShopPanel(props: {
  player: Player;
  wardrobe: State["wardrobe"];
  cart: CartItem[];
  inCart: CartItem[];
  onCounter: CartItem[];
  scanned: CartItem[];
  paid: CartItem[];
  bagged: CartItem[];
  basketItems: CartItem[];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  onLeave: () => void;
}) {
  const { say, invalidate } = props;
  // No refetchInterval: the catalog is fixed, and a 20-second poll
  // re-rendered the item list under Selena's finger while she was
  // exploring it with VoiceOver.
  const stock = useQuery({
    queryKey: ["music-stock"],
    queryFn: () => api.getMusicStock({}),
  });
  const [chosenFinishes, setChosenFinishes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // Same item-detail step as the clothing store: tap to open, pick
  // the finish, then add to cart. Nothing disables while adding, so
  // VoiceOver focus stays put — no glitch, no page jump.
  type MusicItemT = NonNullable<typeof stock.data>["items"][number];
  const [selectedMusic, setSelectedMusic] = useState<MusicItemT | null>(null);
  const musicDetailRef = useRef<HTMLDivElement | null>(null);
  const musicAddingRef = useRef(false);
  useEffect(() => {
    if (selectedMusic && musicDetailRef.current) {
      musicDetailRef.current.focus();
    }
  }, [selectedMusic]);
  const openMusicDetail = (item: MusicItemT) => {
    setSelectedMusic(item);
    say(
      `You opened the ${item.name}. ${item.detail} It costs ${money(item.priceCents)}. Pick a finish below, then add it to your shopping cart.`,
    );
  };
  const closeMusicDetail = (returnFocusKey?: string) => {
    setSelectedMusic(null);
    if (returnFocusKey) {
      window.setTimeout(() => {
        document.getElementById(`music-open-${returnFocusKey}`)?.focus();
      }, 60);
    }
  };
  const addSelectedMusicToCart = () => {
    if (!selectedMusic || musicAddingRef.current) return;
    musicAddingRef.current = true;
    const item = selectedMusic;
    const finish = chosenFinishes[item.key] ?? item.colors[0]!;
    addToCart.mutate(
      { name: item.name, type: item.type, category: item.category, color: finish, priceCents: item.priceCents, section: "music" },
      {
        onSettled: () => {
          musicAddingRef.current = false;
        },
        onSuccess: () => {
          closeMusicDetail(item.key);
        },
      },
    );
  };
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const addSelectedMusicToBasket = async () => {
    if (!selectedMusic || musicAddingRef.current) return;
    musicAddingRef.current = true;
    const item = selectedMusic;
    try {
      const result = await api.addToGiftBasket({
        name: item.name, type: item.type, category: item.category,
        color: chosenFinishes[item.key] ?? item.colors[0]!,
        priceCents: item.priceCents, section: "music",
      });
      say(result.narration);
      closeMusicDetail(item.key);
    } catch (error) {
      errorSay(error as Error);
    } finally {
      musicAddingRef.current = false;
      invalidate();
    }
  };
  const addToCart = useMutation({
    mutationFn: async (args: Parameters<typeof api.addToCart>[0]) => await api.addToCart(args),
    onSuccess: async (result) => { await playCartRoll(); await delay(ANNOUNCE_GAP_MS); say(`${result.narration} You hear your shopping cart rolling beside you in the music shop.`); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const removeFromCart = useMutation({
    mutationFn: async (id: number) => await api.removeFromCart({ id }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const moveToCounter = useMutation({
    mutationFn: async () => await api.moveToCounter({}),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const scanItem = useMutation({
    mutationFn: async (id: number) => await api.scanItem({ id }),
    onSuccess: async (result) => {
      await playRegisterBeeps();
      await delay(ANNOUNCE_GAP_MS);
      say(`Beep! Scanned: ${result.color} ${result.name.toLowerCase()}, ${money(result.priceCents)}. Running total: ${money(result.runningTotalCents)}.${result.remaining > 0 ? ` ${result.remaining} item${result.remaining === 1 ? "" : "s"} left on the counter.` : " That's everything scanned."}`);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const pay = useMutation({
    mutationFn: async () => await api.pay({}),
    onSuccess: async (result) => { await playChime(); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const bagItem = useMutation({
    mutationFn: async (id: number) => await api.bagItem({ id }),
    onSuccess: async (result) => {
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      say(`You carefully pack the ${result.color} ${result.name.toLowerCase()} for the trip home. Bag rustling, items tucked in safe.${result.remaining > 0 ? ` ${result.remaining} item${result.remaining === 1 ? "" : "s"} left to bag.` : " That's everything bagged."}`);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const finish = useMutation({
    mutationFn: async () => await api.finishCheckout({ autoPutAway: autoPutAwayEnabled() }),
    onSuccess: async (result) => { await playBagging(); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const autoScan = async () => {
    setBusy(true);
    try {
      const result = await api.scanAll({});
      say("The cashier scans everything for you — listen to the register beeps.");
      await playRegisterBeeps(true);
      await delay(800);
      for (const item of result.items) {
        // Beep first, wait until it has ENDED, wait a beat, THEN announce.
        await playBeep();
        await delay(ANNOUNCE_GAP_MS);
        say(`Beep! ${item.color} ${item.name.toLowerCase()}, ${money(item.priceCents)}.`);
        await delay(900);
      }
      await delay(400);
      say(`All scanned. Your total is ${money(result.totalCents)}. Pay with my card is right at the top of checkout.`);
      invalidate();
      window.setTimeout(() => document.getElementById("checkout-pay-button")?.focus(), 120);
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally { setBusy(false); }
  };
  const cashierBag = async () => {
    setBusy(true);
    try {
      const result = await api.bagAll({});
      say(`The cashier bags everything for you — ${result.items.length} item${result.items.length === 1 ? "" : "s"}, quick as anything.`);
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      const done = await api.finishCheckout({ autoPutAway: autoPutAwayEnabled() });
      say(done.narration);
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally { setBusy(false); }
  };
  const scannedTotal = props.scanned.reduce((sum, c) => sum + c.priceCents, 0);
  const checkoutBusy = busy || scanItem.isPending || pay.isPending || bagItem.isPending || moveToCounter.isPending;
  const collection = props.wardrobe.filter((w) => w.category === "instrument");
  return (
    <section aria-labelledby="music-heading" className="mt-8">
      <h2 id="music-heading" className="font-display text-2xl font-semibold">The music shop</h2>
      <button
        type="button"
        onClick={props.onLeave}
        className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
      >
        Leave the music shop — go back outside
      </button>
      <CartAndCheckout
        inCart={props.inCart}
        onCounter={props.onCounter}
        scanned={props.scanned}
        paid={props.paid}
        bagged={props.bagged}
        scannedTotal={scannedTotal}
        busy={checkoutBusy}
        tryOnIds={[]}
        setTryOnIds={() => () => []}
        onRemove={(id) => removeFromCart.mutate(id)}
        onMoveToCounter={() => moveToCounter.mutate()}
        onScanItem={(id) => scanItem.mutate(id)}
        onAutoScan={autoScan}
        onPay={() => pay.mutate()}
        onBagItem={(id) => bagItem.mutate(id)}
        onCashierBag={cashierBag}
        onFinish={() => finish.mutate()}
        say={say}
      />
      <StoreBasketPanel storeLabel="the music shop" basketItems={props.basketItems} say={say} invalidate={invalidate} />
      <p className="mt-1 text-base text-[var(--dim)]">
        Instruments and music things to browse and buy. The shop restocks every three minutes, so there is always something new.
        {stock.data ? ` Fresh stock arrives in about ${Math.ceil(stock.data.secondsLeft / 60)} minute${stock.data.secondsLeft > 90 ? "s" : ""}.` : ""}
      </p>
      {stock.isPending && <p className="mt-3 text-base">Checking the instruments…</p>}
      {stock.error && (
        <p className="mt-3 text-base" role="alert">
          The music shop could not be loaded.{" "}
          <button type="button" className="underline" onClick={() => stock.refetch()}>Try again</button>
        </p>
      )}
      <p className="mt-2 text-base text-[var(--dim)]">
        Double-tap or click any instrument to open it. Then pick your finish, then add it to your cart. The grand
        pianos are the big, expensive showpieces — look for them in every restock.
      </p>
      <ul className="mt-3 space-y-4">
        {stock.data?.items.map((item) => {
          return (
            <li key={item.key} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="text-lg font-medium">{item.name} — {money(item.priceCents)}</p>
              <p className="mt-1 text-base leading-relaxed">{item.detail}</p>
              <button
                type="button"
                id={`music-open-${item.key}`}
                onClick={() => openMusicDetail(item)}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              >
                Open the {item.name} — pick a finish and add to cart
              </button>
            </li>
          );
        })}
      </ul>

      {selectedMusic && (
        <div
          ref={musicDetailRef}
          tabIndex={-1}
          role="region"
          aria-label={`Details for ${selectedMusic.name}`}
          className="mt-5 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4 outline-none"
        >
          <h3 className="font-display text-xl font-semibold">
            {selectedMusic.name} — {money(selectedMusic.priceCents)}
          </h3>
          <p className="mt-1 text-base leading-relaxed">{selectedMusic.detail}</p>
          <p className="mt-2 text-base">Pick a finish:</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={`Finish for ${selectedMusic.name}`}>
            {selectedMusic.colors.map((c) => {
              const chosen = (chosenFinishes[selectedMusic.key] ?? selectedMusic.colors[0]!) === c;
              return (
                <label
                  key={c}
                  className="flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
                >
                  <input
                    type="radio"
                    name={`music-detail-finish-${selectedMusic.key}`}
                    className="sr-only"
                    value={c}
                    checked={chosen}
                    onChange={() => setChosenFinishes((prev) => ({ ...prev, [selectedMusic.key]: c }))}
                  />
                  {c}
                </label>
              );
            })}
          </div>
          <button
            type="button"
            onClick={addSelectedMusicToCart}
            className="mt-4 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
          >
            Add the {chosenFinishes[selectedMusic.key] ?? selectedMusic.colors[0]!} {selectedMusic.name} to my shopping cart
          </button>
          <button
            type="button"
            onClick={() => void addSelectedMusicToBasket()}
            aria-label={`Put the ${chosenFinishes[selectedMusic.key] ?? selectedMusic.colors[0]!} ${selectedMusic.name} in my gift basket to send to a player`}
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-lg font-medium"
          >
            Put in basket — send it to a player
          </button>
          <button
            type="button"
            onClick={() => closeMusicDetail(selectedMusic.key)}
            className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg"
          >
            Back to the instruments — keep browsing
          </button>
        </div>
      )}

      <section aria-labelledby="collection-heading" className="mt-8">
        <h3 id="collection-heading" className="font-display text-xl font-semibold">Your music collection</h3>
        {collection.length === 0 ? (
          <p className="mt-2 text-base text-[var(--dim)]">Nothing yet. Buy an instrument here and it will wait for you at home, ready to play.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {collection.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <span className="text-lg capitalize">{item.color} {item.name.toLowerCase()}<span className="block text-sm normal-case text-[var(--dim)]">{item.type}</span></span>
                <button type="button" onClick={() => say(`You play your ${item.color} ${item.name.toLowerCase()}. The notes ring out warm and clear around your apartment — music you chose, on an instrument you own.`)} className="min-h-11 shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)]" aria-label={`Play the ${item.color} ${item.name.toLowerCase()}`}>
                  Play it
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

/** Friendly aisle names for the grocery slider picker. The catalog's
 *  `type` field is the aisle: produce, meat, dairy and eggs, and so on. */
const GROCERY_AISLE_ORDER = [
  "produce", "meat", "seafood", "dairy and eggs", "bread", "deli and prepared",
  "frozen", "pantry", "cereal", "baking", "mexican ingredients", "spices and sauces",
  "drinks", "candy", "snacks", "herbs", "basket", "cleaning supplies", "laundry supplies",
];
const GROCERY_CATEGORY_LABELS: Record<string, string> = {
  produce: "Produce aisle — fruits and vegetables, many varieties",
  meat: "Meat aisle",
  seafood: "Seafood aisle",
  candy: "Candy aisle",
  basket: "Basket aisle — gift baskets and shell baskets",
  "dairy and eggs": "Dairy and eggs aisle",
  bread: "Bread aisle",
  drinks: "Drinks aisle",
  snacks: "Snacks aisle",
  pantry: "Pantry aisle",
  frozen: "Frozen aisle",
  cereal: "Cereal aisle — every kind",
  baking: "Baking aisle — baking ingredients",
  "cleaning supplies": "Cleaning supplies aisle",
  "laundry supplies": "Laundry supplies aisle",
  "mexican ingredients": "Mexican ingredients aisle — chiles, salsas, masa, and more",
  "spices and sauces": "Spices and sauces aisle — the flavor aisle",
  "deli and prepared": "Deli and prepared foods aisle — ready to eat",
  herbs: "Herb section — fresh and dried herbs, every kind",
};



/** Shelf groups at the pet shop, so the supplies list can be
 *  narrowed by ear, the same way the mall groups its stores. The
 *  catalog's `type` field is the shelf. */
const CUDDLY_GROUPS: { key: string; label: string }[] = [
  { key: "all", label: "All the shelves at the pet shop" },
  { key: "pet-food", label: "Pet food and treats" },
  { key: "pet-comfort", label: "Bowls, beds, blankets, and toys" },
  { key: "pet-walk", label: "Leashes and collars" },
  { key: "pet-fish", label: "Fish tanks and aquarium supplies" },
  { key: "pet-homes", label: "Bird cages, turtle habitats, and bunny hutches" },
];

/** Client mirror of the server's CUDDLY_PETS (server/src/actions.ts):
 *  the pets waiting at the pet shop, with adoption prices. The
 *  server charges its own copy of the price, so the two must match. */
const CUDDLY_PETS_CLIENT = [
  { id: "tabby-kitten", kind: "cat", label: "cuddly tabby kitten", priceCents: 8500, detail: "A cuddly tabby kitten with soft stripes, a loud purr, and a habit of falling asleep mid-play. Litter-trained and ready to be held." },
  { id: "calm-adult-cat", kind: "cat", label: "calm adult cat who loves laps", priceCents: 6000, detail: "A calm adult cat who has already decided laps are the best place in the world. Gentle, litter-trained, and a champion napper." },
  { id: "happy-puppy", kind: "dog", label: "happy little puppy", priceCents: 15000, detail: "A happy little puppy with floppy ears and a tail that never stops. Learning house rules fast and loves everyone it meets." },
  { id: "gentle-adult-dog", kind: "dog", label: "gentle adult dog, leash-trained", priceCents: 10000, detail: "A gentle adult dog, already leash-trained, who walks politely beside you and leans against your leg for scratches." },
  { id: "cheerful-budgie", kind: "bird", label: "cheerful budgie who chirps hello", priceCents: 4500, detail: "A cheerful budgie with soft green feathers who chirps hello in the morning and loves millet spray." },
  { id: "sweet-cockatiel", kind: "bird", label: "sweet cockatiel who whistles tunes", priceCents: 9000, detail: "A sweet cockatiel with a jaunty crest who whistles little tunes and bows its head for gentle scratches." },
  { id: "goldfish", kind: "fish", label: "bright orange goldfish", priceCents: 1200, detail: "A bright orange goldfish with flowing fins, happy in a tank or in a built-in aquarium." },
  { id: "angelfish", kind: "fish", label: "graceful tropical angelfish", priceCents: 2500, detail: "A graceful tropical angelfish that glides through the water like a slow silver sail." },
  { id: "baby-turtle", kind: "turtle", label: "tiny baby turtle", priceCents: 5500, detail: "A tiny baby turtle, small enough to sit in your palm, who paddles happily and basks under a warm lamp." },
  { id: "wise-turtle", kind: "turtle", label: "calm, wise older turtle", priceCents: 7000, detail: "A calm, wise older turtle with a patterned shell, in no hurry about anything, ever. A peaceful roommate." },
  { id: "floppy-bunny", kind: "bunny", label: "floppy-eared bunny who hops in happy circles", priceCents: 6500, detail: "A floppy-eared bunny with the softest fur, who hops in happy circles — boing, boing — and melts into a puddle when you stroke those long ears." },
  { id: "tiny-bunny", kind: "bunny", label: "tiny baby bunny, small enough for two hands", priceCents: 8000, detail: "A tiny baby bunny, small enough to rest in two hands, with a twitchy nose and sudden joyful hops — boing! Loves hay, apple bites, and being talked to softly." },
  { id: "maine-coon-cat", kind: "cat", label: "big fluffy Maine Coon cat", priceCents: 18000, detail: "A big fluffy Maine Coon with a lion-like ruff, tufted ears, and a gentle, dog-like way of following you from room to room." },
  { id: "siamese-cat", kind: "cat", label: "talkative Siamese cat", priceCents: 16000, detail: "A sleek Siamese cat with blue eyes and a lot to say. This one will answer you back and supervise everything you do." },
  { id: "persian-cat", kind: "cat", label: "soft Persian cat who loves brushing", priceCents: 17000, detail: "A soft, long-haired Persian cat who melts when brushed and prefers a calm lap and a quiet sunny corner." },
  { id: "ragdoll-cat", kind: "cat", label: "floppy Ragdoll cat", priceCents: 16500, detail: "A Ragdoll cat who goes happily floppy in your arms, with soft blue eyes and a purr like a little motor." },
  { id: "labrador-puppy", kind: "dog", label: "waggly Labrador puppy", priceCents: 22000, detail: "A waggly Labrador puppy who loves people, water, and carrying toys around to show everybody." },
  { id: "golden-retriever", kind: "dog", label: "sweet Golden Retriever", priceCents: 24000, detail: "A sweet Golden Retriever with a soft golden coat, a gentle mouth for carrying things, and a smile for everyone." },
  { id: "french-bulldog", kind: "dog", label: "snorty little French Bulldog", priceCents: 26000, detail: "A snorty little French Bulldog with bat ears, a sturdy body, and a talent for comic timing." },
  { id: "dachshund", kind: "dog", label: "long little Dachshund", priceCents: 19000, detail: "A long little Dachshund — a sausage dog with short legs, a big bark, and a brave heart." },
  { id: "canary", kind: "bird", label: "singing yellow canary", priceCents: 7000, detail: "A bright yellow canary who sings clear, cheerful songs in the morning light." },
  { id: "lovebird", kind: "bird", label: "peach-faced lovebird", priceCents: 8500, detail: "A peach-faced lovebird, small and bright, who loves shredding paper strips and tucking them in its feathers." },
  { id: "zebra-finch", kind: "bird", label: "tiny zebra finch who beeps softly", priceCents: 3500, detail: "A tiny zebra finch with striped cheeks who beeps softly and hops from perch to perch all day." },
  { id: "betta-fish", kind: "fish", label: "flowing-finned betta fish", priceCents: 1800, detail: "A betta fish with long flowing fins that ripple like a ribbon when it swims." },
  { id: "guppy", kind: "fish", label: "rainbow-tailed guppy", priceCents: 900, detail: "A little guppy with a rainbow fan tail, always wiggling and exploring." },
  { id: "neon-tetra", kind: "fish", label: "glowing neon tetra", priceCents: 700, detail: "A tiny neon tetra with a glowing blue stripe that shines as it swims with its friends." },
  { id: "cory-catfish", kind: "fish", label: "busy little cory catfish", priceCents: 1400, detail: "A busy little cory catfish who snuffles along the gravel with its whiskers, keeping the tank floor tidy." },
] as const;
type CuddlyPetClientId = (typeof CUDDLY_PETS_CLIENT)[number]["id"];

/** Adopting at the pet shop: meet each pet, hear the price, give
 *  them a name, and adopt. The pet joins the same saved pets list as
 *  home adoption — pet-friendly apartments only, $200 pet deposit
 *  once, $50 a month pet rent, all said out loud before you tap. */
function CuddlyAdoptionPanel({ player, petList, say, invalidate }: { player: Player; petList: Pet[]; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [petName, setPetName] = useState("");
  const [petNameError, setPetNameError] = useState("");
  const adopt = useMutation({
    mutationFn: async (petId: CuddlyPetClientId) => await api.adoptPetFromCuddly({ petId, name: petName.trim() }),
    onSuccess: async (result, petId) => {
      if (petId.includes("bunny")) { await playBoing(); await delay(ANNOUNCE_GAP_MS); }
      say(result.narration); setPetName(""); setPetNameError("");
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const depositNote = player.petDepositPaid
    ? "Your $200 pet deposit is already paid, so adopting adds the adoption price plus the first month's $50 pet rent."
    : "Adopting adds the adoption price, the one-time $200 pet deposit, and the first month's $50 pet rent.";
  return (
    <div className="mt-6">
      <h3 className="font-display text-xl font-semibold">Pets waiting for a home at the pet shop</h3>
      <p className="mt-1 text-base leading-relaxed">
        {player.petFriendly
          ? `Your apartment is pet-friendly, so a pet from the pet shop can come home with you today. ${depositNote} Pet rent is $50 a month after that.`
          : "Your apartment isn't pet-friendly yet, so the pet shop can't send a pet home with you today. Visit Harbor Leasing — leasing office to view pet-friendly apartments — some even have a built-in aquarium — and move first. You can still meet the pets and buy supplies here."}
        {player.hasAquarium ? " Your apartment has the big built-in aquarium, so fish will feel right at home." : ""}
      </p>
      {petList.length > 0 && (
        <p className="mt-2 text-base">
          Your pets at home now: {petList.map((pt) => `${pt.name} the ${pt.kind}`).join(", ")}.
        </p>
      )}
      <button
        type="button"
        onClick={async () => {
          await playBoing();
          await delay(ANNOUNCE_GAP_MS);
          await playBoing();
          await delay(ANNOUNCE_GAP_MS);
          say("In the bunny pen, the bunnies are hopping — boing, boing — happy circles, ears bouncing, one tiny bunny doing a joyful twist in mid-air. Bunnies are adoptable here now, right alongside the cats and dogs.");
        }}
        className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
      >
        Watch the bunnies hop in their pen
      </button>
      <p className="mt-4 text-base">More breeds are waiting now — Maine Coon, Siamese, Persian, and Ragdoll cats; Labrador, Golden Retriever, French Bulldog, and Dachshund dogs; canaries, lovebirds, and zebra finches; bettas, guppies, neon tetras, and cory catfish. Pick a kind to hear only those pets:</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Show pets by kind">
        {([["all", "All pets"], ["cat", "Cats"], ["dog", "Dogs"], ["bird", "Birds"], ["fish", "Fish"], ["turtle", "Turtles"], ["bunny", "Bunnies"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={kindFilter === key}
            onClick={() => {
              setKindFilter(key);
              const count = key === "all" ? CUDDLY_PETS_CLIENT.length : CUDDLY_PETS_CLIENT.filter((pet) => pet.kind === key).length;
              say(key === "all" ? `Showing all ${count} pets waiting at the pet shop.` : `Showing ${count} ${label.toLowerCase()} waiting at the pet shop.`);
            }}
            className={`min-h-11 rounded-full border px-4 py-2 text-base font-medium ${kindFilter === key ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--surface)]"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <label htmlFor="cuddly-pet-name" className="mt-4 block text-lg font-medium">
        Your new pet's name — type it here first, then tap Adopt on the pet you choose
      </label>
      <input
        {...FIELDS.adoptPetFromCuddly.name}
        id="cuddly-pet-name"
        className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg"
        value={petName}
        onChange={(e) => setPetName(e.target.value)}
        autoComplete="off"
      />
      {petNameError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{petNameError}</p>}
      <ul className="mt-4 space-y-4">
        {CUDDLY_PETS_CLIENT.filter((pet) => kindFilter === "all" || pet.kind === kindFilter).map((pet) => (
          <li key={pet.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-lg font-medium capitalize">
              {pet.label} — {pet.kind} — {money(pet.priceCents)} adoption price
            </p>
            <p className="mt-1 text-base leading-relaxed">{pet.detail}</p>
            <button
              type="button"
              disabled={adopt.isPending}
              onClick={() => {
                if (!petName.trim()) {
                  setPetNameError(`Give your ${pet.kind} a name first — type it in the name box above — then tap Adopt.`);
                  say(`Give your ${pet.kind} a name first. Type it in the name box above the list of pets, then tap Adopt on the ${pet.label}.`);
                  document.getElementById("cuddly-pet-name")?.focus();
                  return;
                }
                setPetNameError("");
                adopt.mutate(pet.id);
              }}
              className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              aria-label={`Adopt the ${pet.label}, a ${pet.kind}, from the pet shop, for ${money(pet.priceCents)}${player.petDepositPaid ? " plus the first month's $50 pet rent" : " plus the $200 pet deposit and the first month's $50 pet rent"}`}
            >
              Adopt the {pet.label} — {money(pet.priceCents)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Every other place in Selena's planned city: the mall, café,
 *  restaurant, bakery, grocery, furniture, bookstore, library, car
 *  shop, bank, DMV, antique, thrift, phone, daycare, hospital, park.
 *  One shared shape: a description, labeled services/actions, and —
 *  where the place sells things — items that work exactly like the
 *  clothing store: tap to open, pick a color/kind, add to the same
 *  shopping cart, check out the same way. */


/** Work at the pet shop (Selena, Dec 2026): a real job here.
 *  Clean each animal area step by step — cat, dog, bunny, bird, and
 *  turtle areas — and clean the fish tanks and aquarium with the
 *  actual steps, filter included. One current step at a time, in
 *  order, finished steps checked off. $12.00 per finished area. */
const CUDDLY_WORK_TASKS: { id: string; title: string; steps: { label: string; detail: string; sound: KitchenSound }[] }[] = [
  {
    id: "cat-area",
    title: "Clean the cat area",
    steps: [
      { label: "Wash your hands and put on gloves", detail: "Clean hands first, so nothing travels from one animal area to the next.", sound: "sink-rinse" },
      { label: "Scoop every litter box", detail: "Scoop out the clumps and solids, bag them, and top the litter back up level.", sound: "bagging" },
      { label: "Wash the food and water bowls", detail: "Hot soapy water, rinse well, dry, then fresh water and a measured scoop of kibble.", sound: "sink-rinse" },
      { label: "Shake out and wash the cat beds and blankets", detail: "Shake the fur and litter dust outside, wash the blankets, and put down clean dry bedding.", sound: "bagging" },
      { label: "Sweep and mop the cat area floor", detail: "Sweep up litter scatter and fur, then mop and let the floor dry before the cats walk on it.", sound: "sweeping" },
      { label: "Check every cat over", detail: "Eyes clear, ears clean, eating well, litter box used. Note anything odd for the vet list, then give scratches.", sound: "tray" },
    ],
  },
  {
    id: "dog-area",
    title: "Clean the dog area",
    steps: [
      { label: "Wash your hands and put on gloves", detail: "Clean hands first, every area, every time.", sound: "sink-rinse" },
      { label: "Pick up and bag all the waste", detail: "Bag it, tie it, and take it straight to the outside bin so the smell leaves with it.", sound: "bagging" },
      { label: "Wash the food and water bowls", detail: "Scrub the slime from the water bowls, rinse, and refill with fresh cold water.", sound: "sink-rinse" },
      { label: "Wash the dog beds and blankets", detail: "Shake them out, wash hot, and put down clean dry bedding in every kennel.", sound: "bagging" },
      { label: "Sweep, mop, and disinfect the kennel floors", detail: "Sweep, mop with pet-safe disinfectant, rinse if the label says to, and let it dry fully.", sound: "sweeping" },
      { label: "Check every dog over", detail: "Paws, ears, appetite, and energy. Fresh chew toys in, worn ones out, and belly rubs all round.", sound: "tray" },
    ],
  },
  {
    id: "bunny-pen",
    title: "Clean the bunny pen",
    steps: [
      { label: "Wash your hands", detail: "Bunnies are delicate — clean hands, gentle moves, no sudden grabs.", sound: "sink-rinse" },
      { label: "Empty and wash the litter tray", detail: "Tip out the old litter, wash the tray, dry it, and refill with fresh litter and a layer of hay on top.", sound: "bagging" },
      { label: "Sweep up hay and droppings", detail: "Bunnies scatter hay everywhere — sweep the pen floor clean, corner to corner.", sound: "sweeping" },
      { label: "Wash the water bowl and bottle", detail: "Scrub out any green film, rinse well, and refill with fresh water. Check the bottle drips properly.", sound: "sink-rinse" },
      { label: "Fresh hay, pellets, and greens", detail: "A big armful of fresh hay — bunnies need hay all day — measured pellets, and a handful of washed greens.", sound: "bagging" },
      { label: "Check every bunny over", detail: "Eating hay, hopping happily — boing — clean bottoms and bright eyes. A stroke between the ears for each.", sound: "boing" },
    ],
  },
  {
    id: "bird-cages",
    title: "Clean the bird cages",
    steps: [
      { label: "Wash your hands", detail: "Clean hands before and after the birds — they are small and sensitive.", sound: "sink-rinse" },
      { label: "Slide out and empty the cage trays", detail: "Tip the old paper and seed husks into a bag, wash the trays, and line them with fresh paper.", sound: "bagging" },
      { label: "Wash the seed and water cups", detail: "Scrub, rinse, dry. Fresh seed in one, fresh water in the other — never yesterday's water.", sound: "sink-rinse" },
      { label: "Wipe the perches and bars", detail: "Warm water on a cloth, wipe every perch and bar where droppings land. No sprays near birds, ever.", sound: "tray" },
      { label: "Fresh millet and a cuttlebone check", detail: "A fresh millet spray clipped to the bars, and check the cuttlebone is still there for beaks and calcium.", sound: "bagging" },
      { label: "Check every bird over", detail: "Bright eyes, smooth feathers, singing and eating. Whistle back — the cockatiel will answer.", sound: "tray" },
    ],
  },
  {
    id: "turtle-habitat",
    title: "Clean the turtle habitat",
    steps: [
      { label: "Wash your hands well", detail: "Turtles can carry salmonella — wash before and especially after, every time.", sound: "sink-rinse" },
      { label: "Lift the turtles to a safe tub", detail: "Gentle two-hand lift into a clean tub with a little warm water while you work.", sound: "tray" },
      { label: "Siphon out a third of the water", detail: "Vacuum the gravel as you siphon, pulling out waste and old food from the bottom.", sound: "sink-rinse" },
      { label: "Scrub the glass and the basking rock", detail: "Algae pad on the glass, brush on the basking rock, no soap anywhere near the tank.", sound: "sink-rinse" },
      { label: "Refill with dechlorinated water", detail: "Match the temperature, add water conditioner, and pour in slowly so you do not stir up the gravel.", sound: "milk-pour" },
      { label: "Check the lamp and put the turtles back", detail: "Basking lamp warm and working, filter running, then turtles back in to bask like royalty.", sound: "tray" },
    ],
  },
  {
    id: "fish-tanks",
    title: "Clean the fish tanks and aquarium — filter included",
    steps: [
      { label: "Wash your hands and gather your tools", detail: "Bucket, gravel siphon, algae pad, water conditioner, and a towel. No soap on your hands — soap harms fish.", sound: "sink-rinse" },
      { label: "Test the water", detail: "Dip a test strip and read it: ammonia and nitrite should be zero, nitrate low. That tells you how much water to change.", sound: "tray" },
      { label: "Unplug the heater and filter", detail: "Switch off the heater and filter before the water level drops, so the heater never runs dry and the filter never sucks air.", sound: "tray" },
      { label: "Scrub the algae off the inside glass", detail: "Algae pad in slow circles on the inside glass. Wipe the outside with a dry cloth — never glass cleaner near a tank.", sound: "sink-rinse" },
      { label: "Siphon the gravel and take out a quarter of the water", detail: "Push the siphon into the gravel and vacuum as you drain about 20 to 25 percent of the water into the bucket. That bucket water is gold — keep it for the filter.", sound: "sink-rinse" },
      { label: "Clean the filter in the bucket of tank water", detail: "Open the filter and rinse the sponge and filter media in the bucket of old tank water — never under the tap, because chlorine kills the good bacteria that keep the water safe. Squeeze the sponge until the water runs clearer, check the impeller spins freely, clear the intake tube, and only replace carbon or pads if they are worn out.", sound: "sink-rinse" },
      { label: "Refill slowly with treated water", detail: "Fill the bucket with fresh water close to the tank temperature, add dechlorinator, wait a moment, then pour it in slowly over a plate or your hand so the gravel and plants are not blasted around.", sound: "milk-pour" },
      { label: "Restart the filter and heater", detail: "Plug the filter back in and watch for a strong, steady flow with no rattling. Plug the heater in and check the thermometer reads the right temperature.", sound: "dishwasher" },
      { label: "Final check — water, fish, and lid", detail: "Water clear, surface rippling gently from the filter, every fish swimming and breathing easy, lid back on, cords with a drip loop so water cannot run into the outlet. Done — a clean, safe aquarium.", sound: "tray" },
    ],
  },
];

function CuddlyWorkPanel({ player, say, invalidate }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [finished, setFinished] = useState<string[]>([]);
  const busyRef = useRef(false);
  const apply = useMutation({
    mutationFn: async () => await api.applyForJob({ jobId: "pet-shop-worker" }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const finishShift = useMutation({
    mutationFn: async () => await api.finishPetShopShift({ areasCleaned: finished.length }),
    onSuccess: (result) => { say(result.narration); setFinished([]); setOpenTask(null); setStepIndex(0); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const task = CUDDLY_WORK_TASKS.find((t) => t.id === openTask) ?? null;
  const canWork = player.currentJob === "pet-shop-worker";

  const doStep = async () => {
    if (!task || busyRef.current) return;
    const step = task.steps[stepIndex];
    if (!step) return;
    busyRef.current = true;
    try {
      await playKitchenSound(step.sound);
      await delay(ANNOUNCE_GAP_MS);
      if (stepIndex + 1 < task.steps.length) {
        const next = task.steps[stepIndex + 1];
        setStepIndex(stepIndex + 1);
        say(`${task.title} — Step ${stepIndex + 1} of ${task.steps.length} done: ${step.label}. ${step.detail} Next, Step ${stepIndex + 2} of ${task.steps.length}: ${next?.label}.`);
      } else {
        setFinished((prev) => (prev.includes(task.id) ? prev : [...prev, task.id]));
        setOpenTask(null);
        setStepIndex(0);
        say(`${task.title} — Step ${task.steps.length} of ${task.steps.length} done: ${step.label}. ${step.detail} That area is finished and checked off. ${finished.length + 1} area${finished.length === 0 ? "" : "s"} clean this shift — $12.00 each when you finish your shift. Pick another area, or finish your shift and get paid.`);
      }
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Clock in at the pet shop</h3>
      <p className="mt-1 text-base leading-relaxed">
        A real job at the pet shop: clean the cat, dog, bunny, bird, and turtle areas, and clean the
        fish tanks and aquarium step by step — the real steps, filter included. One step at a time, in
        order, checked off as you go. the pet shop pays $12.00 for every area you finish.
        {finished.length > 0 ? ` Areas finished this shift: ${finished.length} — ${money(finished.length * 1200)} earned so far.` : ""}
      </p>
      {!canWork ? (
        <button type="button" onClick={() => apply.mutate()} className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
          Apply for the Pet shop worker job at the pet shop
        </button>
      ) : task ? (
        <div className="mt-4">
          <h4 className="text-lg font-semibold">{task.title}</h4>
          <ol className="mt-2 space-y-1 text-base" aria-label={`${task.title} steps in order`}>
            {task.steps.map((step, i) => (
              <li key={step.label} className={i === stepIndex ? "font-semibold" : i < stepIndex ? "text-[var(--dim)]" : ""}>
                {i < stepIndex ? "✓ " : i === stepIndex ? "→ " : ""}Step {i + 1}: {step.label}
                {i < stepIndex ? " — done" : i === stepIndex ? " — you are here" : ""}
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => void doStep()}
            className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
            aria-label={`${task.title}, step ${stepIndex + 1} of ${task.steps.length}: ${task.steps[stepIndex]?.label ?? ""}`}
          >
            <span className="block text-lg font-semibold">Step {stepIndex + 1} of {task.steps.length}: {task.steps[stepIndex]?.label}</span>
            <span className="block text-sm opacity-90">{task.steps[stepIndex]?.detail}</span>
          </button>
          <button
            type="button"
            onClick={() => { setOpenTask(null); setStepIndex(0); say(`You put ${task.title.toLowerCase()} down for now. Finished areas stay checked off.`); }}
            className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
          >
            Put this area down for now
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {CUDDLY_WORK_TASKS.map((t) => {
            const done = finished.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                disabled={done}
                onClick={() => {
                  setOpenTask(t.id);
                  setStepIndex(0);
                  say(`${t.title}. ${t.steps.length} steps, in order. Step 1 of ${t.steps.length}: ${t.steps[0]?.label}. ${t.steps[0]?.detail}`);
                }}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg font-medium"
                aria-label={done ? `${t.title} — done, checked off` : `${t.title} — ${t.steps.length} steps, earns $12.00`}
              >
                {done ? `✓ ${t.title} — done` : `${t.title} — ${t.steps.length} steps · $12.00`}
              </button>
            );
          })}
          {finished.length > 0 && (
            <button
              type="button"
              onClick={() => finishShift.mutate()}
              className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
            >
              <span className="block text-lg font-semibold">Finish my pet shop shift and get paid {money(finished.length * 1200)}</span>
              <span className="block text-sm opacity-90">{finished.length} area{finished.length === 1 ? "" : "s"} cleaned at $12.00 each</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Café extras: pet-friendly (bring cats and dogs), café job application
 *  and shifts. The full menu is the catalog below; café music is the
 *  unchanged Café 1, 6, 8 rotation. */
function CafePanel({ player, petList, say, invalidate }: { player: Player; petList: Pet[]; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const [broughtPet, setBroughtPet] = useState<string | null>(null);
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const applyBarista = useMutation({
    mutationFn: async () => await api.applyForJob({ jobId: "barista" }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const workBarista = useMutation({
    mutationFn: async () => await api.workShift({}),
    onSuccess: async (result) => {
      await playKitchenSound("espresso");
      await delay(ANNOUNCE_GAP_MS);
      await playKitchenSound("milk-pour");
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const cafePets = petList.filter((pet) => pet.kind === "cat" || pet.kind === "dog");
  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Pet-friendly café — cats and dogs welcome</h3>
      <p className="mt-1 text-base leading-relaxed">
        This café is pet-friendly: bring your cat or your dog right inside. There is a water bowl by
        the door, a sunny spot by the window, and nobody minds a happy tail under the table.
        {broughtPet ? ` ${broughtPet} is here with you now, settled in like a regular.` : ""}
      </p>
      {cafePets.length === 0 ? (
        <p className="mt-2 text-base text-[var(--dim)]">
          You don't have a cat or dog yet — the pet shop has cats, dogs, and bunnies waiting for a home.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {cafePets.map((pet) => (
            <button
              key={pet.id}
              type="button"
              onClick={async () => {
                await playShopBell();
                await delay(ANNOUNCE_GAP_MS);
                setBroughtPet(pet.name);
                say(
                  pet.kind === "dog"
                    ? `The shop bell rings and you bring ${pet.name} the dog into the café. ${pet.name} gets a drink from the water bowl, a scratch from the barista, and flops down under your table with a happy sigh.`
                    : `The shop bell rings and you bring ${pet.name} the cat into the café in the carrier. ${pet.name} claims the sunny window spot, purrs at the warm milk smell, and supervises your coffee like it was the plan all along.`,
                );
              }}
              className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium"
              aria-label={`Bring ${pet.name} the ${pet.kind} into the café`}
            >
              Bring {pet.name} the {pet.kind} into the café
            </button>
          ))}
        </div>
      )}
      <h4 className="mt-5 text-lg font-semibold">Work at the café</h4>
      <p className="mt-1 text-base">
        {player.currentJob === "barista"
          ? "You're the café barista. Work a shift: espresso, steamed milk, boba teas, and every regular's usual."
          : player.currentJob === "server"
            ? "You're a server — your hands-on serving shifts are below. You can also apply to be the café barista."
            : "Apply for the Barista job and work shifts here, or apply as a Restaurant server for the hands-on serving shifts below."}
      </p>
      <div className="mt-3 space-y-3">
        {player.currentJob !== "barista" && (
          <button type="button" onClick={() => applyBarista.mutate()} className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
            Apply for the Barista job at the café
          </button>
        )}
        {player.currentJob === "barista" && (
          <button type="button" onClick={() => workBarista.mutate()} className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
            Clock in to my barista shift at the café
          </button>
        )}
      </div>
    </div>
  );
}

const BAKERY_CUSTOMERS = ["María", "James", "Sofia", "Miguel", "Emma", "Carlos", "Lucía", "Noah", "Valentina", "Diego", "Ava", "Mateo"] as const;
const BAKERY_TRAY_POOL: { name: string; priceCents: number }[] = [
  { name: "vanilla concha", priceCents: 475 },
  { name: "chocolate concha", priceCents: 475 },
  { name: "plain churro with cinnamon sugar", priceCents: 575 },
  { name: "chocolate stuffed churro", priceCents: 575 },
  { name: "glazed donut", priceCents: 425 },
  { name: "jelly filled donut", priceCents: 425 },
  { name: "chocolate éclair", priceCents: 650 },
  { name: "almond croissant", priceCents: 595 },
  { name: "pineapple empanada", priceCents: 475 },
  { name: "tres leches cake slice", priceCents: 695 },
  { name: "flan cup", priceCents: 695 },
  { name: "fruit cocktail jello cup", priceCents: 695 },
  { name: "cinnamon roll", priceCents: 625 },
  { name: "chocolate chip cookie", priceCents: 375 },
  { name: "vanilla cupcake", priceCents: 575 },
  { name: "apple pie slice", priceCents: 795 },
  { name: "marranito gingerbread pig", priceCents: 475 },
  { name: "polvorón, pink", priceCents: 475 },
];
// Each prep step carries its OWN sound. Coffee flow (Selena, Dec 2026):
// tap Brew and hear the espresso machine (Kitchen 18), then Pour the
// coffee with the pouring-water sound (Kitchen 5 family — no coffee
// pour was picked). Never the whistling kettle for coffee or for
// handing over the creamer; that handoff is a neutral tray set-down.
// The kettle whistle is only for kettle / tea water.
const BAKERY_DRINKS: { name: string; priceCents: number; sound: KitchenSound; prep: { label: string; sound: KitchenSound }[] }[] = [
  { name: "basic coffee, sweetened with two sugar packets and creamer — they stir it themselves", priceCents: 450, sound: "espresso", prep: [{ label: "Brew the coffee", sound: "espresso" }, { label: "Pour the coffee", sound: "milk-pour" }, { label: "Hand over two sugar packets and the creamer", sound: "tray" }] },
  { name: "basic coffee, black", priceCents: 450, sound: "espresso", prep: [{ label: "Brew the coffee", sound: "espresso" }, { label: "Pour the coffee, black and hot", sound: "milk-pour" }] },
  { name: "chocolate milk", priceCents: 450, sound: "milk-pour", prep: [{ label: "Pour the chocolate milk, cold and sweet", sound: "milk-pour" }] },
  { name: "strawberry milk", priceCents: 450, sound: "milk-pour", prep: [{ label: "Pour the strawberry milk, pink and cold", sound: "milk-pour" }] },
  { name: "orange juice", priceCents: 450, sound: "juice-pour", prep: [{ label: "Pour the orange juice", sound: "juice-pour" }] },
  { name: "mango juice", priceCents: 450, sound: "milk-pour", prep: [{ label: "Pour the mango juice", sound: "milk-pour" }] },
];
const CAKE_DESIGNS = ["roses", "sunflowers", "snowflakes", "butterflies", "stars", "hearts", "rainbow", "ocean waves", "garden flowers", "chocolate drip", "rainbow sprinkles all over", "pearl dots", "ribbon bows", "cute cartoon animals", "elegant plain"] as const;
const CAKE_FROSTINGS = ["chocolate", "vanilla", "buttercream"] as const;
const CAKE_SPRINKLES = ["rainbow sprinkles", "chocolate sprinkles", "pink sprinkles", "blue sprinkles", "gold sprinkles", "silver sprinkles", "pastel sprinkles", "star sprinkles", "heart sprinkles", "no sprinkles"] as const;
const PREP_INGREDIENTS: { key: string; label: string; sound: KitchenSound }[] = [
  { key: "flour", label: "flour", sound: "flour-scoop" },
  { key: "sugar", label: "sugar", sound: "flour-scoop" },
  { key: "butter", label: "butter", sound: "spreading" },
  { key: "eggs", label: "eggs", sound: "egg-crack" },
  { key: "milk", label: "milk", sound: "milk-pour" },
  { key: "vanilla", label: "vanilla", sound: "milk-pour" },
  { key: "cinnamon", label: "cinnamon", sound: "flour-scoop" },
];


/** What the bakery Prep popup can make (Selena, Dec 2026): tap Prep,
 *  pick donuts, cookies, or another treat, type how many, tap Done
 *  next to the box, follow the numbered steps, oven, take out,
 *  decorate, box up, then display case or back room for tomorrow. */
const PREP_ITEMS: { id: string; label: string; shape: string; shapeSound: KitchenSound; decorations: string[] }[] = [
  { id: "donuts", label: "donuts", shape: "Roll the dough out and cut the rings, then let them rise puffy on the tray.", shapeSound: "rolling-dough", decorations: ["glazed, shiny and sweet", "chocolate frosted with rainbow sprinkles", "dusted with powdered sugar", "rolled in cinnamon sugar", "left plain and golden"] },
  { id: "cookies", label: "cookies", shape: "Scoop the cookie dough onto the sheet, one round scoop at a time, evenly spaced.", shapeSound: "cookie-scoop", decorations: ["extra chocolate chips pressed on top", "rainbow sprinkles all over", "a frosting drizzle", "a pinch of flaky salt", "left plain, warm and soft"] },
  { id: "conchas", label: "conchas", shape: "Shape the dough into round buns and press the sweet shell topping on top, scored like a shell.", shapeSound: "dough-mix", decorations: ["vanilla shell topping", "chocolate shell topping", "pink shell topping", "half vanilla, half chocolate"] },
  { id: "cupcakes", label: "cupcakes", shape: "Line the pan with papers and fill each cup two-thirds full with batter.", shapeSound: "dough-mix", decorations: ["buttercream swirls with rainbow sprinkles", "chocolate frosting with chocolate sprinkles", "pink frosting with heart sprinkles", "vanilla frosting, elegant and plain"] },
  { id: "churros", label: "churros", shape: "Pipe the dough into long ridged sticks on the tray, straight and even.", shapeSound: "dough-mix", decorations: ["rolled in cinnamon sugar", "dipped in chocolate", "filled with caramel", "filled with vanilla cream", "left plain and crisp"] },
  { id: "croissants", label: "croissants", shape: "Roll the laminated dough into triangles and roll each one up into a crescent.", shapeSound: "rolling-dough", decorations: ["brushed with butter, golden and flaky", "filled with chocolate", "filled with almond cream", "dusted with powdered sugar"] },
  { id: "cinnamon-rolls", label: "cinnamon rolls", shape: "Roll the dough flat, spread cinnamon sugar, roll it into a log, and slice the spirals.", shapeSound: "rolling-dough", decorations: ["cream cheese frosting, melting in", "vanilla glaze dripping down", "extra cinnamon sugar on top", "left plain and warm"] },
  { id: "empanadas", label: "empanadas", shape: "Roll circles of dough, spoon the filling in, fold, and crimp the edges shut with a fork.", shapeSound: "rolling-dough", decorations: ["pineapple filled, sugared on top", "apple cinnamon filled", "dusted with powdered sugar", "left plain and golden"] },
  { id: "pies", label: "pies", shape: "Roll the crust into the pans, fill them full, and crimp the edges pretty.", shapeSound: "rolling-dough", decorations: ["lattice crust, woven over the top", "a whole top crust with steam vents", "crumb topping, buttery and sweet", "sugar sprinkled over the crust"] },
];

/** The bakery behind the counter: customers grab a tray and pick their
 *  own pastries, you bag item by item (or automatically), handle drinks
 *  and cake orders, prep and bake (manual or automatic), ring up cash
 *  or card with automatic money and change, keep the order book, and
 *  watch the back-room stock. Timed mode is a switch, default not timed. */
function BakeryWorkPanel({ player, say, invalidate, onShiftChange }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void; onShiftChange?: (active: boolean) => void }) {
  const queryClient = useQueryClient();
  const bakery = useQuery({ queryKey: ["bakery-state"], queryFn: () => api.getBakeryState({}) });
  const refreshBakery = () => queryClient.invalidateQueries({ queryKey: ["bakery-state"] });
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const [switches, setSwitches] = useState<{ manualBagging: boolean; manualPrep: boolean; autoBaking: boolean; timed: boolean }>(() => {
    try {
      const raw = window.localStorage.getItem("grand-aurora-bakery-switches");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{ manualBagging: boolean; manualPrep: boolean; autoBaking: boolean; timed: boolean }>;
        return {
          manualBagging: parsed.manualBagging !== false,
          manualPrep: parsed.manualPrep !== false,
          autoBaking: parsed.autoBaking !== false,
          timed: parsed.timed === true,
        };
      }
    } catch { /* start with defaults */ }
    return { manualBagging: true, manualPrep: true, autoBaking: true, timed: false };
  });
  const saveSwitches = (next: typeof switches) => {
    setSwitches(next);
    try { window.localStorage.setItem("grand-aurora-bakery-switches", JSON.stringify(next)); } catch { /* just won't persist */ }
  };
  type Stage = "idle" | "tray" | "drink" | "checkout" | "done";
  const [stage, setStage] = useState<Stage>("idle");
  // Customers come in AUTOMATICALLY during a shift (Selena, Dec 2026)
  // instead of the player choosing when each one arrives. She starts
  // and finishes the shift; in between, the bell rings on its own.
  const [shiftActive, setShiftActive] = useState(false);
  // Close shop (Selena, 2026-12-29): no new customers come in, but
  // prep in the back still works. End shift is separate — fully done.
  const [shopClosed, setShopClosed] = useState(false);
  const [customerIndex, setCustomerIndex] = useState(0);
  const [served, setServed] = useState(0);
  const [tray, setTray] = useState<{ name: string; priceCents: number }[]>([]);
  const [baggedItems, setBaggedItems] = useState<{ name: string; priceCents: number }[]>([]);
  const [drinkIndex, setDrinkIndex] = useState(0);
  const [drinkStep, setDrinkStep] = useState(0);
  // Prep and bake is ONE orderly numbered flow (Selena, Dec 2026):
  // steps in order, one current step prominent with the only button,
  // finished steps checked off in the list below it. The manual /
  // automatic choices are locked in when Step 1 is done, so flipping
  // a switch mid-batch can never scramble the steps.
  const [bakeStep, setBakeStep] = useState(0);
  const [bakeStarted, setBakeStarted] = useState(false);
  const [bakeDone, setBakeDone] = useState(false);
  const [bakeManual, setBakeManual] = useState(true);
  const [bakeAutoOven, setBakeAutoOven] = useState(true);
  // The Prep popup: choose -> amount (box + Done) -> numbered steps
  // -> decorate -> box up -> display or back room.
  const [prepOpen, setPrepOpen] = useState(false);
  const [prepStage, setPrepStage] = useState<"choose" | "amount" | "steps" | "decorate" | "box" | "destination" | "done">("choose");
  const [prepItemId, setPrepItemId] = useState<string>("donuts");
  const [prepAmountText, setPrepAmountText] = useState("");
  const [prepAmount, setPrepAmount] = useState(0);
  const [prepAmountError, setPrepAmountError] = useState("");
  const [prepDecoration, setPrepDecoration] = useState("");
  const prepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const prepAmountRef = useRef<HTMLInputElement | null>(null);
  const prepItem = PREP_ITEMS.find((item) => item.id === prepItemId) ?? PREP_ITEMS[0]!;
  const bakeBusyRef = useRef(false);
  const bagBusyRef = useRef(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [orderWhat, setOrderWhat] = useState("a dozen cupcakes");
  const [orderName, setOrderName] = useState("");
  const [orderNameError, setOrderNameError] = useState("");
  const [cakeDesign, setCakeDesign] = useState<string>(CAKE_DESIGNS[0]);
  const [cakeFrosting, setCakeFrosting] = useState<string>(CAKE_FROSTINGS[2]);
  const [cakeSprinkles, setCakeSprinkles] = useState<string>(CAKE_SPRINKLES[0]);
  const [cakeMessage, setCakeMessage] = useState("");
  const customer = BAKERY_CUSTOMERS[customerIndex % BAKERY_CUSTOMERS.length] ?? "María";
  const drink = BAKERY_DRINKS[drinkIndex % BAKERY_DRINKS.length] ?? BAKERY_DRINKS[0]!;
  // The total is EVERYTHING the customer is buying: items still on the
  // tray + items already bagged + the drink. (Bagging used to remove
  // items from the tray and out of the total, so checkout fell back to
  // just the drink price.)
  const trayTotal =
    tray.reduce((sum, item) => sum + item.priceCents, 0) +
    baggedItems.reduce((sum, item) => sum + item.priceCents, 0) +
    drink.priceCents;

  const applyBaker = useMutation({
    mutationFn: async () => await api.applyForJob({ jobId: "baker" }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const useSupplies = useMutation({
    mutationFn: async (keys: string[]) => await api.useBakerySupplies({ keys }),
    onError: errorSay,
    onSettled: refreshBakery,
  });
  const sale = useMutation({
    mutationFn: async (payMethod: "cash" | "card") =>
      await api.completeBakerySale({
        customerName: customer,
        items: [...baggedItems, ...tray],
        drinkName: drink.name,
        drinkPriceCents: drink.priceCents,
        payMethod,
      }),
    onSuccess: async (result) => {
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      say(`${result.narration} You hand ${customer} the bag — bag closing, handed over with a smile.`);
      setServed((count) => count + 1);
      setStage("done");
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const placeOrder = useMutation({
    mutationFn: async (args: { customerName: string; description: string; priceCents: number }) => await api.placeBakeryOrder(args),
    onSuccess: async (result) => {
      await playKitchenSound("cardboard-pack");
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
      setOrderName("");
      setCakeMessage("");
    },
    onError: errorSay,
    onSettled: refreshBakery,
  });
  const prepareOrder = useMutation({
    mutationFn: async (orderId: number) => await api.prepareBakeryOrder({ orderId }),
    onSuccess: async (result) => {
      await playKitchenSound("oven-open");
      await delay(ANNOUNCE_GAP_MS);
      await playKitchenSound("cardboard-pack");
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: errorSay,
    onSettled: refreshBakery,
  });
  const deliverOrder = useMutation({
    mutationFn: async (orderId: number) => await api.deliverBakeryOrder({ orderId }),
    onSuccess: async (result) => {
      await playShopBell();
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: errorSay,
    onSettled: () => { refreshBakery(); invalidate(); },
  });
  const finishShift = useMutation({
    mutationFn: async () => await api.finishBakeryShift({ customersServed: served }),
    onSuccess: (result) => { say(result.narration); setServed(0); setStage("idle"); setShiftActive(false); setShopClosed(false); setTray([]); setBaggedItems([]); onShiftChange?.(false); },
    onError: errorSay,
    onSettled: invalidate,
  });

  const endShift = () => {
    if (served > 0) {
      finishShift.mutate();
      return;
    }
    setStage("idle");
    setShiftActive(false);
    setShopClosed(false);
    setTray([]);
    setBaggedItems([]);
    onShiftChange?.(false);
    say("End shift — you clock out of the bakery. No customers served this shift, so no shift pay this time. The customer Grab a tray option is back.");
  };

  const savePrepBatch = useMutation({
    mutationFn: async (destination: "display" | "back") =>
      await api.saveBakeryPrepBatch({ itemName: prepItem.label, amount: prepAmount, decoration: prepDecoration, destination }),
    onSuccess: async (result) => {
      await playKitchenSound("cardboard-pack");
      await delay(ANNOUNCE_GAP_MS);
      setPrepStage("done");
      say(`${result.narration} Prep another batch any time — tap Prep and pick what to make.`);
    },
    onError: errorSay,
    onSettled: refreshBakery,
  });

  const soundThenSay = async (sound: KitchenSound, text: string) => {
    await playKitchenSound(sound);
    await delay(ANNOUNCE_GAP_MS);
    say(text);
  };

  const nextCustomer = async (index = customerIndex) => {
    const arriving = BAKERY_CUSTOMERS[index % BAKERY_CUSTOMERS.length] ?? "María";
    // Realistic variety (Selena, Dec 2026): some customers order one
    // thing, some order ten — never always three. Weighted so small
    // orders are common and big family orders happen too.
    const countRoll = Math.random();
    const itemCount = countRoll < 0.18 ? 1 : countRoll < 0.38 ? 2 : countRoll < 0.55 ? 3 : countRoll < 0.68 ? 4 : countRoll < 0.78 ? 5 : countRoll < 0.86 ? 6 : countRoll < 0.92 ? 7 : countRoll < 0.96 ? 8 : countRoll < 0.99 ? 9 : 10;
    const items = Array.from({ length: itemCount }, () => BAKERY_TRAY_POOL[Math.floor(Math.random() * BAKERY_TRAY_POOL.length)]!).filter(Boolean);
    setTray(items);
    setBaggedItems([]);
    setDrinkIndex(index);
    setDrinkStep(0);
    setStage("tray");
    await playShopBell();
    await delay(ANNOUNCE_GAP_MS);
    await playKitchenSound("tray");
    await delay(ANNOUNCE_GAP_MS);
    say(
      `The shop bell rings — ${arriving}, one of your regulars, comes in on their own, grabs a tray, and picks their own pastries from the racks with the tongs. ${arriving} brings the tray to your counter and puts it down: ${items.length} item${items.length === 1 ? "" : "s"} — ${items.map((item) => `the ${item.name}, ${money(item.priceCents)}`).join("; ")}. And a drink order for you behind the counter: ${BAKERY_DRINKS[index % BAKERY_DRINKS.length]?.name}. Serving goes in order: Step 1, bag the tray; Step 2, make the drink; Step 3, checkout. ${switches.manualBagging ? `Step 1 now: bag item 1 of ${items.length}, the ${items[0]?.name} — only that button is showing.` : "Step 1 now: automatic bagging is on — tap the one button and everything gets bagged for you."}${switches.timed ? " Timed mode is on: serve them briskly!" : " Not timed — take all the time you need."}`,
    );
  };

  // Bagging glitch fix (Selena, Dec 2026): the tray used to update
  // BEFORE the bagging sound, so the button changed to the next item
  // under her finger and VoiceOver announced the wrong step/item.
  // Now: one bag at a time (extra taps while the sound plays do
  // nothing), the sound finishes first, THEN the tray updates and
  // the announcement counts items — "item 2 of 5 bagged" — so the
  // item count is never confused with the serving step number.
  const bagOne = async (index: number) => {
    if (bagBusyRef.current) return;
    const item = tray[index];
    if (!item) return;
    bagBusyRef.current = true;
    try {
      const totalItems = baggedItems.length + tray.length;
      const baggedNumber = baggedItems.length + 1;
      const remaining = tray.filter((_, i) => i !== index);
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      setTray(remaining);
      setBaggedItems((prev) => [...prev, item]);
      if (remaining.length > 0) {
        say(`Item ${baggedNumber} of ${totalItems} bagged: the ${item.name} — no beep, just the bag rustling — checked off in the bag. Still Step 1 of 3, bagging the tray. Next, item ${baggedNumber + 1} of ${totalItems}: the ${remaining[0]?.name}. Only that button is showing.`);
      } else {
        setStage("drink");
        say(`Item ${baggedNumber} of ${totalItems} bagged: the ${item.name} — no beep, just the bag rustling. Step 1 of 3 done: the whole tray is bagged, all ${totalItems} item${totalItems === 1 ? "" : "s"}. Step 2 of 3: make the drink — ${drink.name}. ${switches.manualPrep ? `Manual prep is on — Drink step 1 of ${drink.prep.length}: ${drink.prep[0]?.label}. One step at a time, in order.` : "Automatic prep is on — one tap and it's made."}`);
      }
    } finally {
      bagBusyRef.current = false;
    }
  };

  const bagAllAuto = async () => {
    if (bagBusyRef.current) return;
    bagBusyRef.current = true;
    try {
      const count = tray.length;
      const all = [...baggedItems, ...tray];
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      setBaggedItems(all);
      setTray([]);
      setStage("drink");
      say(`Automatic bagging: all ${count} tray items are bagged for you, rustle rustle, no beeps. Step 1 of 3 done. Step 2 of 3: make the drink — ${drink.name}.`);
    } finally {
      bagBusyRef.current = false;
    }
  };

  const drinkNextStep = async () => {
    const steps = drink.prep;
    const step = steps[drinkStep] ?? steps[0];
    const stepLabel = step?.label ?? "Make the drink";
    await playKitchenSound(step?.sound ?? drink.sound);
    await delay(ANNOUNCE_GAP_MS);
    if (drinkStep + 1 < steps.length) {
      setDrinkStep(drinkStep + 1);
      say(`Drink step ${drinkStep + 1} of ${steps.length} done — ${stepLabel}, checked off. Next, Drink step ${drinkStep + 2} of ${steps.length}: ${steps[drinkStep + 1]?.label}.`);
    } else {
      setStage("checkout");
      say(`Drink step ${steps.length} of ${steps.length} done — ${stepLabel}. Step 2 of 3 done: the ${drink.name} is ready. Step 3 of 3, checkout: Cash and Pay with card are right at the top. The total is ${money(trayTotal)}, and the money and change are automatic.`);
    }
  };

  // The numbered prep-and-bake steps, in order. Manual prep lists
  // every ingredient as its own step; automatic prep folds them into
  // one step. Either way the oven and finishing steps follow in the
  // same order, and only the current step has a button.
  const effectiveManual = bakeStarted ? bakeManual : switches.manualPrep;
  const effectiveAutoOven = bakeStarted ? bakeAutoOven : switches.autoBaking;
  type BakeStepDef = {
    id: string;
    title: string;
    instruction: string;
    button: string;
    ingredient?: (typeof PREP_INGREDIENTS)[number];
  };
  const bakeSteps: BakeStepDef[] = [
    ...(effectiveManual
      ? PREP_INGREDIENTS.map((ingredient) => ({
          id: `add-${ingredient.key}`,
          title: `Add the ${ingredient.label} for the ${prepAmount} ${prepItem.label}`,
          instruction: `Measure the ${ingredient.label} from the back-room stock and add it to the big mixing bowl. Only this ingredient now — the next one comes after.`,
          button: `Add the ${ingredient.label}`,
          ingredient,
        }))
      : [
          {
            id: "auto-mix",
            title: `Automatic prep — mix the batter for the ${prepAmount} ${prepItem.label}`,
            instruction: "One tap: flour, sugar, butter, eggs, milk, vanilla, and cinnamon are measured and mixed for you, in that order.",
            button: "Automatic prep — mix the batter",
          },
        ]),
    {
      id: "shape",
      title: `Shape the ${prepAmount} ${prepItem.label}`,
      instruction: prepItem.shape,
      button: `Shape the ${prepAmount} ${prepItem.label}`,
    },
    {
      id: "oven-in",
      title: `Throw the ${prepItem.label} in the oven`,
      instruction: `Slide the tray of ${prepAmount} ${prepItem.label} into the hot oven and close the door. Nothing else to do until they bake.`,
      button: `Throw the ${prepItem.label} in the oven`,
    },
    {
      id: "oven-out",
      title: `Take the ${prepItem.label} out of the oven`,
      instruction: effectiveAutoOven
        ? "Automatic baking: the oven shuts itself off so nothing burns. When you're ready, take the tray out — you'll hear the timer ding first."
        : "Manual oven: you judge it done by smell and touch, then take the tray out.",
      button: `Take the ${prepItem.label} out of the oven`,
    },
  ];
  const currentBakeStep = bakeSteps[Math.min(bakeStep, bakeSteps.length - 1)];

  const advanceBakeStep = async () => {
    if (bakeBusyRef.current || bakeDone) return;
    const step = bakeSteps[bakeStep];
    if (!step) return;
    bakeBusyRef.current = true;
    const total = bakeSteps.length;
    const thisNumber = bakeStep + 1;
    try {
      let detail = "";
      if (step.ingredient) {
        const result = await useSupplies.mutateAsync([step.ingredient.key]);
        await playKitchenSound(step.ingredient.sound);
        await delay(ANNOUNCE_GAP_MS);
        detail = `The ${step.ingredient.label} is in the bowl. ${result.narration}`;
      } else if (step.id === "auto-mix") {
        const result = await useSupplies.mutateAsync(PREP_INGREDIENTS.map((i) => i.key));
        await playKitchenSound("flour-scoop");
        await delay(ANNOUNCE_GAP_MS);
        await playKitchenSound("whisk");
        await delay(ANNOUNCE_GAP_MS);
        await playKitchenSound("dough-mix");
        await delay(ANNOUNCE_GAP_MS);
        detail = `Automatic prep done: flour scooped, batter whisked, dough mixed — ready for the oven. ${result.narration}`;
      } else if (step.id === "shape") {
        if (effectiveManual) {
          await playKitchenSound("whisk");
          await delay(ANNOUNCE_GAP_MS);
          await playKitchenSound("dough-mix");
          await delay(ANNOUNCE_GAP_MS);
        }
        await playKitchenSound(prepItem.shapeSound);
        await delay(ANNOUNCE_GAP_MS);
        detail = `${prepItem.shape} All ${prepAmount} ${prepItem.label} are shaped and ready for the oven.`;
      } else if (step.id === "oven-in") {
        await playKitchenSound("oven-open");
        await delay(ANNOUNCE_GAP_MS);
        await playKitchenSound("oven-close");
        await delay(ANNOUNCE_GAP_MS);
        detail = effectiveAutoOven
          ? `In the oven they go — door closed. Automatic baking is on: the oven will shut itself off so the ${prepItem.label} never burn.`
          : `In the oven they go — door closed. Manual oven: you're watching the ${prepItem.label} yourself.`;
      } else if (step.id === "oven-out") {
        if (effectiveAutoOven) {
          await playKitchenSound("timer-ding");
          await delay(ANNOUNCE_GAP_MS);
        }
        await playKitchenSound("oven-open");
        await delay(ANNOUNCE_GAP_MS);
        await playKitchenSound("oven-close");
        await delay(ANNOUNCE_GAP_MS);
        detail = effectiveAutoOven
          ? `Ding! The timer went off and the oven shut itself off — nothing burned. You take the ${prepItem.label} out: golden, fragrant, perfect.`
          : `You judge them done by smell and touch, open the oven, and take the ${prepItem.label} out: golden, fragrant, perfect. Manual oven, well watched.`;
      }
      if (!bakeStarted) {
        setBakeManual(switches.manualPrep);
        setBakeAutoOven(switches.autoBaking);
        setBakeStarted(true);
      }
      const next = bakeSteps[bakeStep + 1];
      if (next) {
        setBakeStep(bakeStep + 1);
        say(
          `Step ${thisNumber} of ${total} done — ${step.title}. ${detail} Next, Step ${thisNumber + 1} of ${total}: ${next.title}. ${next.instruction}`,
        );
      } else {
        setBakeStep(total);
        setBakeDone(true);
        setPrepStage("decorate");
        say(
          `Step ${thisNumber} of ${total} done — ${step.title}. ${detail} That's every baking step, in order. Now decorate the ${prepItem.label} however you like — the choices are below. Then you box them up and choose the display case or the back room.`,
        );
      }
    } catch {
      // errorSay already announced the out-of-stock sign; stay on
      // this step so the instructions don't move under her.
      say(`Still on Step ${thisNumber} of ${total}: ${step.title}. ${step.instruction}`);
    } finally {
      bakeBusyRef.current = false;
    }
  };

  const resetBakeFlow = () => {
    setBakeStep(0);
    setBakeStarted(false);
    setBakeDone(false);
    setPrepStage("choose");
    setPrepAmountText("");
    setPrepAmount(0);
    setPrepDecoration("");
    say("Back to the start. Tap Prep and pick what to make — donuts, cookies, conchas, and more.");
  };

  const canWork = player.currentJob === "baker" || player.currentJob === "server";
  const nextCustomerRef = useRef(nextCustomer);
  nextCustomerRef.current = nextCustomer;
  useEffect(() => {
    if (!shiftActive || !canWork || shopClosed) return;
    if (stage === "idle") {
      const timer = window.setTimeout(() => { void nextCustomerRef.current(); }, 1500);
      return () => window.clearTimeout(timer);
    }
    if (stage === "done") {
      // A breather to finish the shift if she wants; otherwise the
      // next regular comes in on their own.
      const timer = window.setTimeout(() => {
        setCustomerIndex((i) => i + 1);
        void nextCustomerRef.current(customerIndex + 1);
      }, 10000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shiftActive, stage, canWork, customerIndex, shopClosed]);

  const supplies = bakery.data?.supplies ?? [];
  const lowSupplies = supplies.filter((s) => s.low);
  const outSupplies = supplies.filter((s) => s.out);
  const orders = bakery.data?.orders ?? [];

  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Behind the bakery counter</h3>
      <p className="mt-1 text-base leading-relaxed">
        {shiftActive
          ? shopClosed
            ? `The shop is closed — no new customers will come in, and you can prep in the back in peace. Open shop lets customers in again. End shift, right below, is for when you are fully done. Customers served this shift: ${served}. The bakery pays $20.00 for every two customers you serve — $10.00 a customer — when you end your shift.`
            : `You are clocked in and serving: Step 1 bag, Step 2 drink, Step 3 checkout, right below. The customer Grab a tray option is gone while you work. Close shop, right below, stops new customers so you can prep; End shift is for when you are fully done. Customers served this shift: ${served}. The bakery pays $20.00 for every two customers you serve — $10.00 a customer — when you end your shift.`
          : "Working here? Clock in and the counter, Prep, order book, and back-room stock appear, and the customer Grab a tray option goes away. Just grabbing a tray as a customer? The tray is below and checkout is at the top — no prep stuff in your way."}
      </p>
      {!canWork && (
        <div className="mt-3">
          <p className="text-base">Not clocking in? No problem — grab a tray above and pick what you want as a customer. To work here, apply for the Baker job and this counter is yours — or work it as a Restaurant server.</p>
          <button type="button" onClick={() => applyBaker.mutate()} className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
            Apply for the Baker job at the bakery
          </button>
        </div>
      )}

      {shiftActive && (
        <div className="mt-4 space-y-3">
          {shopClosed ? (
            <button type="button" onClick={() => { setShopClosed(false); say("You open the shop again. Customers will come in on their own — listen for the shop bell."); }} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
              <span className="block text-lg font-semibold">Open shop — let customers come in again</span>
              <span className="block text-sm opacity-90">The shop is closed right now — no new customers, prep only</span>
            </button>
          ) : (
            <button type="button" onClick={() => { setShopClosed(true); say(stage === "idle" || stage === "done" ? "Closed shop. No new customers will come in. You can prep in the back, work the order book, and check stock. Tap Open shop when you want customers again, or End shift when you are fully done." : `Closed shop. No new customers will come in after ${customer}. Finish serving ${customer}, then prep in the back in peace. Tap Open shop for customers again, or End shift when you are fully done.`); }} className="min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left">
              <span className="block text-lg font-semibold">Close shop — no new customers, prep only</span>
              <span className="block text-sm text-[var(--dim)]">You stay clocked in and can prep in the back</span>
            </button>
          )}
          <button type="button" disabled={finishShift.isPending} onClick={endShift} className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
            <span className="block text-lg font-semibold">End shift{served > 0 ? ` and get paid ${money(served * 1000)}` : ""} — fully done</span>
            <span className="block text-sm text-[var(--dim)]">{served} customer{served === 1 ? "" : "s"} served at $20.00 per two · clocking out brings the customer tray back</span>
          </button>
        </div>
      )}

      {shiftActive && (
      <fieldset className="mt-5">
        <legend className="text-lg font-semibold">Bakery switches — manual or automatic</legend>
        <div className="mt-2 space-y-2">
          {(
            [
              ["manualBagging", "Manual bagging — bag the next tray item, one at a time in order (off: automatic bagging)"],
              ["manualPrep", "Manual prep — numbered ingredient steps, one at a time in order (off: automatic prep)"],
              ["autoBaking", "Automatic baking — oven shuts itself off, nothing burns, you take it out (off: manual oven)"],
              ["timed", "Timed mode (off: not timed — the default)"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 text-lg">
              <input
                type="checkbox"
                className="h-6 w-6 shrink-0"
                checked={switches[key]}
                aria-label={label}
                onChange={(event) => {
                  saveSwitches({ ...switches, [key]: event.target.checked });
                  say(`${label.split(" — ")[0]}: ${event.target.checked ? "on" : "off"}. Saved on this phone.`);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      )}

      {canWork && (
        <div className="mt-5 space-y-3">
          {stage === "idle" && !shiftActive && (
            <button type="button" onClick={() => { setShiftActive(true); setShopClosed(false); onShiftChange?.(true); say("You clock in to your bakery shift. The customer Grab a tray option is gone while you work, so serving is right here. Customers will come in on their own — listen for the shop bell. Close shop and End shift are at the top of the counter."); }} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
              <span className="block text-lg font-semibold">Clock in to your bakery shift</span>
              <span className="block text-sm opacity-90">Customers come in automatically — the customer tray option goes away while you serve</span>
            </button>
          )}
          {stage === "idle" && shiftActive && (
            <p className="text-base font-medium">{shopClosed ? "The shop is closed — no customers will come in. Prep in the back below, tap Open shop for customers, or End shift when you are fully done." : "You are clocked in — the next customer will come in on their own in a moment. Listen for the shop bell."}</p>
          )}
          {stage === "tray" && (
            <>
              <h4 className="text-lg font-semibold">Step 1 of 3 — Bag {customer}'s tray</h4>
              <p className="text-base">
                {baggedItems.length > 0 && <>Checked off, already in the bag: {baggedItems.map((item) => `the ${item.name}`).join(", ")}. </>}
                {tray.length} item{tray.length === 1 ? "" : "s"} left, in this order: {tray.map((item) => `the ${item.name}, ${money(item.priceCents)}`).join("; ")}.
                {switches.manualBagging ? " Only the next item's button is showing — bag it, and the next one appears." : " Tap the one button and the whole tray is bagged."}
              </p>
              {switches.manualBagging ? (
                tray[0] && (
                  <button
                    type="button"
                    onClick={() => void bagOne(0)}
                    className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                    aria-label={`Step 1 of 3, bag item ${baggedItems.length + 1} of ${baggedItems.length + tray.length}: the ${tray[0].name}, ${money(tray[0].priceCents)}`}
                  >
                    <span className="block text-lg font-semibold">Bag item {baggedItems.length + 1} of {baggedItems.length + tray.length}: the {tray[0].name} — {money(tray[0].priceCents)}</span>
                    <span className="block text-sm opacity-90">Next item · {tray.length} left on the tray</span>
                  </button>
                )
              ) : (
                <button type="button" onClick={() => void bagAllAuto()} className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
                  <span className="block text-lg font-semibold">Automatic bagging — bag the whole tray</span>
                  <span className="block text-sm opacity-90">Step 1 of 3 · all {tray.length} items, no beeps</span>
                </button>
              )}
              <p className="text-base text-[var(--dim)]">After bagging: Step 2, make the drink ({drink.name}). Then Step 3, checkout.</p>
            </>
          )}
          {stage === "drink" && (
            <>
              <h4 className="text-lg font-semibold">Step 2 of 3 — Make the drink</h4>
              <p className="text-base">
                ✓ Step 1 done: the tray is bagged. Drink order: {drink.name} — {money(drink.priceCents)}.
                {switches.manualPrep
                  ? ` Drink steps in order: ${drink.prep.map((step, i) => `${i + 1}. ${step.label}${i < drinkStep ? " ✓" : ""}`).join(" ")}`
                  : " Automatic prep does every drink step for you in order."}
              </p>
              {switches.manualPrep ? (
                <button
                  type="button"
                  onClick={() => void drinkNextStep()}
                  className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                  aria-label={`Step 2 of 3, drink step ${drinkStep + 1} of ${drink.prep.length}: ${drink.prep[drinkStep]?.label ?? "Make the drink"}`}
                >
                  <span className="block text-lg font-semibold">Drink step {drinkStep + 1} of {drink.prep.length}: {drink.prep[drinkStep]?.label ?? "Make the drink"}</span>
                  <span className="block text-sm opacity-90">Only this step now — the next appears when it's done</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    for (const step of drink.prep) {
                      await playKitchenSound(step.sound);
                      await delay(ANNOUNCE_GAP_MS);
                    }
                    setStage("checkout");
                    say(`Automatic prep: the ${drink.name} is made for you, perfect and ready. Step 2 of 3 done. Step 3 of 3, checkout — Cash and Pay with card are right at the top. The total is ${money(trayTotal)}, money and change automatic.`);
                  }}
                  className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                >
                  <span className="block text-lg font-semibold">Automatic prep — make the drink</span>
                  <span className="block text-sm opacity-90">Step 2 of 3 · every drink step in order, one tap</span>
                </button>
              )}
              <p className="text-base text-[var(--dim)]">After the drink: Step 3, checkout — Cash and Pay with card at the top.</p>
            </>
          )}
          {stage === "checkout" && (
            <>
              <h4 className="text-lg font-semibold">Step 3 of 3 — Checkout</h4>
              <div className="flex gap-3">
                <button type="button" onClick={() => sale.mutate("cash")} className="min-h-13 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
                  Cash — {money(trayTotal)}
                </button>
                <button type="button" onClick={() => sale.mutate("card")} className="min-h-13 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
                  Pay with card — {money(trayTotal)}
                </button>
              </div>
              <p className="text-base">
                ✓ Step 1 done: tray bagged. ✓ Step 2 done: drink made. Cash and Pay with card are right here at the top of checkout. Total {money(trayTotal)}: {[...baggedItems, ...tray].map((item) => `the ${item.name}, ${money(item.priceCents)}`).join("; ")}; and the {drink.name}, {money(drink.priceCents)}. Money and change are automatic.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await playRegisterBeeps();
                  await delay(ANNOUNCE_GAP_MS);
                  say(`Register beeps — rung up. Total: ${money(trayTotal)}. Cash and Pay with card are at the top of checkout.`);
                }}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
              >
                Ring it up on the register
              </button>
            </>
          )}
          {stage === "done" && (
            <p className="text-base font-medium">{shopClosed ? "The counter is clear and the shop is closed — no new customers. Prep in the back below, tap Open shop for customers, or End shift at the top when you are fully done." : "The counter is clear. The next customer will come in on their own shortly — or Close shop to prep, or End shift at the top and get paid."}</p>
          )}
        </div>
      )}

      {shiftActive && (
      <>
      <div className="mt-6">
        <h4 className="text-lg font-semibold">Prep in the back</h4>
        <p className="mt-1 text-base text-[var(--dim)]">
          Tap Prep and a popup opens: pick what to make — donuts, cookies, conchas, and more — type
          how many in the box, tap Done right next to the box, then follow the numbered steps. Oven,
          take them out, decorate them however you like, box them up, and put them on display or in
          the back for tomorrow's order.{" "}
          {switches.manualPrep ? "Manual prep is on: each ingredient is its own numbered step." : "Automatic prep is on: Step 1 mixes everything for you."}{" "}
          {switches.autoBaking ? "Automatic baking: the oven shuts itself off so nothing burns." : "Manual oven: you watch it yourself."}{" "}
          Ingredients must be in stock.
        </p>
        <button
          type="button"
          aria-expanded={prepOpen}
          aria-label={prepOpen ? "Prep — popup open below, double-tap to close" : "Prep — double-tap to open the popup and pick what to make"}
          onClick={() => {
            if (prepOpen) {
              setPrepOpen(false);
              say("Prep popup closed. Your batch, if you started one, is right where you left it — tap Prep to open it again.");
            } else {
              setPrepOpen(true);
              say(
                prepStage === "choose"
                  ? "Prep popup open. What do you want to make? Donuts, cookies, conchas, cupcakes, churros, croissants, cinnamon rolls, empanadas, or pies. Tap one."
                  : `Prep popup open again — your ${prepAmount} ${prepItem.label} are right where you left them.`,
              );
              window.requestAnimationFrame(() => prepHeadingRef.current?.focus());
            }
          }}
          className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
        >
          <span className="block text-xl font-bold">Prep</span>
          <span className="block text-sm opacity-90">{prepOpen ? "Popup open below — double-tap to close" : "Pick what to make, type how many, follow the steps"}</span>
        </button>

        {prepOpen && (
          <div role="dialog" aria-labelledby="bakery-prep-heading" className="mt-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4">
            <h5 id="bakery-prep-heading" ref={prepHeadingRef} tabIndex={-1} className="text-xl font-semibold">
              Prep — {prepStage === "choose" ? "what do you want to make?" : prepStage === "amount" ? `how many ${prepItem.label}?` : prepStage === "steps" ? `${prepAmount} ${prepItem.label}, step by step` : prepStage === "decorate" ? `decorate the ${prepItem.label}` : prepStage === "box" ? `box up the ${prepItem.label}` : prepStage === "destination" ? "display or back room?" : "all done"}
            </h5>

            {prepStage === "choose" && (
              <div className="mt-3 space-y-2">
                {PREP_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPrepItemId(item.id);
                      setPrepStage("amount");
                      setPrepAmountError("");
                      say(`You picked ${item.label}. Now type how many ${item.label} you want to make in the box, then tap Done, right next to the box.`);
                      window.requestAnimationFrame(() => prepAmountRef.current?.focus());
                    }}
                    className="min-h-12 w-full rounded-xl bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium capitalize"
                    aria-label={`Make ${item.label}`}
                  >
                    Make {item.label}
                  </button>
                ))}
              </div>
            )}

            {prepStage === "amount" && (
              <div className="mt-3">
                <label htmlFor="bakery-prep-amount" className="block text-lg font-medium">
                  How many {prepItem.label} do you want to make? Type the amount, then tap Done.
                </label>
                <div className="mt-2 flex items-stretch gap-2">
                  <input
                    {...FIELDS.saveBakeryPrepBatch.amount}
                    id="bakery-prep-amount"
                    ref={prepAmountRef}
                    inputMode="numeric"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xl"
                    value={prepAmountText}
                    onChange={(event) => setPrepAmountText(event.target.value)}
                    autoComplete="off"
                    aria-label={`Amount of ${prepItem.label} to make`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const amount = Number.parseInt(prepAmountText, 10);
                      if (!Number.isFinite(amount) || amount < 1 || amount > 200) {
                        setPrepAmountError(`Type a number from 1 to 200 — how many ${prepItem.label} — then tap Done.`);
                        say(`That amount didn't work. Type a number from 1 to 200 for how many ${prepItem.label}, then tap Done next to the box.`);
                        prepAmountRef.current?.focus();
                        return;
                      }
                      setPrepAmountError("");
                      setPrepAmount(amount);
                      setBakeStep(0);
                      setBakeStarted(false);
                      setBakeDone(false);
                      setPrepStage("steps");
                      say(`Done — making ${amount} ${prepItem.label}. The numbered steps are below, in order. Step 1 of ${bakeSteps.length}: ${(bakeSteps[0]?.title ?? "").replace(`the ${prepAmount} `, `the ${amount} `)}. Only that step's button is showing.`);
                    }}
                    className="min-h-12 shrink-0 rounded-xl bg-[var(--accent)] px-6 py-3 text-xl font-bold text-[var(--on-accent)]"
                    aria-label={`Done — make this many ${prepItem.label}`}
                  >
                    Done
                  </button>
                </div>
                {prepAmountError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{prepAmountError}</p>}
                <button
                  type="button"
                  onClick={() => { setPrepStage("choose"); say("Back to picking. What do you want to make?"); }}
                  className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
                >
                  Pick something else instead
                </button>
              </div>
            )}

            {prepStage === "steps" && !bakeDone && currentBakeStep && (
              <div className="mt-3">
                <p className="text-base font-medium">Now — do only this step:</p>
                <h6 className="mt-1 text-xl font-semibold">
                  Step {bakeStep + 1} of {bakeSteps.length}: {currentBakeStep.title}
                </h6>
                <p className="mt-1 text-base leading-relaxed">{currentBakeStep.instruction}</p>
                <button
                  type="button"
                  onClick={() => void advanceBakeStep()}
                  className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                  aria-label={`Step ${bakeStep + 1} of ${bakeSteps.length}: ${currentBakeStep.button}`}
                >
                  <span className="block text-lg font-semibold">Step {bakeStep + 1}: {currentBakeStep.button}</span>
                  <span className="block text-sm opacity-90">
                    {bakeStep + 1 < bakeSteps.length
                      ? `Then Step ${bakeStep + 2}: ${bakeSteps[bakeStep + 1]?.title}`
                      : `The last baking step — then decorate the ${prepItem.label}`}
                  </span>
                </button>
                <ol className="mt-3 space-y-1 text-base" aria-label="Prep steps in order">
                  {bakeSteps.map((step, i) => (
                    <li key={step.id} className={i === bakeStep ? "font-semibold" : i < bakeStep ? "text-[var(--dim)]" : ""}>
                      {i < bakeStep ? "✓ " : i === bakeStep ? "→ " : ""}
                      Step {i + 1}: {step.title}
                      {i < bakeStep ? " — done" : i === bakeStep ? " — you are here" : ""}
                    </li>
                  ))}
                </ol>
                {bakeStarted && (
                  <button
                    type="button"
                    onClick={resetBakeFlow}
                    className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
                  >
                    Start over — pick what to make again
                  </button>
                )}
              </div>
            )}

            {prepStage === "decorate" && (
              <div className="mt-3">
                <p className="text-base">
                  The {prepAmount} {prepItem.label} are out of the oven, golden and fragrant. Decorate
                  them however you like — tap one:
                </p>
                <div className="mt-3 space-y-2">
                  {prepItem.decorations.map((decoration) => (
                    <button
                      key={decoration}
                      type="button"
                      onClick={async () => {
                        setPrepDecoration(decoration);
                        await playKitchenSound("spreading");
                        await delay(ANNOUNCE_GAP_MS);
                        setPrepStage("box");
                        say(`Decorated: the ${prepItem.label} are ${decoration}. Beautiful. Now box them up — the button is below.`);
                      }}
                      className="min-h-12 w-full rounded-xl bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium capitalize"
                      aria-label={`Decorate the ${prepItem.label}: ${decoration}`}
                    >
                      {decoration}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {prepStage === "box" && (
              <div className="mt-3">
                <p className="text-base">
                  {prepAmount} {prepItem.label}, {prepDecoration}. Time to box them up.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await playKitchenSound("cardboard-pack");
                    await delay(ANNOUNCE_GAP_MS);
                    setPrepStage("destination");
                    say(`Boxed up — cardboard folding, ${prepAmount} ${prepItem.label} tucked in safe. Now choose: put them on display in the case, or put them in the back for tomorrow's order.`);
                  }}
                  className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                >
                  <span className="block text-lg font-semibold">Box up the {prepItem.label}</span>
                  <span className="block text-sm opacity-90">Cardboard box, folded and closed</span>
                </button>
              </div>
            )}

            {prepStage === "destination" && (
              <div className="mt-3 space-y-3">
                <p className="text-base">
                  The box of {prepAmount} {prepItem.label} ({prepDecoration}) is ready. Where does it go?
                </p>
                <button
                  type="button"
                  disabled={savePrepBatch.isPending}
                  onClick={() => savePrepBatch.mutate("display")}
                  className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                >
                  <span className="block text-lg font-semibold">Put them on display</span>
                  <span className="block text-sm opacity-90">In the display case, where customers can see them</span>
                </button>
                <button
                  type="button"
                  disabled={savePrepBatch.isPending}
                  onClick={() => savePrepBatch.mutate("back")}
                  className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
                >
                  <span className="block text-lg font-semibold">Put them in the back</span>
                  <span className="block text-sm text-[var(--dim)]">In the back room, saved for tomorrow's order</span>
                </button>
              </div>
            )}

            {prepStage === "done" && (
              <div className="mt-3">
                <p className="text-base font-medium">
                  All done ✓ — {prepAmount} {prepItem.label}, {prepDecoration}, boxed and put away.
                </p>
                <button
                  type="button"
                  onClick={resetBakeFlow}
                  className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
                >
                  <span className="block text-lg font-semibold">Prep another batch</span>
                  <span className="block text-sm opacity-90">Pick what to make, type how many, follow the steps</span>
                </button>
              </div>
            )}
          </div>
        )}

        {(bakery.data?.prepBatches.length ?? 0) > 0 && (
          <div className="mt-4">
            <h5 className="text-lg font-semibold">Your Prep batches</h5>
            <ul className="mt-2 space-y-1 text-base">
              {bakery.data?.prepBatches.map((batch) => (
                <li key={batch.id}>
                  {batch.amount} {batch.itemName}, {batch.decoration} — {batch.destination === "display" ? "on display in the case" : "in the back for tomorrow's order"}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(!bakeStarted || bakeDone) && prepStage !== "steps" && (
          <div className="mt-5">
            <h5 className="text-lg font-semibold">Other back-room jobs</h5>
            <p className="mt-1 text-base text-[var(--dim)]">Separate from Prep — one job at a time, whenever you like.</p>
            <div className="mt-3 space-y-3">
              <button
                type="button"
                onClick={() => void soundThenSay("cookie-scoop", "You scoop cookie dough onto the sheet, one round scoop at a time, evenly spaced. Into the oven they go.")}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
              >
                Scoop cookie dough onto a sheet
              </button>
              <button
                type="button"
                onClick={() => void soundThenSay("bread-slice", "You slice half a loaf with the serrated knife — sawing gently, even slices falling one by one — and bag the half loaf for the customer.")}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
              >
                Slice half a loaf for a customer
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6">
        <h4 className="text-lg font-semibold">Special orders — the order book</h4>
        <p className="mt-1 text-base text-[var(--dim)]">
          Anything at all: a dozen cupcakes, ten pies, a wedding cake with a design. In order: Step 1,
          write the order in the book below; Step 2, tap Prep on that order and it is measured, mixed,
          baked, frosted, and boxed in the back in that order; Step 3, when they come in the next day,
          tap Get their order to hand it over.
        </p>
        <label htmlFor="bakery-order-name" className="mt-3 block text-lg font-medium">Customer's name for the order</label>
        <input
          {...FIELDS.placeBakeryOrder.customerName}
          id="bakery-order-name"
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg"
          value={orderName}
          onChange={(event) => setOrderName(event.target.value)}
          autoComplete="off"
        />
        {orderNameError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{orderNameError}</p>}
        <label htmlFor="bakery-order-what" className="mt-3 block text-lg font-medium">What they ordered</label>
        <input
          id="bakery-order-what"
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg"
          value={orderWhat}
          onChange={(event) => setOrderWhat(event.target.value)}
          autoComplete="off"
        />
        <fieldset className="mt-3">
          <legend className="text-lg font-medium">Cake design</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CAKE_DESIGNS.map((design) => (
              <label key={design} className="flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
                <input type="radio" name="cake-design" className="sr-only" value={design} checked={cakeDesign === design} onChange={() => setCakeDesign(design)} />
                {design}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-3">
          <legend className="text-lg font-medium">Frosting</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CAKE_FROSTINGS.map((frosting) => (
              <label key={frosting} className="flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
                <input type="radio" name="cake-frosting" className="sr-only" value={frosting} checked={cakeFrosting === frosting} onChange={() => setCakeFrosting(frosting)} />
                {frosting} frosting
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-3">
          <legend className="text-lg font-medium">Sprinkles — any kind and color, or none</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CAKE_SPRINKLES.map((sprinkles) => (
              <label key={sprinkles} className="flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
                <input type="radio" name="cake-sprinkles" className="sr-only" value={sprinkles} checked={cakeSprinkles === sprinkles} onChange={() => setCakeSprinkles(sprinkles)} />
                {sprinkles}
              </label>
            ))}
          </div>
        </fieldset>
        <label htmlFor="bakery-cake-message" className="mt-3 block text-lg font-medium">Custom words or message on the cake</label>
        <input
          id="bakery-cake-message"
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg"
          value={cakeMessage}
          onChange={(event) => setCakeMessage(event.target.value)}
          autoComplete="off"
          placeholder="Happy birthday, Sofia!"
        />
        <button
          type="button"
          onClick={() => {
            if (!orderName.trim()) {
              setOrderNameError("Give the order a customer's name first — that's whose name goes in the order book.");
              return;
            }
            setOrderNameError("");
            const description = `${orderWhat.trim() || "a special cake"} — ${cakeDesign} design, ${cakeFrosting} frosting, ${cakeSprinkles}${cakeMessage.trim() ? `, with the words "${cakeMessage.trim()}" written on it` : ""}`;
            const priceCents = orderWhat.toLowerCase().includes("wedding") ? 16500 : orderWhat.toLowerCase().includes("dozen") ? 6500 : orderWhat.toLowerCase().includes("ten pies") ? 7500 : 7500;
            placeOrder.mutate({ customerName: orderName.trim(), description, priceCents });
          }}
          className="mt-4 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
        >
          Write it in the order book
        </button>
        {orders.length > 0 && (
          <ul className="mt-4 space-y-3">
            {orders.map((order) => (
              <li key={order.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                <p className="text-lg font-medium">{order.customerName}'s order — {money(order.priceCents)} — {order.status}</p>
                <p className="mt-1 text-base">{order.description}</p>
                {order.status === "pending" && (
                  <button type="button" onClick={() => prepareOrder.mutate(order.id)} className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium" aria-label={`Prep ${order.customerName}'s order in the back`}>
                    Prep {order.customerName}'s order in the back
                  </button>
                )}
                {order.status === "ready" && (
                  <button type="button" onClick={() => deliverOrder.mutate(order.id)} className="mt-2 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]" aria-label={`Get ${order.customerName}'s order`}>
                    Get {order.customerName}'s order
                  </button>
                )}
                {order.status === "delivered" && <p className="mt-1 text-base text-[var(--dim)]">Picked up — done and dusted with powdered sugar.</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6">
        <h4 className="text-lg font-semibold">Bakery back-room stock</h4>
        {bakery.isPending && <p className="mt-1 text-base">Checking the back room…</p>}
        {outSupplies.map((s) => (
          <p key={s.key} className="mt-2 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-lg font-semibold">We are out of {s.label}</p>
        ))}
        {lowSupplies.length > 0 && (
          <p className="mt-2 text-base">
            Running low: {lowSupplies.map((s) => `${s.label} (${s.units} left)`).join(", ")} — you should probably go buy more at Bulk Supplies — bulk supplies store.
          </p>
        )}
        {supplies.length > 0 && outSupplies.length === 0 && lowSupplies.length === 0 && (
          <p className="mt-1 text-base">Well stocked: flour, sugar, butter, eggs, sprinkles of every color, café supplies — the back room is full.</p>
        )}
        {supplies.length > 0 && (
          <button
            type="button"
            aria-expanded={stockOpen}
            aria-label={stockOpen ? "Hide the full back-room stock list" : `Hear the full back-room stock list — all ${supplies.length} supplies`}
            onClick={() => setStockOpen(!stockOpen)}
            className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
          >
            {stockOpen ? "Hide the full stock list" : `Hear the full stock list — all ${supplies.length} supplies`}
          </button>
        )}
        {stockOpen && (
          <ul className="mt-2 space-y-1 text-base">
            {supplies.map((s) => (
              <li key={s.key}>{s.label}: {s.units} in stock{s.out ? " — out" : s.low ? " — low, you should probably go buy more" : ""}</li>
            ))}
          </ul>
        )}
      </div>
      </>
      )}
    </div>
  );
}

/** Home kitchen: pantry and fridge, tap a shelf item to the counter,
 *  then cook from the counter. Fridge open/close recordings, plus the
 *  picked kitchen sounds for dishes, sink, sweeping, and the phone. */
const HOME_RECIPES: { category: string; name: string; needs: string; steps: string[] }[] = [
  { category: "Pasta recipes", name: "Creamy garlic pasta", needs: "pasta, butter or cream, cheese, garlic if you have it", steps: ["Fill a pot with water, add a pinch of salt, and bring it to a rolling boil — you will hear it bubbling hard.", "Add the pasta and stir so it does not stick. Cook until a piece is tender when you bite it, about 8 to 10 minutes.", "Drain the pasta in your strainer. Keep a mug of the hot pasta water.", "In the warm pot, melt butter or pour in cream, add cheese, and stir until smooth and glossy.", "Put the pasta back in, toss it all together with a splash of pasta water, and taste. Eat it warm and proud."] },
  { category: "Pasta recipes", name: "Cheesy pasta bake", needs: "pasta and cheese, any vegetables you like", steps: ["Boil the pasta until just tender, then drain it in the strainer.", "Put the pasta in your baking dish and stir in cheese and any cooked vegetables.", "Cover the top with more cheese.", "Bake in a hot oven until the cheese is melted and bubbling at the edges, about 15 minutes.", "Let it sit 5 minutes so it sets, then scoop and eat."] },
  { category: "Pasta recipes", name: "Buttered noodles with vegetables", needs: "pasta, butter, and any vegetables", steps: ["Boil the pasta until tender and drain it.", "In a pan, melt butter and cook chopped vegetables until they soften and smell sweet.", "Add the pasta to the pan and toss everything together.", "Salt to taste and eat right away."] },
  { category: "Baking recipes", name: "Banana bread", needs: "ripe bananas, flour, sugar, egg, butter or oil", steps: ["Heat the oven to 350 degrees and grease your baking dish or loaf pan.", "Mash the bananas in your mixing bowl with a fork until mostly smooth.", "Whisk in sugar, egg, and melted butter or oil.", "Stir in flour gently until no dry flour shows. Do not overmix.", "Pour into the pan and bake about 50 minutes, until a toothpick comes out clean and the top springs back.", "Cool at least 15 minutes, slice, and enjoy."] },
  { category: "Baking recipes", name: "Simple sugar cookies", needs: "flour, sugar, butter, egg, vanilla if you have it", steps: ["Heat the oven to 350 degrees.", "Cream butter and sugar in your mixing bowl until fluffy.", "Beat in the egg and vanilla, then stir in the flour to make a soft dough.", "Scoop balls of dough onto your cookie sheet, leaving space between them.", "Bake 10 to 12 minutes, until the edges feel set. Cool on the sheet, then eat."] },
  { category: "Baking recipes", name: "Cinnamon muffins", needs: "flour, sugar, cinnamon, egg, milk, oil or butter", steps: ["Heat the oven to 375 degrees and line or grease your muffin tin.", "Whisk flour, sugar, and cinnamon in the mixing bowl.", "Whisk egg, milk, and oil in a second bowl, then stir wet into dry until just mixed.", "Fill the muffin cups two-thirds full and sprinkle cinnamon sugar on top.", "Bake about 18 minutes, until the tops spring back when pressed. Cool and eat warm."] },
  { category: "Random food recipes", name: "Cheesy quesadilla", needs: "tortillas and cheese, anything extra you like", steps: ["Put cheese on half a tortilla and fold it over.", "Cook in a dry frying pan over medium heat until the bottom is crisp and golden, about 2 minutes.", "Flip and crisp the other side until the cheese is fully melted.", "Cut into wedges and eat while the cheese pulls."] },
  { category: "Random food recipes", name: "Huevos a la mexicana", needs: "eggs, tomato, onion, and jalapeño if you like a kick", steps: ["Chop tomato, onion, and jalapeño small.", "Cook them in a little oil in your frying pan until soft and fragrant, about 4 minutes.", "Whisk the eggs with a pinch of salt and pour them in.", "Stir gently until the eggs are just set and still soft. Eat with warm tortillas at the table."] },
  { category: "Random food recipes", name: "Grilled cheese sandwich", needs: "bread, cheese, and butter", steps: ["Butter the outside of two bread slices.", "Put cheese between them, butter sides out.", "Cook in your frying pan over medium-low heat until golden and crisp on both sides and the cheese melts.", "Rest one minute, cut, and eat."] },
  { category: "Random food recipes", name: "Fruit cocktail jello cup", needs: "jello, fruit cocktail, and condensed milk if you have it", steps: ["Make the jello following its box, then chill until firm.", "Cut the jello into cubes and spoon into a cup.", "Spoon fruit cocktail over the top.", "Drizzle condensed milk over everything and eat cold and sweet."] },
];

function KitchenPanel({ wardrobe, petList, say, cook, experiment, clean, invalidate }: {
  wardrobe: State["wardrobe"];
  petList: Pet[];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  cook: (id: number) => void;
  experiment: (ids: number[]) => void;
  clean: (area: "floors" | "shower" | "bathroom") => void;
  invalidate: () => void;
}) {
  const [openPlace, setOpenPlace] = useState<string | null>(null);
  const [placingId, setPlacingId] = useState<number | null>(null);
  const [recipeCategory, setRecipeCategory] = useState<string | null>(null);
  const [openRecipe, setOpenRecipe] = useState<string | null>(null);
  const placeItem = useMutation({
    mutationFn: async (args: { id: number; place: "kitchen" | "pantry" | "fridge" | "freezer" | "cabinets" | "counter" }) => await api.placeHomeItem(args),
    onSuccess: (result) => { say(result.narration); setPlacingId(null); },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const foods = wardrobe.filter((w) => w.category === "food");
  const cookware = wardrobe.filter((w) => w.type === "starter cookware" || (w.homePlace === "cabinets" && w.category !== "food"));
  const byPlace = (place: string) => foods.filter((f) => (f.homePlace || "kitchen") === place);
  const waiting = byPlace("kitchen");
  const counterFoods = byPlace("counter");
  const bunny = petList.find((pet) => pet.kind === "bunny");
  const isSnack = (item: State["wardrobe"][number]) => ["produce", "snacks", "candy", "bakery"].includes(item.type) || /apple|banana|orange|pear|peach|plum|grape|strawberr|blueberr|melon|cracker|cookie|chip|pretzel|popcorn|granola|yogurt|string cheese|candy|chocolate|muffin|donut|bagel|carrot|celery|cucumber/.test(item.name.toLowerCase());
  const eatSnack = async (item: State["wardrobe"][number]) => {
    for (let n = 0; n < 8; n++) { say(`Bite ${n + 1} of 8 of the ${item.name.toLowerCase()}.`); await playFoodBite(item.name, n); }
    try { const r = await api.eatFood({ foodItemId: item.id }); say(r.narration); } catch (e) { say(e instanceof Error ? e.message : "That didn't work."); }
    invalidate();
  };
  const eatButton = (item: State["wardrobe"][number]) => isSnack(item) ? (
    <button type="button" onClick={() => void eatSnack(item)}
      aria-label={`Eat the ${item.name.toLowerCase()} by itself — eight bites`}
      className="mt-2 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
      Eat the {item.name.toLowerCase()} by itself — eight bites
    </button>
  ) : null;
  const soundThenSay = async (sound: KitchenSound, text: string) => {
    await playKitchenSound(sound);
    await delay(ANNOUNCE_GAP_MS);
    say(text);
  };
  const placeButtons = (item: State["wardrobe"][number]) => (
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Place the ${item.name.toLowerCase()} where`}>
      {([
        ["pantry", "Pantry"],
        ["cabinets", "Kitchen cabinets"],
        ["fridge", "Fridge"],
        ["freezer", "Freezer"],
        ["counter", "Counter — cook with it"],
      ] as const).map(([place, label]) => (
        <button key={place} type="button" disabled={placeItem.isPending}
          aria-label={`Place the ${item.name.toLowerCase()} in the ${label.toLowerCase()}`}
          onClick={() => placeItem.mutate({ id: item.id, place })}
          className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)]">
          {label}
        </button>
      ))}
    </div>
  );
  const shelfSection = (place: "pantry" | "cabinets" | "fridge" | "freezer", title: string, emptyText: string) => {
    const items = byPlace(place);
    const open = openPlace === place;
    return (
      <div key={place}>
        <button type="button" aria-expanded={open}
          onClick={async () => {
            setOpenPlace(open ? null : place);
            await playKitchenSound(place === "fridge" ? (open ? "fridge-close" : "fridge-open") : "tray");
            await delay(ANNOUNCE_GAP_MS);
            say(open ? `You close the ${title.toLowerCase()}.`
              : `You open the ${title.toLowerCase()}. Inside: ${items.length > 0 ? items.map((f) => f.name.toLowerCase()).join(", ") : emptyText}. Tap an item to take it to the counter, ready to cook.`);
          }}
          className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
          {open ? `Close the ${title.toLowerCase()}` : `Open the ${title.toLowerCase()}`} — {items.length} item{items.length === 1 ? "" : "s"}
        </button>
        {items.length === 0 && <p className="mt-2 text-base">{title}: {emptyText}.</p>}
        {items.map((item) => (
          <div key={item.id}>
            <button type="button" disabled={placeItem.isPending}
              onClick={() => placeItem.mutate({ id: item.id, place: "counter" })}
              className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg"
              aria-label={`Take out the ${item.name.toLowerCase()} from the ${title.toLowerCase()} — put it on the counter, ready to cook`}>
              Take out {item.name} — from the {title.toLowerCase()} to the counter
            </button>
            {eatButton(item)}
          </div>
        ))}
        {open && place === "cabinets" && cookware.length > 0 && (
          <p className="mt-2 text-base leading-relaxed">
            Your starter cookware is here too, so you never start from scratch: {cookware.map((c) => c.name.toLowerCase()).join(", ")}.
            Two pots, two pans, stirring and mixing spoons, whisks, a strainer, and baking dishes — buy more at the shops any time.
          </p>
        )}
      </div>
    );
  };
  return (
    <div className="mt-8">
      <h3 className="font-display text-xl font-semibold">Kitchen — pantry, kitchen cabinets, fridge, freezer, counter, and stove</h3>
      <p className="mt-1 text-base leading-relaxed">
        Every home has a pantry, kitchen cabinets, and a fridge. Groceries you buy come home to
        your kitchen — tap Place next to each one and choose pantry, kitchen cabinets, or fridge.
        Fridge things can go in the fridge, pantry things in the pantry, and anything can go
        straight to the counter. Then cook anything at the stove: mix ingredients freely with open
        creativity, or pick a step-by-step recipe below.
      </p>
      {bunny && (
        <button type="button"
          onClick={async () => {
            await playBoing();
            await delay(ANNOUNCE_GAP_MS);
            say(`${bunny.name} the bunny hops across the kitchen — boing! — ears bouncing, hoping something green falls off the counter.`);
          }}
          className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
          {bunny.name} the bunny is hopping in the kitchen
        </button>
      )}

      <h4 className="mt-5 text-lg font-semibold">Groceries in your kitchen, waiting to be put away</h4>
      {waiting.length === 0 ? (
        <p className="mt-1 text-base">Nothing waiting — groceries left out get put away automatically into the pantry, fridge, or freezer. Open those lists below and tap Take out on anything to put it on the counter.</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {waiting.map((item) => (
            <li key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <p className="text-lg">{item.name}</p>
              <button type="button" aria-expanded={placingId === item.id}
                aria-label={`Place the ${item.name.toLowerCase()} — choose pantry, kitchen cabinets, fridge, or counter`}
                onClick={() => {
                  setPlacingId(placingId === item.id ? null : item.id);
                  say(`Place the ${item.name.toLowerCase()}: choose pantry, kitchen cabinets, fridge, or counter to cook with it right away.`);
                }}
                className="mt-2 min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)]">
                Place
              </button>
              {placingId === item.id && placeButtons(item)}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 space-y-3">
        {shelfSection("pantry", "Pantry", "nothing yet — place groceries here from your kitchen")}
        {shelfSection("cabinets", "Kitchen cabinets", "your starter cookware lives here")}
        {shelfSection("fridge", "Fridge", "nothing yet — place cold groceries here from your kitchen")}
        {shelfSection("freezer", "Freezer", "nothing yet — meats and frozen things go here")}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h4 className="text-lg font-semibold">On the counter — ready to cook at the stove</h4>
        {counterFoods.length === 0 ? (
          <p className="mt-1 text-base">The counter is clear. Open the pantry, cabinets, or fridge and tap items to bring them here, or Place groceries straight to the counter.</p>
        ) : (
          <>
            <ul className="mt-2 space-y-1 text-lg">
              {counterFoods.map((item) => <li key={item.id}>{item.name}</li>)}
            </ul>
            <div className="mt-3 space-y-3">
              {counterFoods.length === 1 && counterFoods[0] && (
                <button type="button" onClick={() => cook(counterFoods[0]!.id)} className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
                  Cook a meal with the {counterFoods[0].name.toLowerCase()}
                </button>
              )}
              {counterFoods.length >= 2 && (
                <button type="button"
                  onClick={() => experiment(counterFoods.map((f) => f.id))}
                  className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
                  Mix what's on the counter and cook — open creativity, discover a dish
                </button>
              )}
              {counterFoods.map((item) => (
                <div key={item.id}>
                  {eatButton(item)}
                  <p className="text-base">Put the {item.name.toLowerCase()} away instead:</p>
                  {placeButtons(item)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h4 className="text-lg font-semibold">Don't know what to cook?</h4>
        <p className="mt-1 text-base text-[var(--dim)]">
          Pick a kind of recipe and follow it step by step — or keep your open creativity and mix
          anything at the stove above. Both ways are yours.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {["Pasta recipes", "Baking recipes", "Random food recipes"].map((category) => (
            <button key={category} type="button" aria-expanded={recipeCategory === category}
              aria-label={`${category} — step-by-step recipes`}
              onClick={() => {
                setRecipeCategory(recipeCategory === category ? null : category);
                setOpenRecipe(null);
                say(recipeCategory === category ? `${category} closed.` : `${category}: ${HOME_RECIPES.filter((r) => r.category === category).map((r) => r.name).join(", ")}. Tap one for step-by-step instructions.`);
              }}
              className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
              {category}
            </button>
          ))}
        </div>
        {recipeCategory && HOME_RECIPES.filter((r) => r.category === recipeCategory).map((recipe) => (
          <div key={recipe.name} className="mt-3">
            <button type="button" aria-expanded={openRecipe === recipe.name}
              aria-label={`${recipe.name} recipe, step by step. You need: ${recipe.needs}`}
              onClick={() => {
                setOpenRecipe(openRecipe === recipe.name ? null : recipe.name);
                if (openRecipe !== recipe.name) {
                  say(`${recipe.name}. You need: ${recipe.needs}. Step 1: ${recipe.steps[0]} The full steps are listed below.`);
                }
              }}
              className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg font-medium">
              {recipe.name} — you need {recipe.needs}
            </button>
            {openRecipe === recipe.name && (
              <ol className="mt-2 list-decimal space-y-2 pl-6 text-base leading-relaxed">
                {recipe.steps.map((step, i) => <li key={i}>Step {i + 1}: {step}</li>)}
              </ol>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        <button type="button"
          onClick={async () => {
            await playKitchenSound("plates-stack");
            await delay(ANNOUNCE_GAP_MS);
            await playKitchenSound("dishwasher");
            await delay(ANNOUNCE_GAP_MS);
            say("You load the dishwasher — plates stacking with a click, click — close it, and it hums and sloshes away, washing everything for you.");
          }}
          className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
          Load the dishwasher and run it
        </button>
        <button type="button" onClick={() => void soundThenSay("sink-rinse", "You rinse the dishes in the sink, warm water running over every plate until they shine.")} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
          Rinse dishes in the sink
        </button>
        <button type="button" onClick={() => clean("floors")} className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
          Sweep and mop the kitchen floor
        </button>
      </div>
    </div>
  );
}



/** Menu sections for the big menus, so VoiceOver never faces one long
 *  list: pick a section, then the items below are just that section. */
const PLACE_MENU_GROUPS: Partial<Record<NewPlaceKey, { key: string; label: string }[]>> = {
  toystore: [
    { key: "all", label: "All of Wonder Toys — toy store" },
    { key: "baby toys ages 0 to 2", label: "Baby and toddler toys, ages 0 to 2" },
    { key: "plush friends ages 3 and up", label: "Plush friends, ages 3 and up" },
    { key: "dolls and figures ages 4 and up", label: "Dolls and figures, ages 4 and up" },
    { key: "building and creating ages 5 and up", label: "Building and creating, ages 5 and up" },
    { key: "games and puzzles ages 6 and up", label: "Games and puzzles, ages 6 and up" },
    { key: "pretend play ages 3 and up", label: "Pretend play, ages 3 and up" },
    { key: "music and art ages 4 and up", label: "Music and art toys, ages 4 and up" },
    { key: "sports and outdoor ages 6 and up", label: "Sports and outdoor, ages 6 and up" },
    { key: "backyard play", label: "Backyard play — swings, slide, trampoline, sandbox, playhouse" },
    { key: "kids room decor", label: "Kids room decor" },
    { key: "kids books", label: "Kids' books — children read and gain intelligence" },
  ],
  cafe: [
    { key: "all", label: "The whole café menu" },
    { key: "cafe-hot-chocolate", label: "Hot chocolates — pick a topping" },
    { key: "cafe-coffee", label: "Coffees — pick what goes in" },
    { key: "cafe-boba", label: "Boba teas" },
    { key: "cafe-tea", label: "Teas — honey, lemon, and other add-ins" },
    { key: "cafe-bagels", label: "Bagels and cream cheeses" },
    { key: "cafe-sandwiches", label: "Sandwiches" },
    { key: "cafe-pastries", label: "Pastries and donuts" },
    { key: "cafe-juice", label: "Orange juice and juices" },
  ],
  bakery: [
    { key: "all", label: "The whole bakery menu" },
    { key: "bakery-donuts", label: "Donuts — all kinds" },
    { key: "bakery-churros", label: "Churros" },
    { key: "bakery-eclairs", label: "Éclairs" },
    { key: "bakery-croissants", label: "Croissants" },
    { key: "bakery-pan-dulce", label: "Conchas and pan dulce" },
    { key: "bakery-slices", label: "Tres leches, flan, and fruit cocktail jello" },
    { key: "bakery-cookies", label: "Cookies — all kinds" },
    { key: "bakery-cupcakes", label: "Cupcakes — pick frosting and sprinkles" },
    { key: "bakery-pies", label: "Pies — slice or whole" },
    { key: "bakery-rolls", label: "Cinnamon rolls and sticky buns" },
    { key: "bakery-bagels", label: "Bagels and cream cheese" },
    { key: "bakery-bread", label: "Bread loaves — full or half" },
    { key: "bakery-cake-orders", label: "Cakes to order — wedding, birthday, all occasions" },
    { key: "bakery-drinks", label: "Drinks — basic coffee, milk, and juices" },
  ],
  bulk: [
    { key: "all", label: "All of Bulk Supplies — bulk supplies store" },
    { key: "bulk-baking", label: "Baking basics in bulk — flour, sugar, butter, eggs, cocoa" },
    { key: "bulk-flours", label: "Flours, sugars, and oils — every variety in big bags" },
    { key: "bulk-flavors", label: "Flavors and spices — extracts, cinnamon, yeast, leaveners" },
    { key: "bulk-fillings", label: "Chocolate, fillings, fruit, nuts, and frosting" },
    { key: "bulk-dairy", label: "Dairy and eggs by the case — cheese, butter, cream" },
    { key: "bulk-sprinkles", label: "Sprinkles — every kind and color" },
    { key: "bulk-cafe", label: "Café supplies by the case — coffee, tea, boba, cocoa" },
    { key: "bulk-cafe-cases", label: "Café cases — packets, creamers, syrups, teas, juices" },
    { key: "bulk-restaurant", label: "Restaurant staples — rice, pasta, beans, tortillas, salsas" },
    { key: "bulk-meats", label: "Restaurant meats, seafood, and frozen cases" },
    { key: "bulk-condiments", label: "Condiments and dressings by the case" },
    { key: "bulk-supplies", label: "Boxes, liners, bags, and trays" },
    { key: "bulk-working", label: "Working supplies — pans, parchment, foil, bowls, tools" },
    { key: "bulk-paper-cleaning", label: "Paper goods, gloves, and cleaning cases" },
  ],
  restaurant: [
    { key: "all", label: "The whole restaurant menu" },
    { key: "restaurant-pizza", label: "Pizzas — all types" },
    { key: "restaurant-burgers", label: "Burgers — all types" },
    { key: "restaurant-mains", label: "Main dishes" },
    { key: "restaurant-sides", label: "Sides and salads" },
    { key: "restaurant-desserts", label: "Desserts and milkshakes" },
    { key: "restaurant-drinks", label: "Drinks" },
  ],
  bath: [
    { key: "all", label: "All of All Things Bath — bath shop" },
    { key: "bath-shampoo", label: "Shampoos" },
    { key: "bath-conditioner", label: "Conditioners" },
    { key: "bath-body-wash", label: "Body washes" },
    { key: "bath-soap-bars", label: "Soap bars" },
    { key: "bath-scrubbers", label: "Scrubbers, loofahs, and washcloths" },
    { key: "bath-salts", label: "Bath salts" },
    { key: "bath-bombs", label: "Bath bombs and shower steamers" },
    { key: "bath-bubbles", label: "Bubble bath" },
    { key: "bath-aromatherapy", label: "Aromatherapy — oils, candles, diffusers" },
    { key: "bath-decor", label: "Bathroom decorations — mats, towels, curtains" },
  ],
  pharmacy: [
    { key: "all", label: "All of the pharmacy — pharmacy" },
    { key: "pharmacy-medicines", label: "Medicines — pain, cold, cough, allergy, vitamins" },
    { key: "pharmacy-first-aid", label: "First aid — bandages, ointment, thermometer" },
    { key: "pharmacy-wipes", label: "Wipes and disinfecting — disinfecting wipes and more" },
    { key: "pharmacy-personal", label: "Everyday basics — toothpaste, tissues, soap" },
    { key: "pharmacy-candy", label: "Candy by the counter" },
  ],
  oddsends: [
    { key: "all", label: "All the shelves at Cozy Linens — linen shop" },
    { key: "odds-beach", label: "Beach shelf — towels, sunscreen, buckets, shell bags" },
    { key: "odds-home", label: "Home shelf — blankets, candles, lanterns, jars, baskets" },
    { key: "odds-tools", label: "Tools shelf — hammer, screwdrivers, rope, flashlight" },
    { key: "odds-garden", label: "Garden shelf — seeds, pots, soil, watering cans" },
    { key: "odds-paper", label: "Paper shelf — notebooks, cards, wrapping paper" },
  ],
};


/** Harbor Bay panels (Selena, Dec 2026): the beach, pier, Casting
 *  Dock, Sea Shop, Marina Bay houses, nets, shells, and the home
 *  aquarium. Plain labels, stable order, one announcement per tap. */

type SeaCreature = State["seaCreatures"][number];
type Shell = State["shells"][number];

function SeaCreatureButtons({ creature, say, invalidate, showSell }: {
  creature: SeaCreature;
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  showSell?: boolean;
}) {
  const move = useMutation({
    mutationFn: async (destination: "tank" | "kitchen") => {
      if (destination === "tank") {
        const r = await api.addPublicTank({ deviceSecret: phoneDeviceSecret(), species: creature.species, label: creature.label, rarity: creature.rarity, size: creature.size, sellPriceCents: creature.sellPriceCents, canCook: creature.canCook });
        await api.publicTankRemoveOwn({ ids: [creature.id] });
        return r;
      }
      return await api.moveSeaCreature({ id: creature.id, destination });
    },
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const cook = useMutation({
    mutationFn: async () => await api.cookSeaCreature({ id: creature.id }),
    onSuccess: async (result) => {
      await playKitchenSound("grilled-cheese");
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const sell = useMutation({
    mutationFn: async () => await api.sellSeaCreature({ id: creature.id }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {creature.location !== "tank" && (
        <button type="button" disabled={move.isPending} onClick={() => move.mutate("tank")}
          aria-label={`Put the ${creature.label} in the public tank for everyone`}
          className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-medium text-[var(--on-accent)]">
          Put in the public tank
        </button>
      )}
      {creature.location !== "kitchen" && creature.canCook && (
        <button type="button" disabled={move.isPending} onClick={() => move.mutate("kitchen")}
          aria-label={`Take the ${creature.label} out to cook`}
          className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
          Take out to cook
        </button>
      )}
      {creature.location === "kitchen" && (
        <button type="button" disabled={cook.isPending} onClick={() => cook.mutate()}
          aria-label={`Cook the ${creature.label} now and eat it`}
          className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-medium text-[var(--on-accent)]">
          Cook it now
        </button>
      )}
      {showSell && (
        <button type="button" disabled={sell.isPending} onClick={() => sell.mutate()}
          aria-label={`Sell the ${creature.label} to the Sea Shop for ${money(creature.sellPriceCents)}`}
          className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
          Sell for {money(creature.sellPriceCents)}
        </button>
      )}
    </div>
  );
}

function SeaCreatureGroup({ creatures, say, invalidate, showSell }: {
  creatures: SeaCreature[];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  showSell?: boolean;
}) {
  const first = creatures[0]!;
  const [amount, setAmount] = useState("1");
  const bulk = useMutation({
    mutationFn: async (action: "sell" | "kitchen" | "tank" | "cook") => {
      const typed = Math.floor(Number(amount));
      const count = Number.isFinite(typed) && typed > 0 ? Math.min(typed, creatures.length) : 1;
      if (action === "tank") {
        const chosen = creatures.slice(0, count);
        for (const c of chosen) await api.addPublicTank({ deviceSecret: phoneDeviceSecret(), species: c.species, label: c.label, rarity: c.rarity, size: c.size, sellPriceCents: c.sellPriceCents, canCook: c.canCook });
        await api.publicTankRemoveOwn({ ids: chosen.map((c) => c.id) });
        return { narration: `${count} ${first.label} are in the public tank now, swimming for everyone. Anyone can take one out to cook.` };
      }
      return await api.bulkSeaCreatures({ ids: creatures.slice(0, count).map((c) => c.id), action });
    },
    onSuccess: async (result, action) => {
      if (action === "cook") {
        await playKitchenSound("grilled-cheese");
        await delay(ANNOUNCE_GAP_MS);
      }
      say(result.narration);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const typed = Math.floor(Number(amount));
  const count = Number.isFinite(typed) && typed > 0 ? Math.min(typed, creatures.length) : 1;
  const totalSell = creatures.slice(0, count).reduce((sum, c) => sum + c.sellPriceCents, 0);
  const inputId = `creature-amount-${first.location}-${first.species}-${first.label.replace(/[^a-z0-9]+/gi, "-")}`;
  return (
    <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <p className="text-lg font-medium">
        {creatures.length} {first.label} — {first.rarity}, {first.size}
        <span className="block text-sm font-normal text-[var(--dim)]">
          {first.location === "tank" ? "From your old home tank — share it in the public tank on the Map" : first.location === "kitchen" ? "In your kitchen, ready to cook" : "In your catch basket"} · grouped together so you don't scroll through every one · sells for {money(first.sellPriceCents)} each
          {!first.canTank ? " · can't put in tank" : ""}{!first.canCook ? " · can't cook" : ""}{first.breedable ? " · can breed in pairs" : ""}
        </span>
      </p>
      <label htmlFor={inputId} className="mt-3 block text-base font-medium">
        How many {first.label}? You have {creatures.length}. Type an amount, then pick what to do.
      </label>
      <input
        id={inputId}
        type="number"
        inputMode="numeric"
        min={1}
        max={creatures.length}
        step={1}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        aria-label={`Amount of ${first.label}, from 1 to ${creatures.length}`}
        className="mt-1 min-h-12 w-32 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {first.location !== "tank" && first.canTank && (
          <button type="button" disabled={bulk.isPending} onClick={() => bulk.mutate("tank")}
            aria-label={`Put ${count} ${first.label} in the public tank for everyone`}
            className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-medium text-[var(--on-accent)]">
            Put {count} in the public tank
          </button>
        )}
        {first.location !== "kitchen" && first.canCook && (
          <button type="button" disabled={bulk.isPending} onClick={() => bulk.mutate("kitchen")}
            aria-label={`Take ${count} ${first.label} out to cook`}
            className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
            Take {count} out to cook
          </button>
        )}
        {first.location === "kitchen" && first.canCook && (
          <button type="button" disabled={bulk.isPending} onClick={() => bulk.mutate("cook")}
            aria-label={`Cook ${count} ${first.label} now and eat them`}
            className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-medium text-[var(--on-accent)]">
            Cook {count} now
          </button>
        )}
        {(showSell || first.location === "tank") && (
          <button type="button" disabled={bulk.isPending} onClick={() => bulk.mutate("sell")}
            aria-label={`Sell ${count} ${first.label} to the Sea Shop for ${money(totalSell)} altogether — sells automatically`}
            className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
            Sell {count} for {money(totalSell)}
          </button>
        )}
      </div>
    </li>
  );
}

function SeaCreatureList({ creatures, say, invalidate, showSell, emptyText }: {
  creatures: SeaCreature[];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  showSell?: boolean;
  emptyText: string;
}) {
  if (creatures.length === 0) return <p className="mt-2 text-base text-[var(--dim)]">{emptyText}</p>;
  // Grouped by kind + place (Selena, 2026-12-28): 12 shrimp is ONE
  // entry with a typed amount, in every tank and list — never a
  // messy scroll of identical creatures.
  const groups = new Map<string, SeaCreature[]>();
  for (const creature of creatures) {
    const key = [creature.location, creature.species, creature.label, creature.rarity, creature.size].join("|");
    const list = groups.get(key) ?? [];
    list.push(creature);
    groups.set(key, list);
  }
  return (
    <ul className="mt-3 space-y-3">
      {[...groups.values()].map((group) => (
        <SeaCreatureGroup
          key={`${group[0]!.location}-${group[0]!.species}-${group[0]!.label}`}
          creatures={group}
          say={say}
          invalidate={invalidate}
          showSell={showSell}
        />
      ))}
    </ul>
  );
}


/** Public tank (Selena, 2026-12-31): Map — Go to tank. Shared by
 *  everyone: put catches in, take creatures out to cook. Home tank
 *  clutter is gone. */
function PublicTankPanel({ seaCreatures, say, invalidate }: {
  seaCreatures: State["seaCreatures"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const tank = useQuery({
    queryKey: ["public-tank"],
    queryFn: () => api.listPublicTank({ deviceSecret: phoneDeviceSecret() }),
    refetchInterval: 20000,
  });
  const mine = seaCreatures.filter((c) => ["catch", "tank", "kitchen"].includes(c.location));
  const put = async (c: SeaCreature) => {
    try {
      const r = await api.addPublicTank({ deviceSecret: phoneDeviceSecret(), species: c.species, label: c.label, rarity: c.rarity, size: c.size, sellPriceCents: c.sellPriceCents, canCook: c.canCook });
      await api.publicTankRemoveOwn({ ids: [c.id] });
      say(r.narration); void tank.refetch(); invalidate();
    } catch (e) { say(e instanceof Error ? e.message : "Put in public tank failed."); }
  };
  const take = async (id: number, label: string) => {
    try {
      const c = await api.takePublicTank({ deviceSecret: phoneDeviceSecret(), id });
      const r = await api.publicTankTakeHome(c);
      say(r.narration); void tank.refetch(); invalidate();
    } catch (e) { say(e instanceof Error ? e.message : `Taking the ${label} failed.`); void tank.refetch(); }
  };
  const creatures = tank.data?.creatures ?? [];
  return (
    <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Go to tank — public tank, shared by everyone</h3>
      <p className="mt-1 text-base">Everyone in Marina Coast shares this tank. Put your caught sea creatures in for everyone, and take any creature out to cook at home. {creatures.length ? `Swimming here now: ${creatures.map((c) => `${c.label}${c.fromUsername ? `, shared by ${c.fromUsername}` : ""}`).join("; ")}.` : "The public tank is empty right now — be the first to share a catch!"}</p>
      {tank.isPending && <p className="mt-2 text-base">Looking into the public tank…</p>}
      {creatures.map((c) => (
        <div key={c.id} className="mt-3 rounded-xl border border-[var(--border)] px-3 py-3">
          <p className="text-lg">{c.label} — {c.rarity}, {c.size}{c.fromUsername ? `, shared by ${c.fromUsername}` : ""}</p>
          <button type="button" onClick={() => void take(c.id, c.label)} aria-label={`Take the ${c.label} out of the public tank to cook`}
            className="mt-2 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Take {c.label} out to cook
          </button>
        </div>
      ))}
      <h4 className="mt-5 text-lg font-semibold">Your catches — put them in the public tank</h4>
      {mine.length === 0
        ? <p className="mt-1 text-base">No catches with you. Fish at the pier or Casting Dock, or buy creatures at Sea Shop — sea creature shop, then share them here.</p>
        : mine.map((c) => (
          <div key={c.id} className="mt-3 rounded-xl border border-[var(--border)] px-3 py-3">
            <p className="text-lg">{c.label} — {c.rarity}, {c.size}, {c.location === "kitchen" ? "in your kitchen" : c.location === "tank" ? "from your old home tank" : "in your catch basket"}</p>
            <button type="button" onClick={() => void put(c)} aria-label={`Put the ${c.label} in the public tank for everyone`}
              className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
              Put {c.label} in the public tank
            </button>
          </div>
        ))}
    </section>
  );
}

function AquariumPanel({ player, seaCreatures, breedingJournal, say, invalidate }: {
  player: Player;
  seaCreatures: State["seaCreatures"];
  breedingJournal: State["breedingJournal"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const breed = useMutation({
    mutationFn: async () => await api.breedAllSeaCreatures({}),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const care = useMutation({
    mutationFn: async () => await api.careForAquarium({}),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const inTank = seaCreatures.filter((c) => c.location === "tank");
  const inKitchen = seaCreatures.filter((c) => c.location === "kitchen");
  const inCatch = seaCreatures.filter((c) => c.location === "catch");
  const massive = player.homeKind === "house" && player.houseHasAquarium;
  return (
    <section aria-labelledby="aquarium-heading" className="mt-8">
      <h3 id="aquarium-heading" className="font-display text-xl font-semibold">
        {massive ? "Aquarium — your massive outside aquarium, next to your bathroom" : "Aquarium — right next to your bathroom"}
      </h3>
      <p className="mt-1 text-base leading-relaxed">
        {massive
          ? "Your Marina Bay house has a massive, massive outside aquarium tank. "
          : "A decent-size outside aquarium for fish and small creatures that live together — little shrimp, tiny crabs, snails, and sea stars. "}
        It sits right next to your bathroom, before the patio door and the kitchen. You started with a breeding pair each of shrimp, little fish, and snails. {inTank.length} of {player.tankCapacity} creatures are in the tank.
        Shrimp and fish can be taken out to cook, and anything you catch or breed can be sold at the Sea Shop.
      </p>
      <div className="mt-3 space-y-3">
        <button type="button" disabled={care.isPending} onClick={() => care.mutate()}
          aria-label="Care for all — feed every creature and fix the filters and water"
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
          <span className="block text-lg font-semibold">Care for all</span>
          <span className="block text-sm opacity-90">Feed everyone, check the filter, fix the water — one tap</span>
        </button>
        <button type="button" disabled={breed.isPending} onClick={() => breed.mutate()}
          aria-label="Breed all — breed every eligible pair in the tank"
          className="min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left">
          <span className="block text-lg font-semibold">Breed all</span>
          <span className="block text-sm text-[var(--dim)]">Every eligible pair makes babies — written in your breeding journal</span>
        </button>
      </div>
      <h4 className="mt-5 text-lg font-semibold">In your tank</h4>
      <SeaCreatureList creatures={inTank} say={say} invalidate={invalidate}
        emptyText="Your tank is empty right now. Catch creatures at the pier or Casting Dock, or buy some at the Sea Shop." />
      {inKitchen.length > 0 && (
        <>
          <h4 className="mt-5 text-lg font-semibold">In your kitchen, ready to cook</h4>
          <SeaCreatureList creatures={inKitchen} say={say} invalidate={invalidate} emptyText="" />
        </>
      )}
      {inCatch.length > 0 && (
        <>
          <h4 className="mt-5 text-lg font-semibold">In your catch basket — choose tank or cook</h4>
          <SeaCreatureList creatures={inCatch} say={say} invalidate={invalidate} emptyText="" />
        </>
      )}
      <h4 className="mt-5 text-lg font-semibold">Breeding journal</h4>
      {breedingJournal.length === 0 ? (
        <p className="mt-1 text-base text-[var(--dim)]">
          Nothing in the journal yet. Tap Breed all and every pairing — which pairs made which babies — is written here.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {breedingJournal.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base">
              {entry.note}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ShellsPanel({ shells, say, invalidate }: {
  shells: State["shells"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const choice = useMutation({
    mutationFn: async (args: { id: number; choice: "sell" | "keep" | "craft"; craftInto?: "seashell brooch" | "shell necklace" | "shell bracelet" | "shell keychain" | "shell wind chime" }) =>
      await api.shellChoice(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const inBasket = shells.filter((sh) => sh.status === "basket");
  const kept = shells.filter((sh) => sh.status === "kept");
  const crafted = shells.filter((sh) => sh.status === "crafted");
  const renderShell = (shell: Shell) => (
    <li key={shell.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <p className="text-lg font-medium">
        {shell.name} — {shell.rarity}
        <span className="block text-sm font-normal text-[var(--dim)]">
          {shell.status === "crafted" ? `Made into a ${shell.craftedInto ?? "cool thing"}` : `Sells for ${money(shell.sellPriceCents)}`}
        </span>
      </p>
      {shell.status !== "crafted" && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={choice.isPending} onClick={() => choice.mutate({ id: shell.id, choice: "sell" })}
            aria-label={`Sell the ${shell.name} for ${money(shell.sellPriceCents)}`}
            className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-medium text-[var(--on-accent)]">
            Sell for {money(shell.sellPriceCents)}
          </button>
          {shell.status === "basket" && (
            <button type="button" disabled={choice.isPending} onClick={() => choice.mutate({ id: shell.id, choice: "keep" })}
              aria-label={`Keep the ${shell.name}`}
              className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
              Keep it
            </button>
          )}
          <button type="button" disabled={choice.isPending} onClick={() => choice.mutate({ id: shell.id, choice: "craft", craftInto: "seashell brooch" })}
            aria-label={`Take the ${shell.name} to be made into a seashell brooch`}
            className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
            Make into a seashell brooch
          </button>
          <button type="button" disabled={choice.isPending} onClick={() => choice.mutate({ id: shell.id, choice: "craft", craftInto: "shell necklace" })}
            aria-label={`Take the ${shell.name} to be made into a shell necklace`}
            className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
            Make into a shell necklace
          </button>
        </div>
      )}
    </li>
  );
  return (
    <div className="mt-5">
      <h4 className="text-lg font-semibold">Your shell basket — sell or keep, one shell at a time</h4>
      {inBasket.length === 0 && kept.length === 0 && crafted.length === 0 ? (
        <p className="mt-1 text-base text-[var(--dim)]">No shells yet. Walk the beach and shells wash up as you go.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {inBasket.map(renderShell)}
          {kept.map(renderShell)}
          {crafted.map(renderShell)}
        </ul>
      )}
    </div>
  );
}

function NetsPanel({ nets, place, say, invalidate }: {
  nets: State["nets"];
  place: "pier" | "dock" | "freshandgo";
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const buy = useMutation({
    mutationFn: async (size: "small" | "medium" | "large") => await api.buyNet({ size }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const setNet = useMutation({
    mutationFn: async (args: { id: number; location: "pier" | "dock" }) => await api.setNet(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const retrieve = useMutation({
    mutationFn: async (location: "pier" | "dock") => await api.retrieveNets({ location }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const owned = nets.filter((n) => n.location === "owned");
  const atPier = nets.filter((n) => n.location === "pier");
  const atDock = nets.filter((n) => n.location === "dock");
  const setOutCount = atPier.length + atDock.length;
  return (
    <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h4 className="font-display text-xl font-semibold">Casting nets — small, medium, and large, never tear</h4>
      <p className="mt-1 text-base leading-relaxed">
        You own {nets.length} net{nets.length === 1 ? "" : "s"}: {owned.length} equipped to you and with you, {atPier.length} at the pier, {atDock.length} at the Casting Dock.
        Buying a net automatically equips it to you — no closet, no extra steps. Up to 12 nets set out at once, any mix you want, even all large. Large nets can catch massive things.
      </p>
      {place === "freshandgo" && (
        <div className="mt-3 space-y-3">
          {([["small", "$15.00"], ["medium", "$30.00"], ["large", "$60.00"]] as const).map(([size, price]) => (
            <button key={size} type="button" disabled={buy.isPending} onClick={() => buy.mutate(size)}
              aria-label={`Buy a ${size} casting net for ${price} — it automatically equips to me`} 
              className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
              <span className="block text-lg font-semibold">Buy a {size} net — {price}</span>
              <span className="block text-sm opacity-90">
                {size === "large" ? "Automatically equips to you · can catch massive things · never tears" : "Automatically equips to you · never tears · for the pier or the Casting Dock"}
              </span>
            </button>
          ))}
        </div>
      )}
      {(place === "pier" || place === "dock") && (
        <>
          <div className="mt-3 space-y-3">
            {owned.map((net) => (
              <button key={net.id} type="button" disabled={setNet.isPending}
                onClick={() => setNet.mutate({ id: net.id, location: place })}
                aria-label={place === "pier" ? `Throw my ${net.size} net down from the pier` : `Leave my ${net.size} net at the Casting Dock`}
                className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
                <span className="block text-lg font-semibold">
                  {place === "pier" ? `Throw my ${net.size} net down from the pier` : `Leave my ${net.size} net at the Casting Dock`}
                </span>
                <span className="block text-sm opacity-90">{setOutCount} of 12 nets set out</span>
              </button>
            ))}
            {owned.length === 0 && (
              <p className="text-base text-[var(--dim)]">
                No nets with you right now. Buy small, medium, and large nets at Fresh and Go — grocery store, and each one automatically equips to you.
              </p>
            )}
            <button type="button" disabled={retrieve.isPending} onClick={() => retrieve.mutate(place)}
              aria-label={place === "pier" ? "Retrieve nets from the pier and hear everything I caught" : "Retrieve nets from the Casting Dock and hear everything I caught"}
              className="min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left">
              <span className="block text-lg font-semibold">Retrieve nets</span>
              <span className="block text-sm text-[var(--dim)]">
                {(place === "pier" ? atPier.length : atDock.length)} net{(place === "pier" ? atPier.length : atDock.length) === 1 ? "" : "s"} here — hear everything you caught
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function BeachPanel({ player, shells, say, invalidate }: {
  player: Player;
  shells: State["shells"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const walk = useMutation({
    mutationFn: async () => await api.walkBeach({}),
    onSuccess: async (result) => {
      await playWalk(player.shoeSound, 1);
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const back = useMutation({
    mutationFn: async () => await api.beachBackToBeginning({}),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const apply = useMutation({
    mutationFn: async () => await api.applyForJob({ jobId: "beach-cleaner" }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const clean = useMutation({
    mutationFn: async () => await api.cleanBeachShift({}),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  return (
    <div className="mt-5">
      <p className="text-base leading-relaxed">
        You are on stretch {player.beachSteps} of the endless beach, basket in hand.
        Someone gave you the basket when you entered — shells you find go right in.
      </p>
      <div className="mt-3 space-y-3">
        <button type="button" disabled={walk.isPending} onClick={() => walk.mutate()}
          aria-label="Walk along the beach and collect shells"
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
          <span className="block text-lg font-semibold">Walk along the beach</span>
          <span className="block text-sm opacity-90">Endless walking · shells wash up as you go · your {player.wornShoes} on the sand</span>
        </button>
        <button type="button" disabled={back.isPending} onClick={() => back.mutate()}
          aria-label="Go back to the beginning of the beach"
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
          <span className="block text-lg font-semibold">Back to the beginning of the beach</span>
          <span className="block text-sm text-[var(--dim)]">Or leave and Auto Walk anywhere from where you stop</span>
        </button>
        {player.currentJob === "beach-cleaner" ? (
          <button type="button" disabled={clean.isPending} onClick={() => clean.mutate()}
            aria-label="Clean the beach for 10 minutes and earn 25 dollars"
            className="min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left">
            <span className="block text-lg font-semibold">Clock in — clean the beach for 10 minutes, earn $25.00</span>
            <span className="block text-sm text-[var(--dim)]">Beach cleaner job · $25 every 10 minutes</span>
          </button>
        ) : (
          <button type="button" disabled={apply.isPending} onClick={() => apply.mutate()}
            aria-label="Apply for the Beach cleaner job, 25 dollars every 10 minutes"
            className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
            <span className="block text-lg font-semibold">Apply for the Beach cleaner job</span>
            <span className="block text-sm text-[var(--dim)]">Clean the beach · $25.00 every 10 minutes</span>
          </button>
        )}
      </div>
      <ShellsPanel shells={shells} say={say} invalidate={invalidate} />
    </div>
  );
}

function SeaShopPanel({ player, stock, seaCreatures, say, invalidate }: {
  player: Player;
  stock: State["seaShopStock"];
  seaCreatures: State["seaCreatures"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const [filter, setFilter] = useState("all");
  const buy = useMutation({
    mutationFn: async (args: { speciesId: string; destination: "tank" | "cook" }) => await api.buySeaCreature(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const visible = stock.filter((sp) =>
    filter === "all" ? true
    : filter === "small" ? sp.size === "small"
    : filter === "tank" ? sp.canTank
    : filter === "cook" ? sp.canCook
    : sp.rarity === "rare" || sp.rarity === "very rare");
  const sellable = seaCreatures;
  return (
    <div className="mt-5">
      <h4 className="font-display text-xl font-semibold">Sea creatures for sale — buy to cook, or buy for your tank</h4>
      <p className="mt-1 text-base text-[var(--dim)]">
        Every creature has two choices: Buy for my tank, or Buy to cook. If it can't go in your tank,
        the shop says can't put in tank, and you can cook it instead. Your money: {money(player.moneyCents)}.
      </p>
      <fieldset className="mt-4">
        <legend className="text-lg font-medium">Which sea creatures?</legend>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {([
            ["all", "All sea creatures"],
            ["small", "Small ones for the apartment tank"],
            ["tank", "Can go in my tank"],
            ["cook", "Can cook"],
            ["rare", "Rare and very rare"],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
              <input type="radio" name="seashop-filter" className="sr-only" value={key} checked={filter === key}
                onChange={() => { setFilter(key); say(`${label} at the Sea Shop. The list below shows just these.`); }} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <ul className="mt-4 space-y-4">
        {visible.map((sp) => (
          <li key={sp.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-lg font-medium">{sp.label} — {money(sp.priceCents)}</p>
            <p className="mt-1 text-base leading-relaxed">
              {sp.rarity}, {sp.size}. {sp.detail}
              {!sp.canTank ? " Can't put in tank." : ""}{!sp.canCook ? " Can't cook." : ""}{sp.breedable ? " Breeds in pairs in the tank." : ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={buy.isPending} onClick={() => buy.mutate({ speciesId: sp.id, destination: "tank" })}
                aria-label={`Buy the ${sp.label} for my tank for ${money(sp.priceCents)}`}
                className="min-h-12 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-semibold text-[var(--on-accent)]">
                Buy for my tank — {money(sp.priceCents)}
              </button>
              <button type="button" disabled={buy.isPending} onClick={() => buy.mutate({ speciesId: sp.id, destination: "cook" })}
                aria-label={`Buy the ${sp.label} to cook for ${money(sp.priceCents)}`}
                className="min-h-12 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                Buy to cook — {money(sp.priceCents)}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <h4 className="mt-7 font-display text-xl font-semibold">Sell your sea creatures here</h4>
      <p className="mt-1 text-base text-[var(--dim)]">
        Rare catches sell for a lot. If you don't have a house yet, sell everything you catch right here.
      </p>
      <SeaCreatureList creatures={sellable} say={say} invalidate={invalidate} showSell
        emptyText="You have no sea creatures to sell right now. Catch some at the pier or the Casting Dock, or breed some at home." />
    </div>
  );
}


/** Job Center — job center: get your ID card and driver's license
 *  here, saved for real, beside the job board with every job. */
/** The hospital pet area (Selena, 2026-12-28): where players take
 *  sick animals. Pets occasionally get a minor illness like
 *  sneezing — nothing critical — and the veterinarian treats them
 *  here and gives shots/vaccinations. The game tells the player
 *  when shots are due: in the welcome, in the pet list at home,
 *  and right here. Open 24 hours, like everything in town. */
function HospitalPetPanel({ petList, say, invalidate }: { petList: Pet[]; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const care = useMutation({
    mutationFn: async (args: { petId: number; care: "treatment" | "shots" }) => await api.hospitalPetCare(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Hospital pet area — veterinarian and pet care</h3>
      <p className="mt-1 text-base leading-relaxed">
        This is the pet area of the hospital, open 24 hours. Bring a sick animal here and the
        veterinarian will treat them — animals sometimes get a minor illness like sneezing, itchy
        ears, or an upset tummy, but nothing critical, ever. The veterinarian also gives shots and
        vaccinations, and the game tells you when your pet's shots are due: in your welcome, in your
        pet list at home, and right here.
      </p>
      {petList.length === 0 ? (
        <p className="mt-3 text-base">
          You don't have a pet yet. When you adopt one — at home or at the pet shop — this is where
          you'll bring them if they get sick, and for their shots when the game tells you they're due.
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {petList.map((pt) => (
            <li key={pt.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-4">
              <p className="text-lg font-medium">{pt.name} the {pt.kind}</p>
              <p className="mt-1 text-base">{pt.healthText}</p>
              <div className="mt-3 space-y-3">
                <button
                  type="button"
                  disabled={care.isPending}
                  onClick={() => care.mutate({ petId: pt.id, care: "treatment" })}
                  aria-label={pt.illness
                    ? `Take ${pt.name} to the veterinarian for treatment — ${pt.name} is ${pt.illness}, a minor illness, nothing critical — $25`
                    : `Take ${pt.name} to the veterinarian for a checkup — $25`}
                  className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]"
                >
                  {pt.illness
                    ? `Take ${pt.name} to the veterinarian for treatment — $25`
                    : `Take ${pt.name} to the veterinarian for a checkup — $25`}
                  <span className="block text-sm font-normal opacity-90">
                    {pt.illness ? `${pt.name} is ${pt.illness} — minor, nothing critical` : `${pt.name} is feeling fine today`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={care.isPending}
                  onClick={() => care.mutate({ petId: pt.id, care: "shots" })}
                  aria-label={pt.shotsDue
                    ? `Get ${pt.name}'s shots now — they are due — $20`
                    : `Ask the veterinarian about ${pt.name}'s shots — not due yet, no charge`}
                  className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
                >
                  {pt.shotsDue ? `Get ${pt.name}'s shots — due now, $20` : `Ask about ${pt.name}'s shots — not due yet`}
                  <span className="block text-sm font-normal text-[var(--dim)]">
                    {pt.shotsDue ? "Vaccinations, quick and gentle" : "The game will tell you when the day comes"}
                  </span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function JobCenterPanel({ player, say, invalidate }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const [roadTestPassed, setRoadTestPassed] = useState(false);
  const getDoc = useMutation({
    mutationFn: async (kind: "id" | "license") => await api.getJobCenterDocument({ kind }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  return (
    <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Your ID and driver's license — at the Job Center</h3>
      <p className="mt-1 text-base leading-relaxed">
        {player.hasId ? "You have your ID card. " : "You don't have an ID card yet — get it here for $25. "}
        {player.hasDriversLicense ? "You have your driver's license." : "You don't have a driver's license yet — get it here for $25."}
        {" "}Your cash: {money(player.moneyCents)}.
      </p>
      <div className="mt-3 space-y-3">
        <button type="button" disabled={getDoc.isPending} onClick={() => getDoc.mutate("id")}
          aria-label={player.hasId ? "Show my ID card at the Job Center" : "Get my ID card at the Job Center for $25"}
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
          <span className="block text-lg font-semibold">{player.hasId ? "Show my ID card" : "Get my ID card — $25"}</span>
          <span className="block text-sm opacity-90">Job Center — job center · photo taken here, card handed to you</span>
        </button>
        {!player.hasDriversLicense && <RoadTestPanel say={say} onPass={() => setRoadTestPassed(true)} />}
        <button type="button" disabled={getDoc.isPending} onClick={() => {
            if (!player.hasDriversLicense && !roadTestPassed) { say("Take the basic road test first — easy questions, like what does a green light mean. It is right above this button.", { assertive: true }); return; }
            getDoc.mutate("license");
          }}
          aria-label={player.hasDriversLicense ? "Show my driver's license at the Job Center" : "Get my driver's license at the Job Center for $25"}
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
          <span className="block text-lg font-semibold">{player.hasDriversLicense ? "Show my driver's license" : "Get my driver's license — $25"}</span>
          <span className="block text-sm text-[var(--dim)]">Job Center — job center · basic road test, easy questions</span>
        </button>
      </div>
    </div>
  );
}

/** Harbor Bank — bank: debit card, credit card, house loans.
 *  The ATM right next door moves money on and off the debit card. */
function HarborBankPanel({ player, say, invalidate }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const [loanHouse, setLoanHouse] = useState("");
  const [loanError, setLoanError] = useState("");
  const [repayAmount, setRepayAmount] = useState("100");
  const [repayError, setRepayError] = useState("");
  const debit = useMutation({
    mutationFn: async () => await api.getDebitCard({}),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const credit = useMutation({
    mutationFn: async () => await api.applyCreditCard({}),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const houseLoan = useMutation({
    mutationFn: async (houseNumber: number) => await api.buyHouse({ houseNumber, useLoan: true, moveIn: true }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const repay = useMutation({
    mutationFn: async (amountDollars: number) => await api.repayHouseLoan({ amountDollars }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  return (
    <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Your Harbor Bank accounts</h3>
      <p className="mt-1 text-base leading-relaxed">
        Cash in hand: {money(player.moneyCents)}.{" "}
        {player.hasDebitCard ? `On your debit card: ${money(player.debitBalanceCents)}. ` : "You don't have a debit card yet — get one free below. "}
        {player.hasCreditCard ? `Credit card: active, ${money(player.creditLimitCents)} limit. ` : "No credit card yet — apply below. "}
        {player.loanBalanceCents > 0 ? `House loan owed: ${money(player.loanBalanceCents)}.` : "No house loan owed."}
      </p>
      <div className="mt-3 space-y-3">
        <button type="button" disabled={debit.isPending} onClick={() => debit.mutate()}
          aria-label={player.hasDebitCard ? "Check my Harbor Bank debit card balance" : "Get my free Harbor Bank debit card"}
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
          <span className="block text-lg font-semibold">{player.hasDebitCard ? "Check my debit card" : "Get my debit card — free"}</span>
          <span className="block text-sm opacity-90">Harbor Bank checking account · use it at the ATM next door</span>
        </button>
        <button type="button" disabled={credit.isPending} onClick={() => credit.mutate()}
          aria-label={player.hasCreditCard ? "Check my Harbor Bank credit card" : "Apply for a Harbor Bank credit card"}
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
          <span className="block text-lg font-semibold">{player.hasCreditCard ? "Check my credit card" : "Apply for a credit card"}</span>
          <span className="block text-sm text-[var(--dim)]">Free to apply · every term read aloud</span>
        </button>
      </div>
      <form className="mt-5" onSubmit={(event) => {
        event.preventDefault();
        const n = Number(loanHouse);
        if (!Number.isInteger(n) || n < 1 || n > 40) { setLoanError("Type a house number from 1 to 40 for the house loan."); return; }
        setLoanError("");
        houseLoan.mutate(n);
      }}>
        <label htmlFor="harbor-loan-house" className="text-lg font-medium">House loan — type a Marina Bay house number, 1 to 40</label>
        <p className="mt-1 text-base text-[var(--dim)]">Houses cost around $30,000. A Harbor Bank house loan is 10% down and the bank loans the rest. You can buy as many houses as you can afford or get loans for.</p>
        <div className="mt-2 flex gap-2">
          <input {...FIELDS.buyHouse.houseNumber} id="harbor-loan-house" inputMode="numeric" value={loanHouse} onChange={(event) => setLoanHouse(event.target.value)}
            className="w-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" />
          <button type="submit" disabled={houseLoan.isPending} className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
            Apply for house loan and buy that house
          </button>
        </div>
        {loanError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{loanError}</p>}
      </form>
      {player.loanBalanceCents > 0 && (
        <form className="mt-5" onSubmit={(event) => {
          event.preventDefault();
          const n = Number(repayAmount);
          if (!Number.isInteger(n) || n < 1) { setRepayError("Type a repayment amount in whole dollars, at least $1."); return; }
          setRepayError("");
          repay.mutate(n);
        }}>
          <label htmlFor="harbor-repay-amount" className="text-lg font-medium">Repay house loan — amount in dollars</label>
          <div className="mt-2 flex gap-2">
            <input {...FIELDS.repayHouseLoan.amountDollars} id="harbor-repay-amount" inputMode="numeric" value={repayAmount} onChange={(event) => setRepayAmount(event.target.value)}
              className="w-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" />
            <button type="submit" disabled={repay.isPending} className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-semibold">
              Repay house loan
            </button>
          </div>
          {repayError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{repayError}</p>}
        </form>
      )}
    </div>
  );
}

/** ATM next to Harbor Bank: transfer cash onto the debit card,
 *  or withdraw cash from it. */
function AtmPanel({ player, say, invalidate }: { player: Player; say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void; invalidate: () => void }) {
  const [amount, setAmount] = useState("50");
  const [amountError, setAmountError] = useState("");
  const transfer = useMutation({
    mutationFn: async (direction: "toCard" | "withdraw") => await api.atmTransfer({ direction, amountDollars: Number(amount) }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const run = (direction: "toCard" | "withdraw") => {
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1) { setAmountError("Type an amount in whole dollars, at least $1."); return; }
    setAmountError("");
    transfer.mutate(direction);
  };
  return (
    <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">ATM — next to Harbor Bank</h3>
      <p className="mt-1 text-base leading-relaxed">
        {player.hasDebitCard
          ? `Cash in hand: ${money(player.moneyCents)}. On your debit card: ${money(player.debitBalanceCents)}.`
          : "You need a Harbor Bank debit card first — get one free inside Harbor Bank, right next to this ATM."}
      </p>
      <label htmlFor="atm-amount" className="mt-4 block text-lg font-medium">ATM amount in dollars</label>
      <input {...FIELDS.atmTransfer.amountDollars} id="atm-amount" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)}
        className="mt-1 w-32 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" />
      {amountError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{amountError}</p>}
      <div className="mt-3 space-y-3">
        <button type="button" disabled={transfer.isPending} onClick={() => run("toCard")}
          aria-label="Transfer money onto my debit card at the ATM"
          className="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
          <span className="block text-lg font-semibold">Transfer money onto my debit card</span>
          <span className="block text-sm opacity-90">Cash in hand goes onto your Harbor Bank debit card</span>
        </button>
        <button type="button" disabled={transfer.isPending} onClick={() => run("withdraw")}
          aria-label="Withdraw cash from my debit card at the ATM"
          className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
          <span className="block text-lg font-semibold">Withdraw cash</span>
          <span className="block text-sm text-[var(--dim)]">Cash comes off your debit card into your hand</span>
        </button>
      </div>
    </div>
  );
}

function HousesPanel({ player, wardrobe, ownedHouses, say, invalidate }: {
  player: Player;
  wardrobe: State["wardrobe"];
  ownedHouses: State["ownedHouses"];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const [visitNumber, setVisitNumber] = useState("");
  const [visitError, setVisitError] = useState("");
  const [sendNumber, setSendNumber] = useState("");
  const [sendError, setSendError] = useState("");
  const [bedroomFilter, setBedroomFilter] = useState(0);
  const homes = useQuery({
    queryKey: ["home-labels"],
    queryFn: () => api.listHomes({ deviceSecret: phoneDeviceSecret() }),
  });
  const residentOf = (houseNumber: number) =>
    (homes.data?.homes ?? []).find((h) => h.homeKind === "house" && h.houseNumber === houseNumber);
  const visit = useMutation({
    mutationFn: async (houseNumber: number) => await api.visitHouse({ houseNumber }),
    onSuccess: (result, houseNumber) => {
      const resident = residentOf(houseNumber);
      say(resident && !resident.isMe
        ? `${result.narration} ${resident.username}${resident.isCreator ? ", Creator," : ""} lives here — this is ${resident.username}'s home, so it isn't for sale. Knock or ring the doorbell from the Apartments tab and say hello.`
        : resident?.isMe
          ? `${result.narration} ${resident.username} lives here — this is you.`
          : `${result.narration} Nobody lives here yet — available.`);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const buy = useMutation({
    mutationFn: async (args: { houseNumber: number; useLoan?: boolean }) => await api.buyHouse({ houseNumber: args.houseNumber, useLoan: args.useLoan ?? false, moveIn: true }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const redecorate = useMutation({
    mutationFn: async (args: { wallColor?: string; flooring?: string; tearOffFlooring?: boolean; hasPorch?: boolean; hasAquarium?: boolean }) => await api.redecorateHouse(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const sendBasket = useMutation({
    mutationFn: async (args: { itemId: number; houseNumber?: number }) => await api.sendGiftBasket(args),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  // Forty houses, fair mix (mirrors the server's houseFor): ten each
  // of 1, 2, 3, and 4 bedrooms; porch/aquarium in every mix — both,
  // porch only, aquarium only, neither. A house you own shows your
  // customized porch/aquarium instead of the catalog mix.
  const houses = Array.from({ length: 40 }, (_, i) => {
    const number = i + 1;
    const bedrooms = number <= 10 ? 1 : number <= 18 || number === 22 || number === 23 ? 2 : number >= 24 && number <= 33 ? 3 : 4;
    const mix = (number + 1) % 4;
    const catalogPorch = mix === 0 || mix === 1;
    const catalogAquarium = mix === 0 || mix === 2;
    const owned = ownedHouses.find((h) => h.houseNumber === number);
    const hasPorch = owned ? owned.hasPorch : catalogPorch;
    const hasAquarium = owned ? owned.hasAquarium : catalogAquarium;
    const priceCents = 2200000 + bedrooms * 250000 + (catalogAquarium ? 150000 : 0) + (catalogPorch ? 100000 : 0);
    return { number, bedrooms, hasAquarium, hasPorch, priceCents };
  });
  const shownHouses = bedroomFilter === 0 ? houses : houses.filter((h) => h.bedrooms === bedroomFilter);
  const baskets = wardrobe.filter((w) => w.name.toLowerCase().includes("basket"));
  const parseHouse = (value: string) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 40 ? n : null;
  };
  return (
    <div className="mt-5">
      <p className="text-base leading-relaxed">
        {player.homeKind === "house"
          ? `Your home is House ${player.houseNumber} in Marina Bay, waves audible all the time.`
          : "Your starter apartment is home for now. A Marina Bay beach house is the goal to work toward."}
        {" "}Your cash: {money(player.moneyCents)}.
        {ownedHouses.length > 0 ? ` Houses you own: ${ownedHouses.map((h) => `House ${h.houseNumber}`).join(", ")}.` : " You don't own a house yet."}
        {player.loanBalanceCents > 0 ? ` Harbor Bank house loan owed: ${money(player.loanBalanceCents)}.` : ""}
        {" "}Forty houses: ten 1-bedroom, ten 2-bedroom, ten 3-bedroom, and ten 4-bedroom, with wraparound porches and massive outside aquariums in every mix — both, porch only, aquarium only, or neither. Buy as many as you can afford, or buy with a Harbor Bank house loan — 10% down, the bank loans the rest. Everybody starts in a basic one-bedroom apartment; houses are bought later, and owners can customize a bought house however they like.
      </p>
      <form className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
        onSubmit={(event) => {
          event.preventDefault();
          const n = parseHouse(visitNumber);
          if (!n) { setVisitError("Type a house number from 1 to 40."); return; }
          setVisitError("");
          visit.mutate(n);
        }}>
        <label htmlFor="houses-visit-number" className="text-lg font-medium">Houses — type a house number to visit</label>
        <div className="mt-2 flex gap-2">
          <input id="houses-visit-number" inputMode="numeric" value={visitNumber}
            onChange={(event) => setVisitNumber(event.target.value)}
            className="w-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" />
          <button type="submit" className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
            Walk me over to that house
          </button>
        </div>
        {visitError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{visitError}</p>}
      </form>

      {player.homeKind === "house" && (
        <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h4 className="font-display text-xl font-semibold">Customize House {player.houseNumber} however you like</h4>
          <p className="mt-1 text-base">Walls are {player.houseWallColor}, floors are {player.houseFlooring}. {player.houseHasPorch ? "It has a wraparound porch." : "No wraparound porch."} {player.houseHasAquarium ? "It has a massive outside aquarium." : "No massive outside aquarium."} Tear off the flooring, put in new flooring, repaint, add or remove the porch or aquarium — anything. It is your home.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["soft sandy cream", "sea-glass blue", "coral pink", "palm green", "lavender gray", "warm white"].map((color) => (
              <button key={color} type="button" disabled={redecorate.isPending}
                onClick={() => redecorate.mutate({ wallColor: color })}
                aria-label={`Repaint my house walls ${color}`}
                className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium capitalize">
                Repaint {color}
              </button>
            ))}
            <button type="button" disabled={redecorate.isPending}
              onClick={() => redecorate.mutate({ tearOffFlooring: true })}
              aria-label="Tear off my house flooring"
              className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
              Tear off the flooring
            </button>
            {["warm pale wood", "white marble tile", "sandy stone tile", "dark walnut wood", "sea-glass mosaic tile", "soft beach-sand carpet", "polished concrete"].map((flooring) => (
              <button key={flooring} type="button" disabled={redecorate.isPending}
                onClick={() => redecorate.mutate({ flooring })}
                aria-label={`Replace my house flooring with ${flooring}`}
                className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium capitalize">
                New flooring: {flooring}
              </button>
            ))}
            <button type="button" disabled={redecorate.isPending}
              onClick={() => redecorate.mutate({ hasPorch: !player.houseHasPorch })}
              aria-label={player.houseHasPorch ? "Take off my wraparound porch" : "Add a wraparound porch to my house"}
              className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
              {player.houseHasPorch ? "Take off the wraparound porch" : "Add a wraparound porch"}
            </button>
            <button type="button" disabled={redecorate.isPending}
              onClick={() => redecorate.mutate({ hasAquarium: !player.houseHasAquarium })}
              aria-label={player.houseHasAquarium ? "Take out my massive outside aquarium" : "Add a massive outside aquarium to my house"}
              className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
              {player.houseHasAquarium ? "Take out the massive outside aquarium" : "Add a massive outside aquarium"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
        <h4 className="font-display text-xl font-semibold">Gift baskets — fill one for a friend</h4>
        <p className="mt-1 text-base text-[var(--dim)]">
          Keep nice baskets at home from the basket aisle at Fresh and Go — grocery store. Fill one for
          visiting friends and give it to them, or send it to a friend by typing their house number.
        </p>
        {baskets.length === 0 ? (
          <p className="mt-2 text-base">You don't own a basket yet. The basket aisle at Fresh and Go — grocery store has gift baskets and shell baskets.</p>
        ) : (
          <>
            <label htmlFor="basket-send-number" className="mt-3 block text-base font-medium">Friend's house number for sending</label>
            <input id="basket-send-number" inputMode="numeric" value={sendNumber}
              onChange={(event) => setSendNumber(event.target.value)}
              className="mt-1 w-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-lg" />
            {sendError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{sendError}</p>}
            <ul className="mt-3 space-y-3">
              {baskets.map((basket) => (
                <li key={basket.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                  <p className="text-lg font-medium capitalize">{basket.color ? `${basket.color} ` : ""}{basket.name.toLowerCase()}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" disabled={sendBasket.isPending}
                      onClick={() => sendBasket.mutate({ itemId: basket.id })}
                      aria-label={`Fill the ${basket.name} and give it to a visiting friend`}
                      className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-medium text-[var(--on-accent)]">
                      Fill it and give to a visiting friend
                    </button>
                    <button type="button" disabled={sendBasket.isPending}
                      onClick={() => {
                        const n = parseHouse(sendNumber);
                        if (!n) { setSendError("Type your friend's house number, 1 to 40, first."); return; }
                        setSendError("");
                        sendBasket.mutate({ itemId: basket.id, houseNumber: n });
                      }}
                      aria-label={`Fill the ${basket.name} and send it to the house number I typed`}
                      className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
                      Send it to that house number
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <h4 className="mt-6 font-display text-xl font-semibold">House 1 to House 40 — ten of each size</h4>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Show houses by bedrooms">
        {([[0, "All 40 houses"], [1, "1-bedroom (10)"], [2, "2-bedroom (10)"], [3, "3-bedroom (10)"], [4, "4-bedroom (10)"]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={bedroomFilter === value}
            onClick={() => { setBedroomFilter(value); say(value === 0 ? "Showing all 40 Marina Bay houses: ten 1-bedroom, ten 2-bedroom, ten 3-bedroom, and ten 4-bedroom." : `Showing the ten ${value}-bedroom Marina Bay houses.`); }}
            aria-label={`Show ${label}`}
            className={`min-h-11 rounded-lg border px-3 py-2 text-base font-medium ${bedroomFilter === value ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
            {label}
          </button>
        ))}
      </div>
      <ul className="mt-3 space-y-3">
        {shownHouses.map((house) => {
          const yours = ownedHouses.some((h) => h.houseNumber === house.number)
            || (player.homeKind === "house" && player.houseNumber === house.number);
          const livingHere = player.homeKind === "house" && player.houseNumber === house.number;
          const resident = residentOf(house.number);
          const otherResident = resident && !resident.isMe ? resident : null;
          return (
            <li key={house.number} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="text-lg font-medium">
                House {house.number} — {livingHere || resident?.isMe ? `${player.name} lives here, this is you` : otherResident ? `${otherResident.username}${otherResident.isCreator ? ", Creator," : ""} lives here` : yours ? "one of your houses" : "nobody lives here yet — available"}{!otherResident ? ` — ${money(house.priceCents)}` : ""}
                <span className="block text-sm font-normal text-[var(--dim)]">
                  {house.bedrooms} bedroom{house.bedrooms === 1 ? "" : "s"}, {house.bedrooms} bathroom{house.bedrooms === 1 ? "" : "s"}, big kitchen, walk-in closets, washer and dryer, waves all the time.
                  {house.hasPorch && house.hasAquarium ? " Wraparound porch and massive outside aquarium with Care for all." : house.hasPorch ? " Wraparound porch, no massive outside aquarium." : house.hasAquarium ? " No wraparound porch, massive outside aquarium with Care for all." : " No wraparound porch, no massive outside aquarium."}
                </span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={visit.isPending} onClick={() => visit.mutate(house.number)}
                  aria-label={`Auto Walk to House ${house.number} and visit — ${otherResident ? `${otherResident.username} lives here` : livingHere || resident?.isMe ? "you live here" : "nobody lives here yet, available"}`}
                  className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
                  Auto Walk to House {house.number}
                </button>
                {!yours && !otherResident && (
                  <>
                    <button type="button" disabled={buy.isPending} onClick={() => buy.mutate({ houseNumber: house.number })}
                      aria-label={`Buy House ${house.number} for ${money(house.priceCents)} and move in`}
                      className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-semibold text-[var(--on-accent)]">
                      Buy House {house.number} — {money(house.priceCents)}
                    </button>
                    <button type="button" disabled={buy.isPending} onClick={() => buy.mutate({ houseNumber: house.number, useLoan: true })}
                      aria-label={`Buy House ${house.number} with a Harbor Bank house loan, 10 percent down, and move in`}
                      className="min-h-11 rounded-lg border border-[var(--border)] px-3 py-2 text-base font-medium">
                      Buy with Harbor Bank loan — 10% down ({money(Math.round(house.priceCents * 0.1))})
                    </button>
                  </>
                )}
                {otherResident && !yours && (
                  <span className="px-1 py-2 text-base">{otherResident.username}'s home — not for sale. Knock or ring the doorbell from the Apartments tab.</span>
                )}
                {yours && !livingHere && (
                  <button type="button" disabled={buy.isPending} onClick={() => buy.mutate({ houseNumber: house.number })}
                    aria-label={`Move into House ${house.number}, one of my houses`}
                    className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-2 text-base font-semibold text-[var(--on-accent)]">
                    Move into House {house.number}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The Marina Family Center — adoption center (v37): infants, toddlers,
 *  pre-teens, and teens waiting for a family, each with age, looks,
 *  and ethnicity told plainly. Adopting is free. */
function AdoptionCenterPanel({ say, invalidate }: {
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
}) {
  const [group, setGroup] = useState("all");
  const candidates = useQuery({
    queryKey: ["adoption-candidates"],
    queryFn: () => api.getAdoptionCandidates({}),
  });
  const nameRefs = useRef<Record<string, HTMLInputElement | null>>({}); const [confirmId, setConfirmId] = useState(""); const [confirmName, setConfirmName] = useState("");
  const nameOf = (c: {id:string;name:string}) => (nameRefs.current[c.id]?.value ?? c.name).trim() || c.name;
  const adopt = useMutation({
    mutationFn: async (c: {id:string;name:string}) => await api.adoptFromCenter({ candidateId: c.id, chosenName: nameOf(c) }),
    onSuccess: async (result) => {
      await playFanfare();
      await delay(ANNOUNCE_GAP_MS);
      say(result.narration);
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: () => {
      invalidate();
      void candidates.refetch();
    },
  });
  const groups = [
    ["all", "All ages"],
    ["infant", "Infants"],
    ["toddler", "Toddlers"],
    ["pre-teen", "Pre-teens"],
    ["teen", "Teens"],
  ] as const;
  const visible = (candidates.data?.candidates ?? []).filter((c) => group === "all" || c.group === group);
  return (
    <div className="mt-6">
      <h3 className="font-display text-xl font-semibold">Welcome to Marina Family Center — adoption center</h3><p className="mt-1 text-base">Welcome to Marina Family Center. Age groups are below — infants, toddlers, pre-teens, and teens. Every child has a backstory, likes, and a full description: how they look, skin tone, and hair.</p>
      <p className="mt-1 text-base leading-relaxed">
        Meet them by age group. Every child is described plainly — age, how they look, and their
        ethnicity — so you can picture your family. Adopting is free: papers signed together, hugs,
        and home. Kids 12 and older can have an allowance at home and ask you yes or no before
        buying things.
      </p>
      <fieldset className="mt-4">
        <legend className="text-lg font-medium">Which age group?</legend>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {groups.map(([key, label]) => (
            <label key={key} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
              <input
                type="radio"
                name="adoption-group"
                className="sr-only"
                value={key}
                checked={group === key}
                onChange={() => {
                  setGroup(key);
                  say(key === "all" ? "All ages at the Marina Family Center — adoption center: infants, toddlers, pre-teens, and teens." : `${label} at the Marina Family Center — adoption center. The list below shows just this age group.`);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {candidates.isPending && <p className="mt-4 text-base">Meeting the children…</p>}
      {candidates.error && (
        <p className="mt-4 text-base" role="alert">
          The children list couldn't be loaded.{" "}
          <button type="button" className="underline" onClick={() => void candidates.refetch()}>Try again</button>
        </p>
      )}
      <ul className="mt-4 space-y-3">
        {visible.map((c) => (
          <li key={c.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-lg font-medium">
              {c.name} — {c.group}, {c.age === 0 ? "a baby, not yet one year old" : `${c.age} year${c.age === 1 ? "" : "s"} old`}, {c.ethnicity}
            </p>
            <p className="mt-1 text-base leading-relaxed">
              Full description: {c.look}. Character: {c.personality}. Likes: {c.likes}. Backstory: {c.backstory}
            </p>
            {c.adopted ? (
              <p className="mt-2 text-base font-medium">{c.name} is already part of your family.</p>
            ) : (<>
              <label className="mt-3 block text-base">Name for your child — the name you give them is used everywhere<input aria-label={`Name box for your child, currently ${c.name}`} ref={(el) => { nameRefs.current[c.id] = el; }} defaultValue={c.name} autoComplete="off" className="mt-1 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-lg" /></label>
              {confirmId === c.id ? (<><button type="button" disabled={adopt.isPending} onClick={() => adopt.mutate(c)} className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">Confirm — adopt {confirmName || c.name}</button>
              <button type="button" onClick={() => {setConfirmId(""); say("Not yet. Take your time meeting the children.");}} className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg">Not yet</button></>) : (
              <button type="button" onClick={() => {const n=nameOf(c); setConfirmName(n); setConfirmId(c.id); say(`Adopt ${n}? That is the name you gave them, and it will be used everywhere. Confirm or not below.`);}} aria-label={`Adopt ${c.name}`} className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">Adopt {c.name} — free, name box above</button>)}</>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Basic, friendly road test (Selena, 2026-12-29): not the real test —
 *  easy questions like what a green light means. Wrong answers explain
 *  kindly and let you try the same question again. */
const ROAD_TEST_QUESTIONS = [
  { q: "What does a green light mean?", choices: ["Go", "Stop", "Go faster and faster"], answer: 0, why: "Green means go, when it is safe." },
  { q: "What does a red light mean?", choices: ["Go slowly", "Stop", "Honk your horn"], answer: 1, why: "Red means stop and wait." },
  { q: "What does a stop sign mean?", choices: ["Slow down a little", "Stop completely, look both ways, then go when clear", "Only stop if you feel like it"], answer: 1, why: "A stop sign means stop completely, look both ways, then go when it is clear." },
  { q: "Someone is crossing the street in the crosswalk. What do you do?", choices: ["Drive around them", "Stop and let them cross safely", "Honk so they hurry"], answer: 1, why: "Always stop and let people cross safely." },
  { q: "What do you put on before driving?", choices: ["Your seatbelt", "Sunglasses only", "Nothing"], answer: 0, why: "Seatbelt on, every time, before driving." },
  { q: "A yellow light means…", choices: ["Speed up", "Slow down — the light is about to turn red", "Close your eyes"], answer: 1, why: "Yellow means slow down; red is coming." },
] as const;

function RoadTestPanel({ say, onPass }: { say: (text: string, opts?: { assertive?: boolean }) => void; onPass: () => void }) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [passed, setPassed] = useState(false);
  const question = ROAD_TEST_QUESTIONS[index];
  if (passed) {
    return (
      <div className="mt-4 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4">
        <p className="text-lg font-semibold">You passed the basic road test!</p>
        <p className="mt-1 text-base">Nice and easy — green means go, red means stop. Now tap Get my driver's license below.</p>
      </div>
    );
  }
  if (!started || !question) {
    return (
      <button type="button"
        aria-label="Take the basic road test — easy questions, like what does a green light mean"
        onClick={() => { setStarted(true); setIndex(0); say(`Basic road test, question 1 of ${ROAD_TEST_QUESTIONS.length}: ${ROAD_TEST_QUESTIONS[0].q}`); }}
        className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
        <span className="block text-lg font-semibold">Take the basic road test</span>
        <span className="block text-sm opacity-90">Easy questions — what does a green light mean, what does a stop sign mean</span>
      </button>
    );
  }
  return (
    <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4" role="group" aria-label={`Basic road test question ${index + 1} of ${ROAD_TEST_QUESTIONS.length}`}>
      <p className="text-lg font-semibold">Question {index + 1} of {ROAD_TEST_QUESTIONS.length}: {question.q}</p>
      <div className="mt-3 space-y-3">
        {question.choices.map((choice, i) => (
          <button key={choice} type="button"
            aria-label={`Answer: ${choice}`}
            onClick={() => {
              if (i !== question.answer) {
                say(`Not quite. ${question.why} Try question ${index + 1} again: ${question.q}`, { assertive: true });
                return;
              }
              if (index + 1 >= ROAD_TEST_QUESTIONS.length) {
                setPassed(true);
                say("You passed the basic road test! Green means go, red means stop, seatbelt on. Now tap Get my driver's license.", { assertive: true });
                onPass();
              } else {
                setIndex(index + 1);
                say(`Correct! ${question.why} Question ${index + 2} of ${ROAD_TEST_QUESTIONS.length}: ${ROAD_TEST_QUESTIONS[index + 1]!.q}`, { assertive: true });
              }
            }}
            className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg">
            {choice}
          </button>
        ))}
      </div>
    </div>
  );
}

interface OrderItem { key: string; name: string; type: string; category: "top" | "bottom" | "dress" | "shoes" | "outerwear" | "accessory" | "instrument" | "food" | "book" | "furniture" | "phone" | "car" | "toy" | "supply" | "other" | "service"; priceCents: number; colors: string[]; detail: string; }

/** Grouped tray/order picker (Selena, 2026-12-29): donuts with donuts.
 *  Tap a group and its popup list opens; pick an item, choose how
 *  many, add that many to your tray or order. */
function GroupedOrderPicker({ title, groups, items, addLabel, onAdd, onAddToBasket, say }: {
  title: string;
  groups: { key: string; label: string }[];
  items: OrderItem[];
  addLabel: string;
  onAdd: (item: OrderItem, qty: number) => Promise<void>;
  onAddToBasket?: (item: OrderItem, qty: number) => Promise<void>;
  say: (text: string) => void;
}) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const realGroups = groups.filter((g) => g.key !== "all" && items.some((i) => i.type === g.key));
  return (
    <div className="mt-4">
      <h4 className="text-lg font-semibold">{title}</h4>
      <div className="mt-3 space-y-3">
        {realGroups.map((group) => {
          const groupItems = items.filter((i) => i.type === group.key);
          const open = openGroup === group.key;
          return (
            <div key={group.key} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
              <button type="button" aria-expanded={open}
                aria-label={`${group.label} — ${groupItems.length} kinds. ${open ? "Close" : "Open"} this group`}
                onClick={() => {
                  setOpenGroup(open ? null : group.key);
                  say(open ? `${group.label} closed.` : `${group.label}: ${groupItems.map((i) => i.name).join(", ")}. Pick one below and choose how many.`);
                }}
                className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]">
                {group.label} — {groupItems.length} kinds {open ? "▲" : "▼"}
              </button>
              {open && (
                <ul className="mt-3 space-y-3">
                  {groupItems.map((item) => {
                    const q = qty[item.key] ?? 1;
                    return (
                      <li key={item.key} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                        <p className="text-lg font-medium">{item.name} — {money(item.priceCents)}</p>
                        <p className="mt-1 text-base">{item.detail}</p>
                        <p className="mt-2 text-base">Quantity: {q} — {money(q * item.priceCents)}</p>
                        <div className="mt-2 flex gap-3">
                          <button type="button" aria-label={`One fewer ${item.name}`}
                            onClick={() => { const next = Math.max(1, q - 1); setQty((prev) => ({ ...prev, [item.key]: next })); say(`Quantity: ${next} of the ${item.name}.`); }}
                            className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">− One fewer</button>
                          <button type="button" aria-label={`One more ${item.name}`}
                            onClick={() => { const next = Math.min(12, q + 1); setQty((prev) => ({ ...prev, [item.key]: next })); say(`Quantity: ${next} of the ${item.name}.`); }}
                            className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">+ One more</button>
                        </div>
                        <button type="button" disabled={busyKey === item.key}
                          aria-label={`${addLabel}: ${q} of the ${item.name}, ${money(q * item.priceCents)}`}
                          onClick={async () => { setBusyKey(item.key); try { await onAdd(item, q); } finally { setBusyKey(null); } }}
                          className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
                          {busyKey === item.key ? "Adding…" : `${addLabel}: ${q} × ${item.name}`}
                        </button>
                        {onAddToBasket && (
                          <button type="button" disabled={busyKey === item.key}
                            aria-label={`Put in basket: ${q} of the ${item.name}, ${money(q * item.priceCents)}, to send to a player`}
                            onClick={async () => { setBusyKey(item.key); try { await onAddToBasket(item, q); } finally { setBusyKey(null); } }}
                            className="mt-2 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-lg font-medium">
                            Put in basket: {q} × {item.name} — send to a player
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GenericPlacePanel(props: {
  placeKey: NewPlaceKey;
  player: Player;
  petList: Pet[];
  cart: CartItem[];
  inCart: CartItem[];
  onCounter: CartItem[];
  scanned: CartItem[];
  paid: CartItem[];
  bagged: CartItem[];
  basketItems: CartItem[];
  say: (text: string, opts?: { noDuck?: boolean; assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  onLeave: () => void;
  seaCreatures: State["seaCreatures"];
  shells: State["shells"];
  nets: State["nets"];
  seaShopStock: State["seaShopStock"];
  wardrobe: State["wardrobe"];
  ownedHouses: State["ownedHouses"];
}) {
  const { placeKey, say, invalidate } = props;
  const details = PLACE_DETAILS[placeKey];
  const stock = useQuery({
    queryKey: ["place-stock", placeKey],
    queryFn: () => api.getPlaceStock({ place: placeKey }),
  });
  const [cuddlyGroup, setCuddlyGroup] = useState("all");
  // Bulk Supplies starts on the baking-basics aisle, not "all" — with
  // everything a bakery and restaurant needs in bulk, one giant list
  // would be hundreds of cards to swipe through.
  const [menuGroup, setMenuGroup] = useState(placeKey === "bulk" ? "bulk-baking" : "all");
  const [chosenColors, setChosenColors] = useState<Record<string, string>>({});
  // Furniture placement: which room and spot in the player's own home
  // the piece is delivered to automatically at checkout.
  const [chosenPlacement, setChosenPlacement] = useState<FurniturePlacement>("living room, against the wall");
  // Grocery shopping is different: no colors, no kinds, and NO long
  // list. Selena asked for a slider: one aisle and ONE food at a time,
  // with Previous / Next buttons to slide through them. Only the one
  // item's text changes when she slides — the buttons themselves stay
  // mounted in exactly the same places, so VoiceOver focus never jumps
  // and the page never re-renders a whole list under her finger.
  const isGrocery = placeKey === "grocery";
  const [groceryCatIndex, setGroceryCatIndex] = useState(0);
  const [groceryItemIndex, setGroceryItemIndex] = useState(0);
  const [groceryQty, setGroceryQty] = useState(1);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  // Grocery search (Selena, 2027-01-01): uncontrolled input (dictation
  // safe — polls never wipe it), results keep amount + Add beside item.
  const grocerySearchRef = useRef<HTMLInputElement | null>(null);
  const [groceryResults, setGroceryResults] = useState<string[] | null>(null);
  const [grocerySearchOpen, setGrocerySearchOpen] = useState("");
  const [grocerySearchQty, setGrocerySearchQty] = useState(1);
  const [busy, setBusy] = useState(false);
  type PlaceItemT = NonNullable<typeof stock.data>["items"][number];
  const [selectedItem, setSelectedItem] = useState<PlaceItemT | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const addingRef = useRef(false);
  useEffect(() => {
    if (selectedItem && detailRef.current) detailRef.current.focus();
  }, [selectedItem]);
  const errorSay = (error: Error) => say(`That didn't work: ${error.message}`);
  const addToCart = useMutation({
    mutationFn: async (args: Parameters<typeof api.addToCart>[0]) => await api.addToCart(args),
    onSuccess: async (result, args) => {
      const n = args.name.toLowerCase();
      const sound: KitchenSound | null =
        (placeKey === "cafe" || placeKey === "bakery") && (n.includes("coffee") || n.includes("espresso") || n.includes("latte") || n.includes("mocha") || n.includes("cappuccino"))
          ? "espresso"
          : placeKey === "cafe" && n.includes("tea")
            ? "kettle"
            : n.includes("orange juice")
              ? "juice-pour"
              : n.includes("hot chocolate") || n.includes("milk") || n.includes("boba") || n.includes("juice")
                ? "milk-pour"
                : placeKey === "bakery" && n.includes("cake to order")
                  ? "cardboard-pack"
                  : placeKey === "bakery" && args.color.includes("half a loaf")
                    ? "bread-slice"
                    : placeKey === "bakery" && (n.includes("sandwich") || n.includes("bagel"))
                      ? "spreading"
                      : null;
      if (sound) {
        await playKitchenSound(sound);
        await delay(ANNOUNCE_GAP_MS);
      }
      say(result.narration);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const removeFromCart = useMutation({
    mutationFn: async (id: number) => await api.removeFromCart({ id }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const moveToCounter = useMutation({
    mutationFn: async () => await api.moveToCounter({}),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const scanItem = useMutation({
    mutationFn: async (id: number) => await api.scanItem({ id }),
    onSuccess: async (result) => {
      await playRegisterBeeps();
      await delay(ANNOUNCE_GAP_MS);
      say(`Beep! Scanned: ${itemLabel(result.color, result.name)}, ${money(result.priceCents)}. Running total: ${money(result.runningTotalCents)}.${result.remaining > 0 ? ` ${result.remaining} item${result.remaining === 1 ? "" : "s"} left on the counter.` : " That's everything scanned."}`);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const pay = useMutation({
    mutationFn: async () => await api.pay({}),
    onSuccess: async (result) => { await playChime(); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const bagItem = useMutation({
    mutationFn: async (id: number) => await api.bagItem({ id }),
    onSuccess: async (result) => {
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      say(`You pack the ${itemLabel(result.color, result.name)} for the trip home. Bag rustling, items tucked in safe.${result.remaining > 0 ? ` ${result.remaining} item${result.remaining === 1 ? "" : "s"} left to bag.` : " That's everything bagged."}`);
    },
    onError: errorSay,
    onSettled: invalidate,
  });
  const finish = useMutation({
    mutationFn: async () => await api.finishCheckout({ autoPutAway: autoPutAwayEnabled() }),
    onSuccess: async (result) => { await playBagging(); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const readBookPlace = useMutation({
    mutationFn: async (topic: "history" | "cooking" | "science" | "music" | "gardening") => await api.readBook({ topic }),
    onSuccess: async (result) => { await playBookOpen(); await delay(ANNOUNCE_GAP_MS); say(result.narration); },
    onError: errorSay,
    onSettled: invalidate,
  });
  const browseShelves = async () => {
    await playPageTurns();
    await delay(ANNOUNCE_GAP_MS);
    say(
      placeKey === "library"
        ? "You browse the library shelves by hand: hardcover after hardcover, spines in print and in braille, pages turning as you sample a chapter here and a poem there. When one catches you, use the Read a book buttons to settle in and learn from it."
        : "You browse the shelves at Supreme Reads — bookstore: new hardcovers with crisp jackets, pages turning as you sample a first chapter here and a recipe there. When one catches you, use the Read a book buttons to settle in and learn from it — or buy books from the shelves below and they'll be yours at home.",
    );
  };
  const service = useMutation({
    mutationFn: async (svc: PlaceService) => await api.placeService({ place: placeKey, service: svc.label, narration: svc.narration, feeCents: svc.feeCents }),
    onSuccess: (result) => say(result.narration),
    onError: errorSay,
    onSettled: invalidate,
  });
  const autoScan = async () => {
    setBusy(true);
    try {
      const result = await api.scanAll({});
      say("The cashier scans everything for you — listen to the register beeps.");
      await playRegisterBeeps(true);
      await delay(800);
      for (const item of result.items) {
        say(`Beep! ${itemLabel(item.color, item.name)}, ${money(item.priceCents)}.`);
        await delay(900);
      }
      await delay(400);
      say(`All scanned. Your total is ${money(result.totalCents)}. Pay with my card is right at the top of checkout.`);
      invalidate();
      window.setTimeout(() => document.getElementById("checkout-pay-button")?.focus(), 120);
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally { setBusy(false); }
  };
  const cashierBag = async () => {
    setBusy(true);
    try {
      const result = await api.bagAll({});
      say(`The cashier bags everything for you — ${result.items.length} item${result.items.length === 1 ? "" : "s"}, quick as anything.`);
      await playBagging();
      await delay(ANNOUNCE_GAP_MS);
      const done = await api.finishCheckout({ autoPutAway: autoPutAwayEnabled() });
      say(done.narration);
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally { setBusy(false); }
  };
  const openItemDetail = (item: PlaceItemT) => {
    setSelectedItem(item);
    say(`You opened the ${item.name}. ${item.detail} It costs ${item.priceCents === 0 ? "nothing — it's free" : money(item.priceCents)}. ${item.category === "furniture" ? "Pick your color, then choose which room and spot in your home it goes in — it will be delivered there automatically when you finish checkout, and the game already knows which home is yours, so you never type a house number. Then add it to your shopping cart." : "Pick below, then add it to your shopping cart."}`);
  };
  const closeItemDetail = (returnFocusKey?: string) => {
    setSelectedItem(null);
    if (returnFocusKey) {
      window.setTimeout(() => {
        document.getElementById(`place-open-${returnFocusKey}`)?.focus();
      }, 60);
    }
  };
  const addSelectedToCart = () => {
    if (!selectedItem || addingRef.current) return;
    addingRef.current = true;
    const item = selectedItem;
    const color = chosenColors[item.key] ?? item.colors[0] ?? "";
    addToCart.mutate(
      {
        name: item.name, type: item.type, category: item.category, color,
        priceCents: item.priceCents, section: placeKey as never,
        ...(item.category === "furniture" ? { placement: chosenPlacement } : {}),
      },
      {
        onSettled: () => { addingRef.current = false; },
        onSuccess: () => closeItemDetail(item.key),
      },
    );
  };
  // --- Grocery slider picker -------------------------------------------
  // Aisles in the order they appear in the catalog, and the foods in
  // the current aisle. Indices are clamped so a stale index can never
  // point past the end while stock loads.
  const allGroceryItems: PlaceItemT[] = isGrocery ? (stock.data?.items ?? []) : [];
  const groceryCategories: string[] = isGrocery
    ? [
        ...GROCERY_AISLE_ORDER.filter((aisle) => allGroceryItems.some((i) => i.type === aisle)),
        ...Array.from(new Set(allGroceryItems.map((i) => i.type))).filter((aisle) => !GROCERY_AISLE_ORDER.includes(aisle)),
      ]
    : [];
  const safeCatIndex =
    groceryCategories.length > 0 ? Math.min(groceryCatIndex, groceryCategories.length - 1) : 0;
  const currentGroceryCategory: string | undefined = groceryCategories[safeCatIndex];
  const groceryItemsInCategory: PlaceItemT[] = currentGroceryCategory
    ? allGroceryItems.filter((i) => i.type === currentGroceryCategory)
    : [];
  const safeItemIndex =
    groceryItemsInCategory.length > 0
      ? Math.min(groceryItemIndex, groceryItemsInCategory.length - 1)
      : 0;
  const currentGroceryItem: PlaceItemT | undefined = groceryItemsInCategory[safeItemIndex];

  const groceryItemAnnouncement = (
    category: string,
    catIdx: number,
    item: PlaceItemT,
    itemIdx: number,
    totalInAisle: number,
  ): string => {
    const catLabel = GROCERY_CATEGORY_LABELS[category] ?? category;
    return `${catLabel}, aisle ${catIdx + 1} of ${groceryCategories.length}. Item ${itemIdx + 1} of ${totalInAisle}: ${item.name}, ${money(item.priceCents)}. ${item.detail} Amount is set to 1 — One fewer and One more are right next to this product, then Add to cart right there.`;
  };

  const groceryPrevItem = () => {
    if (!currentGroceryItem || !currentGroceryCategory) return;
    if (safeItemIndex <= 0) {
      say(
        `This is the first item in ${GROCERY_CATEGORY_LABELS[currentGroceryCategory] ?? currentGroceryCategory}: ${currentGroceryItem.name}, ${money(currentGroceryItem.priceCents)}. There is no previous item in this aisle — use Previous aisle to change aisle.`,
      );
      return;
    }
    const nextIdx = safeItemIndex - 1;
    const item = groceryItemsInCategory[nextIdx]!;
    setGroceryItemIndex(nextIdx);
    setGroceryQty(1);
    say(groceryItemAnnouncement(currentGroceryCategory, safeCatIndex, item, nextIdx, groceryItemsInCategory.length));
  };

  const groceryNextItem = () => {
    if (!currentGroceryItem || !currentGroceryCategory) return;
    if (safeItemIndex >= groceryItemsInCategory.length - 1) {
      say(
        `This is the last item in ${GROCERY_CATEGORY_LABELS[currentGroceryCategory] ?? currentGroceryCategory}: ${currentGroceryItem.name}, ${money(currentGroceryItem.priceCents)}. There is no next item in this aisle — use Next aisle to move on.`,
      );
      return;
    }
    const nextIdx = safeItemIndex + 1;
    const item = groceryItemsInCategory[nextIdx]!;
    setGroceryItemIndex(nextIdx);
    setGroceryQty(1);
    say(groceryItemAnnouncement(currentGroceryCategory, safeCatIndex, item, nextIdx, groceryItemsInCategory.length));
  };

  const groceryPrevCategory = () => {
    if (!currentGroceryCategory) return;
    if (safeCatIndex <= 0) {
      say(
        `This is the first aisle: ${GROCERY_CATEGORY_LABELS[currentGroceryCategory] ?? currentGroceryCategory}. There is no previous aisle.`,
      );
      return;
    }
    const nextCatIdx = safeCatIndex - 1;
    const category = groceryCategories[nextCatIdx]!;
    const items = allGroceryItems.filter((i) => i.type === category);
    const first = items[0];
    if (!first) return;
    setGroceryCatIndex(nextCatIdx);
    setGroceryItemIndex(0);
    setGroceryQty(1);
    say(groceryItemAnnouncement(category, nextCatIdx, first, 0, items.length));
  };

  const groceryNextCategory = () => {
    if (!currentGroceryCategory) return;
    if (safeCatIndex >= groceryCategories.length - 1) {
      say(
        `This is the last aisle: ${GROCERY_CATEGORY_LABELS[currentGroceryCategory] ?? currentGroceryCategory}. There is no next aisle.`,
      );
      return;
    }
    const nextCatIdx = safeCatIndex + 1;
    const category = groceryCategories[nextCatIdx]!;
    const items = allGroceryItems.filter((i) => i.type === category);
    const first = items[0];
    if (!first) return;
    setGroceryCatIndex(nextCatIdx);
    setGroceryItemIndex(0);
    setGroceryQty(1);
    say(groceryItemAnnouncement(category, nextCatIdx, first, 0, items.length));
  };

  const groceryChangeQty = (delta: number) => {
    if (!currentGroceryItem) return;
    const next = Math.max(1, Math.min(6, groceryQty + delta));
    setGroceryQty(next);
    say(
      next === groceryQty
        ? delta < 0
          ? `Quantity is already 1 — that's the fewest you can add at once.`
          : `Quantity is already 6 — that's the most you can add at once. Add these to your cart first, then add more if you like.`
        : `Quantity: ${next} of the ${currentGroceryItem.name}. That comes to ${money(next * currentGroceryItem.priceCents)}.`,
    );
  };

  /** Grocery add: the one food on screen, at the chosen quantity, goes
   *  straight into the cart. The Add button is NEVER disabled while
   *  adding (a disabled button drops VoiceOver focus) — a ref guards
   *  against double-taps instead. The cart sound plays first and the
   *  announcement waits until it has finished, like everywhere else. */
  const addGroceryItem = async (item: PlaceItemT, qtyOverride?: number) => {
    if (addingKey !== null) return;
    setAddingKey(item.key);
    const qty = qtyOverride ?? groceryQty;
    try {
      for (let i = 0; i < qty; i += 1) {
        await api.addToCart({
          name: item.name,
          type: item.type,
          category: item.category,
          color: "",
          priceCents: item.priceCents,
          section: placeKey as never,
        });
      }
      await playCartRoll();
      await delay(ANNOUNCE_GAP_MS);
      say(
        qty > 1
          ? `You put ${qty} of the ${item.name} in your shopping cart. You're still on the ${item.name} — slide to the next item whenever you're ready.`
          : `You put the ${item.name} in your shopping cart. You're still on the ${item.name} — tap Add again to add another, or slide to the next item.`,
      );
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally {
      setAddingKey(null);
    }
  };
  const [trayOpen, setTrayOpen] = useState(false);
  const [bakeryShiftActive, setBakeryShiftActive] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [roadTestPassed, setRoadTestPassed] = useState(false);
  const addGroupedToTray = async (item: OrderItem, qty: number) => {
    try {
      for (let i = 0; i < qty; i += 1) {
        await api.addToCart({ name: item.name, type: item.type, category: item.category, color: item.colors[0] ?? "", priceCents: item.priceCents, section: placeKey as never });
      }
      await playKitchenSound("tray");
      await delay(ANNOUNCE_GAP_MS);
      say(`On your tray: ${qty} of the ${item.name}, ${money(qty * item.priceCents)}. Keep picking groups, or checkout is at the top, right under Leave.`);
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    }
  };
  const addGroupedToBasket = async (item: OrderItem, qty: number) => {
    try {
      const result = await api.addToGiftBasket({
        name: item.name, type: item.type, category: item.category,
        color: item.colors[0] ?? "", priceCents: item.priceCents,
        section: placeKey as never, quantity: qty,
      });
      say(result.narration);
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    }
  };
  const addGroceryToBasket = async (item: PlaceItemT) => {
    if (addingKey !== null) return;
    setAddingKey(item.key);
    try {
      const result = await api.addToGiftBasket({
        name: item.name, type: item.type, category: item.category,
        color: "", priceCents: item.priceCents,
        section: placeKey as never, quantity: groceryQty,
      });
      say(result.narration);
      invalidate();
    } catch (error) {
      say(`That didn't work: ${error instanceof Error ? error.message : "please try again."}`);
    } finally {
      setAddingKey(null);
    }
  };
  const addSelectedPlaceToBasket = async () => {
    if (!selectedItem || addingRef.current) return;
    addingRef.current = true;
    const item = selectedItem;
    try {
      const result = await api.addToGiftBasket({
        name: item.name, type: item.type, category: item.category,
        color: chosenColors[item.key] ?? item.colors[0] ?? "",
        priceCents: item.priceCents, section: placeKey as never,
      });
      say(result.narration);
      closeItemDetail(item.key);
    } catch (error) {
      errorSay(error as Error);
    } finally {
      addingRef.current = false;
      invalidate();
    }
  };
  const scannedTotal = props.scanned.reduce((sum, c) => sum + c.priceCents, 0);
  const checkoutBusy = busy || scanItem.isPending || pay.isPending || bagItem.isPending || moveToCounter.isPending;
  const visibleItems = (stock.data?.items ?? []).filter(
    (item) =>
      (placeKey !== "cuddly" || cuddlyGroup === "all" || item.type === cuddlyGroup) &&
      (!PLACE_MENU_GROUPS[placeKey] || menuGroup === "all" || item.type === menuGroup),
  );

  return (
    <section aria-labelledby="place-heading" className="mt-8">
      <h2 id="place-heading" className="font-display text-2xl font-semibold">{details.heading}</h2>
      <button
        type="button"
        onClick={props.onLeave}
        className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
      >
        Leave {PLACES[placeKey].label} — go back outside to Map and Walk step-by-step
      </button>
      {(["grocery","cafe","restaurant","bakery","bookstore","library","bath","pharmacy","shoestore","babystore","fancystore","foodcourt","furniture","phone","carshop","antique","thrift","cuddly","bulk","oddsends","selfcare","toystore"].includes(placeKey) || props.inCart.length + props.onCounter.length + props.scanned.length + props.paid.length + props.bagged.length > 0) && (
        <CartAndCheckout
            inCart={props.inCart}
            onCounter={props.onCounter}
            scanned={props.scanned}
            paid={props.paid}
            bagged={props.bagged}
            scannedTotal={scannedTotal}
            busy={checkoutBusy}
            tryOnIds={[]}
            setTryOnIds={() => () => []}
            onRemove={(id) => removeFromCart.mutate(id)}
            onMoveToCounter={() => moveToCounter.mutate()}
            onScanItem={(id) => scanItem.mutate(id)}
            onAutoScan={autoScan}
            onPay={() => pay.mutate()}
            onBagItem={(id) => bagItem.mutate(id)}
            onCashierBag={cashierBag}
            onFinish={() => finish.mutate()}
            say={say}
          />
      )}
      {["grocery","cafe","restaurant","bakery","bookstore","library","bath","pharmacy","shoestore","babystore","fancystore","foodcourt","furniture","phone","carshop","antique","thrift","cuddly","bulk","oddsends","selfcare","toystore"].includes(placeKey) && (
        <StoreBasketPanel storeLabel={details.heading} basketItems={props.basketItems} say={say} invalidate={invalidate} />
      )}
      {placeKey === "bakery" && (
        <><BakeryWorkPanel player={props.player} say={say} invalidate={invalidate} onShiftChange={(active) => { setBakeryShiftActive(active); if (active) setTrayOpen(false); }} /><BakeryCards say={say} /></>
      )}
      <p className="mt-3 text-base leading-relaxed">{details.description}</p>

      {placeKey === "beach" && (
        <BeachPanel player={props.player} shells={props.shells} say={say} invalidate={invalidate} />
      )}
      {placeKey === "pier" && (
        <>
          <NetsPanel nets={props.nets} place="pier" say={say} invalidate={invalidate} />
          <h4 className="mt-6 text-lg font-semibold">Your catch basket — tank, cook, or sell at the Sea Shop</h4>
          <SeaCreatureList creatures={props.seaCreatures.filter((c) => c.location === "catch")} say={say} invalidate={invalidate}
            emptyText="Your catch basket is empty. Throw a net down, then retrieve it to hear everything you caught." />
        </>
      )}
      {placeKey === "castingdock" && (
        <>
          <NetsPanel nets={props.nets} place="dock" say={say} invalidate={invalidate} />
          <h4 className="mt-6 text-lg font-semibold">Your catch basket — tank, cook, or sell at the Sea Shop</h4>
          <SeaCreatureList creatures={props.seaCreatures.filter((c) => c.location === "catch")} say={say} invalidate={invalidate}
            emptyText="Your catch basket is empty. Leave nets here as long as you want, then retrieve them to hear everything you caught." />
        </>
      )}
      {placeKey === "seashop" && (
        <SeaShopPanel player={props.player} stock={props.seaShopStock} seaCreatures={props.seaCreatures} say={say} invalidate={invalidate} />
      )}
      {placeKey === "houses" && (
        <HousesPanel player={props.player} wardrobe={props.wardrobe} ownedHouses={props.ownedHouses} say={say} invalidate={invalidate} />
      )}
      {placeKey === "grocery" && (
        <NetsPanel nets={props.nets} place="freshandgo" say={say} invalidate={invalidate} />
      )}

      {placeKey === "cuddly" && (
        <div className="mt-5">
          <h3 className="font-display text-xl font-semibold">Music playing at the pet shop</h3>
          <p className="mt-1 text-base leading-relaxed">
            Ten happy songs take turns in the shop, including Beach Party, Hep Cats, and Teddy Bear Waltz,, in a shuffled order, so the music does not get
            repetitive. It plays only while you are inside the pet shop — the general background
            music around Marina Coast pauses while you're here and picks back up when you leave. The
            music holds one constant level, and follows your Background music on/off switch and
            Music loudness in the Settings tab. Soft beach waves keep playing underneath. Song credits are at the very bottom of the game, behind the View credits button.
          </p>
        </div>
      )}

      {placeKey === "cafe" && (
        <div className="mt-5">
          <h3 className="font-display text-xl font-semibold">Music playing in the café</h3>
          <p className="mt-1 text-base leading-relaxed">
            Three songs take turns softly in the café — a warm solo piano piece, "Gymnopedie No.
            1," the slow jazz trio "Cool Vibes," and the jazzy lounge "Vibing Over Venus." They
            play only while you are inside the café — the general background music around Marina
            Coast pauses while you're here and picks back up when you leave. The music holds one
            constant level, and follows your Background music on/off switch and Music loudness
            in the Settings tab. Soft beach waves keep playing underneath. Song credits are at the very bottom of the game, behind the View credits button.
          </p>
        </div>
      )}

      {placeKey === "cafe" && (
        <CafePanel player={props.player} petList={props.petList} say={say} invalidate={invalidate} />
      )}
      {(placeKey === "restaurant" || placeKey === "cafe") && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h3 className="font-display text-xl font-semibold">Order here — then sit in a booth and enjoy</h3>
          <p className="mt-1 text-base leading-relaxed">
            {placeKey === "restaurant"
              ? "All types of pizzas, all types of burgers, main dishes, sides, desserts, and drinks. Tap Order, open a group, pick what you want and how many, then sit in a booth and enjoy your food."
              : "Hot chocolates, coffees, boba, teas, bagels, sandwiches, pastries, and juices. Tap Order, open a group, pick what you want and how many, then sit in a booth and enjoy."}
          </p>
          <button type="button" aria-expanded={orderOpen}
            aria-label={placeKey === "restaurant" ? "Order at the restaurant — pizzas, burgers, and everything" : "Order at the café"}
            onClick={() => { setOrderOpen(true); say(placeKey === "restaurant" ? "The restaurant menu groups are right below: Pizzas, Burgers, Main dishes, Sides, Desserts, and Drinks. Open a group and pick what you want." : "The café menu groups are right below. Open a group and pick what you want."); }}
            className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
            <span className="block text-lg font-semibold">Order</span>
            <span className="block text-sm opacity-90">All the options pop up in groups — pick and choose how many</span>
          </button>
          {orderOpen && (
            <GroupedOrderPicker title={placeKey === "restaurant" ? "Restaurant menu — pick a group" : "Café menu — pick a group"}
              groups={PLACE_MENU_GROUPS[placeKey] ?? []} items={stock.data?.items ?? []}
              addLabel="Add to my order" onAdd={addGroupedToTray} onAddToBasket={addGroupedToBasket} say={say} />
          )}
          <button type="button"
            aria-label="Sit in a booth and enjoy my food"
            onClick={async () => {
              const mine = props.inCart.filter((c) => c.section === placeKey);
              for (let bite = 1; bite <= 8; bite++) { say(`Bite ${bite} of 8${mine[0] ? ` of ${mine[0].name}` : ""}.`); await playEat(mine.map((c) => c.name).join(" ") || "soft sandwich"); }
              await delay(ANNOUNCE_GAP_MS);
              say(mine.length > 0
                ? `You slide into a cozy booth with your order: ${mine.map((c) => c.name).join(", ")}. Take your time and enjoy every bite — the booth is yours as long as you like. Checkout is at the top, right under Leave.`
                : "You slide into a cozy booth. Order something above first, and it will be brought right here to your booth to enjoy.");
            }}
            className="mt-3 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left">
            <span className="block text-lg font-semibold">Sit in a booth and enjoy my food</span>
            <span className="block text-sm text-[var(--dim)]">Eight bites, brought to your booth</span>
          </button>
          <button type="button" aria-label="Throw trash away" onClick={() => say("You throw the trash away. Trash has been thrown away, and your booth is clean.")} className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg">Throw trash away</button>
        </div>
      )}
      {(placeKey === "restaurant" || placeKey === "cafe") && (
        <><RestaurantWorkPanel placeName={PLACES[placeKey].label} player={props.player} say={say} invalidate={invalidate} /><RestaurantWork place={placeKey} say={say} invalidate={invalidate} /></>
      )}
      {placeKey === "bakery" && !bakeryShiftActive && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h3 className="font-display text-xl font-semibold">Grab a tray and pick what you want</h3>
          <p className="mt-1 text-base leading-relaxed">
            Not clocking in to work? Grab a tray like every customer. Once you grab your tray,
            the pastry groups pop up right here — donuts with donuts, churros, conchas and pan
            dulce, pies, cookies, cakes, croissants, éclairs, tres leches, flan, cupcakes,
            cinnamon rolls, bagels, and bread. Open a group, pick what you want, choose how
            many, and put them on your tray. Checkout is at the top, right under Leave.
          </p>
          <button type="button" aria-expanded={trayOpen}
            aria-label="Grab a tray and pick what you want from the bakery racks"
            onClick={async () => {
              setTrayOpen(true);
              await playKitchenSound("tray");
              await delay(ANNOUNCE_GAP_MS);
              say("You grab a tray and a pair of tongs. The pastry groups are right below: Donuts, Churros, Éclairs, Croissants, Conchas and pan dulce, Pies, Cookies, Cupcakes, and more. Open a group, pick what you want, choose how many, and add them to your tray.");
            }}
            className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]">
            <span className="block text-lg font-semibold">Grab a tray and pick what you want</span>
            <span className="block text-sm opacity-90">The pastry groups pop up right here — donuts with donuts</span>
          </button>
          {trayOpen && (
            <GroupedOrderPicker title="Your tray — pick a pastry group" groups={PLACE_MENU_GROUPS.bakery ?? []}
              items={stock.data?.items ?? []} addLabel="Put on my tray" onAdd={addGroupedToTray} onAddToBasket={addGroupedToBasket} say={say} />
          )}
        </div>
      )}
      {placeKey === "bulk" && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h3 className="font-display text-xl font-semibold">How Bulk Supplies works</h3>
          <p className="mt-1 text-base leading-relaxed">
            The list starts on the baking-basics aisle so it never dumps hundreds of items on you at once.
            Pick an aisle below — flours, flavors, fillings, dairy, sprinkles, café, restaurant, meats,
            condiments, or working supplies — add massive
            bags and cases to your cart, and check out the same way as every shop. At checkout your supplies
            are delivered straight to the bakery's back room automatically — every flour and sugar, flavors,
            fillings, dairy, café and restaurant cases, pans and parchment, sprinkles of every color, all of
            it, onto the right back-room shelf. The bakery
            starts with a big stock of everything; when something runs low you'll hear "you should
            probably go buy more," and an out-of-stock sign says "We are out of" that item until you restock here.
          </p>
        </div>
      )}

      {placeKey === "hospital" && (
        <><HospitalPetPanel petList={props.petList} say={say} invalidate={invalidate} /><HospitalInteractive job={props.player.currentJob} say={say} /></>
      )}
      {placeKey === "cityhall" && <JobCenterPanel player={props.player} say={say} invalidate={invalidate} />}
      {placeKey === "dmv" && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h3 className="font-display text-xl font-semibold">Driver's license — basic road test</h3>
          <p className="mt-1 text-base">Not the real test — just basic, friendly questions. What does a green light mean? What does a stop sign mean? Pass, and your license is yours. You can also take it at the Job Center.</p>
          <RoadTestPanel say={say} onPass={() => setRoadTestPassed(true)} />
          {roadTestPassed && <p className="mt-2 text-base font-medium">Passed! Get your license at the Job Center — job center, or apply below.</p>}
        </div>
      )}
      {placeKey === "bank" && <HarborBankPanel player={props.player} say={say} invalidate={invalidate} />}
      {placeKey === "atm" && <AtmPanel player={props.player} say={say} invalidate={invalidate} />}
      {placeKey === "cityhall" && (
        <div className="mt-6">
          <JobsPanel player={props.player} say={say} invalidate={invalidate} heading="The Job Center job board — every posting in Marina Coast" />
        </div>
      )}

      {placeKey === "leasing" && (
        <div className="mt-6">
          <ApartmentsPanel player={props.player} say={say} invalidate={invalidate} />
        </div>
      )}

      {placeKey === "cuddly" && (
        <CuddlyWorkPanel player={props.player} say={say} invalidate={invalidate} />
      )}
      {placeKey === "cuddly" && (
        <CuddlyAdoptionPanel player={props.player} petList={props.petList} say={say} invalidate={invalidate} />
      )}
      {placeKey === "adoption" && (
        <AdoptionCenterPanel say={say} invalidate={invalidate} />
      )}

      <RotatingNote place={placeKey} />
      {(placeKey === "library" || placeKey === "bookstore") && <LibraryLearn say={say} invalidate={invalidate} wardrobe={props.wardrobe} />}
      {(placeKey === "library" || placeKey === "bookstore") && (
        <div className="mt-6">
          <h3 className="font-display text-xl font-semibold">Browse and read — books make you smarter</h3>
          <p className="mt-1 text-base text-[var(--dim)]">
            Browse the shelves first if you like — you'll hear your chosen book sound, pages turning — then pick
            a subject and settle in. Every book teaches you a real fact and raises that knowledge by one; what
            you learn is saved in Your life at home.
          </p>
          <button
            type="button"
            onClick={() => void browseShelves()}
            className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--on-accent)]"
          >
            <span className="block text-lg font-semibold">Browse the shelves</span>
            <span className="block text-sm opacity-90">Pages turning, covers in your hands — browsing before you choose</span>
          </button>
          <div className="mt-3 space-y-3">
            {(
              [
                ["history", "Read a history book"],
                ["cooking", "Read a cookbook"],
                ["science", "Read a science book"],
                ["music", "Read a music book"],
                ["gardening", "Read a gardening book"],
              ] as const
            ).map(([topic, label]) => (
              <button
                key={topic}
                type="button"
                disabled={readBookPlace.isPending}
                onClick={() => readBookPlace.mutate(topic)}
                className="min-h-13 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
                aria-label={`${label} here — learn a ${topic} fact and raise your ${topic} knowledge`}
              >
                <span className="block text-lg font-medium">{label}</span>
                <span className="block text-sm text-[var(--dim)]">Your chosen book sound plays first, then what you learned</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {details.services.length > 0 && (
        <div className="mt-5">
          <h3 className="font-display text-xl font-semibold">Things you can do here</h3>
          <div className="mt-3 space-y-3">
            {details.services.map((svc) => (
              <button
                key={svc.label}
                type="button"
                disabled={service.isPending}
                onClick={() => service.mutate(svc)}
                className="min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
              >
                <span className="block text-lg font-medium">{svc.label}</span>
                <span className="block text-sm text-[var(--dim)]">{svc.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {placeKey === "cuddly" && (
        <fieldset className="mt-6">
          <legend className="text-lg font-medium">Which shelves at the pet shop?</legend>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CUDDLY_GROUPS.map((g) => (
              <label
                key={g.key}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
              >
                <input
                  type="radio"
                  name="cuddly-group"
                  className="sr-only"
                  value={g.key}
                  checked={cuddlyGroup === g.key}
                  onChange={() => {
                    setCuddlyGroup(g.key);
                    say(g.key === "all" ? "All the shelves at the pet shop: pet food and treats, bowls, beds, blankets and toys, leashes and collars, fish tanks and aquarium supplies, and bird cages and turtle habitats, all together." : `${g.label} at the pet shop. The list below shows just these shelves.`);
                  }}
                />
                {g.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {PLACE_MENU_GROUPS[placeKey] && (
        <fieldset className="mt-6">
          <legend className="text-lg font-medium">
            {placeKey === "cafe" ? "Which part of the café menu?" : placeKey === "bakery" ? "Which part of the bakery menu?" : placeKey === "restaurant" ? "Which part of the restaurant menu?" : placeKey === "bath" ? "Which shelf at All Things Bath — bath shop?" : placeKey === "pharmacy" ? "Which shelf at the pharmacy — pharmacy?" : placeKey === "oddsends" ? "Which shelf at Cozy Linens — linen shop?" : "Which aisle at Bulk Supplies — bulk supplies store?"}
          </legend>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PLACE_MENU_GROUPS[placeKey]!.map((g) => (
              <label
                key={g.key}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
              >
                <input
                  type="radio"
                  name="place-menu-group"
                  className="sr-only"
                  value={g.key}
                  checked={menuGroup === g.key}
                  onChange={() => {
                    setMenuGroup(g.key);
                    say(g.key === "all" ? `${g.label} — everything together in the list below.` : `${g.label}. The list below shows just this section.`);
                  }}
                />
                {g.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {!["beach", "pier", "castingdock", "houses", "seashop", "atm", "bakery"].includes(placeKey) && (
      <>
      <h3 className="font-display mt-7 text-xl font-semibold">
        {placeKey === "cafe"
          ? "Café menu — order here"
          : placeKey === "bakery"
            ? "Bakery menu — pick your pastries"
            : placeKey === "bulk"
              ? "Bulk supplies for sale — delivered to the bakery"
              : placeKey === "oddsends"
                ? "Useful things for sale at Cozy Linens — linen shop"
                : placeKey === "library" || placeKey === "bank" || placeKey === "dmv"
          ? "Get it here"
          : placeKey === "cuddly"
            ? "Pet food and supplies for sale at the pet shop"
            : "For sale here"}
      </h3>
      {stock.isPending && <p className="mt-3 text-base">Loading…</p>}
      {stock.error && (
        <p className="mt-3 text-base" role="alert">
          This place couldn't be loaded.{" "}
          <button type="button" className="underline" onClick={() => stock.refetch()}>Try again</button>
        </p>
      )}
      <p className="mt-2 text-base text-[var(--dim)]">
        {isGrocery
          ? "Fresh and Go is organized by aisles: produce, meat, seafood, dairy and eggs, bread, deli, frozen, pantry, cereal, baking, Mexican ingredients, spices and sauces, drinks, candy, snacks, the herb section with fresh and dried herbs, the basket aisle with gift baskets and shell baskets, cleaning, and laundry. Search box at the top: type the ingredient you want and tap Search — amount and Add to cart are right beside each result. Or use Previous aisle and Next aisle, tap any item to open it, choose how many with One fewer and One more right beside it, then Add to cart right there — never all the way at the bottom."
          : "Double-tap or click any item to open it. Then pick your color or kind, then add it to your cart."}
      </p>
      {isGrocery && !stock.isPending && (
        <div className="mt-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4">
          <h4 className="text-lg font-semibold">Search Fresh and Go — find an ingredient fast</h4>
          <p className="mt-1 text-base">Type the ingredient you want — for example cilantro, chicken, or cheese — then tap Search. Amount and Add to cart are right beside each result.</p>
          <label className="mt-2 block text-lg" htmlFor="grocery-search-box">Ingredient to search for</label>
          <input id="grocery-search-box" ref={grocerySearchRef} type="text" autoComplete="off"
            aria-label="Search Fresh and Go for an ingredient — type or dictate, then tap Search"
            className="mt-1 min-h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg" />
          <button type="button" aria-label="Search — find this ingredient at Fresh and Go"
            onClick={() => {
              const q = (grocerySearchRef.current?.value ?? "").trim().toLowerCase();
              if (!q) { say("Type or dictate an ingredient first, then tap Search."); return; }
              const words = q.split(/\s+/).filter(Boolean);
              const found = allGroceryItems.filter((i) => words.every((w) => `${i.name} ${i.type} ${i.detail}`.toLowerCase().includes(w))).slice(0, 30);
              setGroceryResults(found.map((i) => i.key)); setGrocerySearchOpen(""); setGrocerySearchQty(1);
              say(found.length ? `Search for ${q}: ${found.length} result${found.length === 1 ? "" : "s"} — ${found.map((i) => `${i.name}, ${money(i.priceCents)}, in the ${GROCERY_CATEGORY_LABELS[i.type] ?? i.type}`).join(". ")}. Tap a result to open it — amount One fewer, One more, and Add to cart are right beside it.` : `Search for ${q}: nothing found at Fresh and Go. Try a shorter word, like chicken, cheese, or cilantro.`);
            }}
            className="mt-2 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
            Search
          </button>
          {groceryResults !== null && (
            <div className="mt-3 space-y-2">
              <p className="text-base font-medium">{groceryResults.length ? `${groceryResults.length} search result${groceryResults.length === 1 ? "" : "s"} — tap one, amount and Add to cart right beside it:` : "No results. Try a shorter word."}</p>
              {groceryResults.map((key) => allGroceryItems.find((i) => i.key === key)).filter(Boolean).map((item) => item && (
                <div key={item.key}>
                  <button type="button" aria-expanded={grocerySearchOpen === item.key}
                    aria-label={`Open search result ${item.name}, ${money(item.priceCents)}, ${GROCERY_CATEGORY_LABELS[item.type] ?? item.type} — amount and Add to cart right here`}
                    onClick={() => { setGrocerySearchOpen(grocerySearchOpen === item.key ? "" : item.key); setGrocerySearchQty(1); say(`${item.name}, ${money(item.priceCents)}, in the ${GROCERY_CATEGORY_LABELS[item.type] ?? item.type}. ${item.detail} Amount is 1 — One fewer and One more right beside it, then Add to cart right there.`); }}
                    className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg">
                    {item.name} — {money(item.priceCents)} — {GROCERY_CATEGORY_LABELS[item.type] ?? item.type}
                  </button>
                  {grocerySearchOpen === item.key && (
                    <div className="mt-2 rounded-xl border-2 border-[var(--accent)] bg-[var(--bg)] px-4 py-3">
                      <p className="text-base leading-relaxed">{item.detail}</p>
                      <p className="mt-2 text-lg">Amount of {item.name}: {grocerySearchQty} — {money(grocerySearchQty * item.priceCents)}</p>
                      <div className="mt-2 flex gap-3">
                        <button type="button" aria-label={`One fewer — decrease amount of ${item.name}`}
                          onClick={() => { const n = Math.max(1, grocerySearchQty - 1); setGrocerySearchQty(n); say(`Quantity: ${n} of the ${item.name}. That comes to ${money(n * item.priceCents)}.`); }}
                          className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">− One fewer</button>
                        <button type="button" aria-label={`One more — increase amount of ${item.name}`}
                          onClick={() => { const n = Math.min(6, grocerySearchQty + 1); setGrocerySearchQty(n); say(n === grocerySearchQty ? `Quantity is already 6 — that's the most you can add at once.` : `Quantity: ${n} of the ${item.name}. That comes to ${money(n * item.priceCents)}.`); }}
                          className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">+ One more</button>
                      </div>
                      <button type="button" aria-label={`Add ${grocerySearchQty} of the ${item.name} to my shopping cart`}
                        onClick={() => void addGroceryItem(item, grocerySearchQty)}
                        className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
                        {addingKey === item.key ? "Adding…" : `Add ${grocerySearchQty} of the ${item.name} to my shopping cart — ${money(grocerySearchQty * item.priceCents)}`}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <button type="button" aria-label="Clear search results"
                onClick={() => { setGroceryResults(null); setGrocerySearchOpen(""); if (grocerySearchRef.current) grocerySearchRef.current.value = ""; say("Search cleared. Aisles are below, or search again."); }}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">
                Clear search
              </button>
            </div>
          )}
        </div>
      )}
      {isGrocery ? (
        stock.isPending ? null : currentGroceryItem && currentGroceryCategory ? (
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-base text-[var(--dim)]">
              Aisle {safeCatIndex + 1} of {groceryCategories.length}:{" "}
              {GROCERY_CATEGORY_LABELS[currentGroceryCategory] ?? currentGroceryCategory}
            </p>
            <div className="mt-2 flex gap-3">
              <button
                type="button"
                id="grocery-prev-aisle"
                aria-label="Previous aisle"
                onClick={groceryPrevCategory}
                className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
              >
                ← Previous aisle
              </button>
              <button
                type="button"
                id="grocery-next-aisle"
                aria-label="Next aisle"
                onClick={groceryNextCategory}
                className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
              >
                Next aisle →
              </button>
            </div>
            <p className="mt-4 text-base font-medium">Everything in this aisle — tap a product and the amount you want is right next to it, with Add to cart right there:</p>
            <div className="mt-2 space-y-2">
              {groceryItemsInCategory.map((item, idx) => (
                <div key={item.key}>
                <button type="button" aria-pressed={idx === safeItemIndex} aria-expanded={idx === safeItemIndex}
                  aria-label={`Open ${item.name}, ${money(item.priceCents)}, item ${idx + 1} of ${groceryItemsInCategory.length} in this aisle — amount and Add to cart right here`}
                  onClick={() => { setGroceryItemIndex(idx); setGroceryQty(1); say(groceryItemAnnouncement(currentGroceryCategory, safeCatIndex, item, idx, groceryItemsInCategory.length)); }}
                  className={`min-h-12 w-full rounded-xl border px-4 py-3 text-left text-lg ${idx === safeItemIndex ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  {item.name} — {money(item.priceCents)}
                </button>
                {idx === safeItemIndex && (
                  <div className="mt-2 rounded-xl border-2 border-[var(--accent)] bg-[var(--bg)] px-4 py-3">
                    <p className="text-base leading-relaxed">{item.detail}</p>
                    <p className="mt-2 text-lg">Amount of {item.name}: {groceryQty} — {money(groceryQty * item.priceCents)}</p>
                    <div className="mt-2 flex gap-3">
                      <button type="button" aria-label={`One fewer — decrease amount of ${item.name}`}
                        onClick={() => groceryChangeQty(-1)}
                        className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">− One fewer</button>
                      <button type="button" aria-label={`One more — increase amount of ${item.name}`}
                        onClick={() => groceryChangeQty(1)}
                        className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium">+ One more</button>
                    </div>
                    <button type="button" aria-label={`Add ${groceryQty} of the ${item.name} to my shopping cart`}
                      onClick={() => void addGroceryItem(item)}
                      className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]">
                      {addingKey === item.key ? "Adding…" : `Add ${groceryQty} of the ${item.name} to my shopping cart — ${money(groceryQty * item.priceCents)}`}
                    </button>
                    <button type="button" aria-label={`Put ${groceryQty} of the ${item.name} in my gift basket to send to a player`}
                      onClick={() => void addGroceryToBasket(item)}
                      className="mt-2 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-lg font-medium">
                      Put {groceryQty} in basket — send to a player — {money(groceryQty * item.priceCents)}
                    </button>
                  </div>
                )}
                </div>
              ))}
            </div>
            <p className="mt-4 text-base text-[var(--dim)]">Amount and Add to cart are right next to the product you opened, up in the aisle list.</p>
          </div>
        ) : (
          <p className="mt-3 text-base">No foods are on the shelves right now — please try again in a moment.</p>
        )
      ) : (
        <ul className="mt-3 space-y-4">
          {visibleItems.map((item) => (
            <li key={item.key} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="text-lg font-medium">{item.name} — {item.priceCents === 0 ? "Free" : money(item.priceCents)}</p>
              <p className="mt-1 text-base leading-relaxed">{item.detail}</p>
              <button
                type="button"
                id={`place-open-${item.key}`}
                onClick={() => openItemDetail(item)}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              >
                Open the {item.name} — pick and add to cart
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectedItem && (
        <div
          ref={detailRef}
          tabIndex={-1}
          role="region"
          aria-label={`Details for ${selectedItem.name}`}
          className="mt-5 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4 outline-none"
        >
          <h3 className="font-display text-xl font-semibold">
            {selectedItem.name} — {selectedItem.priceCents === 0 ? "Free" : money(selectedItem.priceCents)}
          </h3>
          <p className="mt-1 text-base leading-relaxed">{selectedItem.detail}</p>
          {selectedItem.colors.length > 0 && (
            <>
              <p className="mt-2 text-base">Pick one:</p>
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={`Choice for ${selectedItem.name}`}>
                {selectedItem.colors.map((c) => {
                  const chosen = (chosenColors[selectedItem.key] ?? selectedItem.colors[0]!) === c;
                  return (
                    <label
                      key={c}
                      className="flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
                    >
                      <input
                        type="radio"
                        name={`place-detail-${selectedItem.key}`}
                        className="sr-only"
                        value={c}
                        checked={chosen}
                        onChange={() => setChosenColors((prev) => ({ ...prev, [selectedItem.key]: c }))}
                      />
                      {c}
                    </label>
                  );
                })}
              </div>
            </>
          )}
          {selectedItem.category === "furniture" && (
            <>
              <p className="mt-4 text-base font-medium">Where should it go in your home?</p>
              <p className="mt-1 text-base text-[var(--dim)]">
                Choose a room and spot. When you finish checkout, it is delivered there automatically —
                the game already knows which apartment or beach house is yours, so you never type a
                house number. You can move it later from your living room at home.
              </p>
              <div className="mt-2 space-y-2" role="radiogroup" aria-label={`Where the ${selectedItem.name} should go in my home`}>
                {FURNITURE_PLACEMENTS.map((placement) => (
                  <label
                    key={placement}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-2 text-base capitalize has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
                  >
                    <input
                      type="radio"
                      name="furniture-placement"
                      className="h-5 w-5 shrink-0"
                      value={placement}
                      checked={chosenPlacement === placement}
                      onChange={() => {
                        setChosenPlacement(placement);
                        say(`The ${selectedItem.name.toLowerCase()} will be delivered automatically to the ${placement} in your own home when you finish checkout.`);
                      }}
                    />
                    {placement}
                  </label>
                ))}
              </div>
            </>
          )}
          <button
            type="button"
            onClick={addSelectedToCart}
            className="mt-4 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
          >
            {selectedItem.category === "furniture"
              ? `Add the ${itemLabel(chosenColors[selectedItem.key] ?? selectedItem.colors[0] ?? "", selectedItem.name)} to my cart — deliver it to the ${chosenPlacement}`
              : `Add the ${itemLabel(chosenColors[selectedItem.key] ?? selectedItem.colors[0] ?? "", selectedItem.name)} to my shopping cart`}
          </button>
          <button
            type="button"
            onClick={() => void addSelectedPlaceToBasket()}
            aria-label={`Put the ${itemLabel(chosenColors[selectedItem.key] ?? selectedItem.colors[0] ?? "", selectedItem.name)} in my gift basket to send to a player`}
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-lg font-medium"
          >
            Put in basket — send it to a player
          </button>
          <button
            type="button"
            onClick={() => closeItemDetail(selectedItem.key)}
            className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-lg"
          >
            Back — keep browsing
          </button>
        </div>
      )}
      </>
      )}
    </section>
  );
}

function WardrobePanel({
  player,
  wardrobe,
  say,
  invalidate,
  onBack,
}: {
  player: Player;
  wardrobe: State["wardrobe"];
  say: (text: string, opts?: { assertive?: boolean; logOnly?: boolean }) => void;
  invalidate: () => void;
  onBack: () => void;
}) {
  const wear = useMutation({
    mutationFn: async (id: number) => await api.wearItem({ id }),
    onSuccess: async (result) => {
      await playShortStep(result.shoeSound);
      await delay(ANNOUNCE_GAP_MS);
      // The talking mirror between the bedroom and the materials
      // closet gives feedback every time you get dressed, judging
      // only the outfit you are actually wearing now.
      const v = askMirror(wornPieces(result.outfit), player.season, "home");
      const detail = v.detail;
      await playMirrorChime();
      await delay(ANNOUNCE_GAP_MS);
      const spoken = `The talking mirror looks at exactly what you are wearing: ${wornList(result.outfit).join(", ")}. ${v.headline} ${detail}`;
              say(`${result.narration} ${spoken}`, { assertive: true });
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const equip = useMutation({
    mutationFn: async (id: number) => await api.equipItem({ id }),
    onSuccess: async (result) => {
      if (!result.isClothing) {
        say(result.narration);
        return;
      }
      // Equipping clothing puts it on (one outfit everywhere), so
      // the mirror judges exactly what was just equipped — the same
      // outfit VoiceOver reads in the closet list.
      await playShortStep(result.shoeSound);
      await delay(ANNOUNCE_GAP_MS);
      const v = askMirror(wornPieces(result.outfit), player.season, "home");
      await playMirrorChime();
      await delay(ANNOUNCE_GAP_MS);
      const spoken = `The talking mirror looks at exactly what you are wearing: ${wornList(result.outfit).join(", ") || "nothing yet"}. ${v.headline} ${v.detail}`;
              say(`${result.narration} ${spoken}`, { assertive: true });
    },
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const [suppliesOpen, setSuppliesOpen] = useState(false);
  const putInBasket = useMutation({
    mutationFn: async (id: number) => await api.putInBasket({ itemId: id }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const takeOutOfBasket = useMutation({
    mutationFn: async (id: number) => await api.takeOutOfBasket({ itemId: id }),
    onSuccess: (result) => say(result.narration),
    onError: (error) => say(`That didn't work: ${error.message}`),
    onSettled: invalidate,
  });
  const clothing = wardrobe.filter((w) => ["top", "bottom", "dress", "shoes", "outerwear", "accessory" ].includes(w.category) && w.homePlace !== "gift-basket");
  const materials = wardrobe.filter((w) => !["furniture"].includes(w.category) && w.homePlace !== "gift-basket");
  const basketContents = wardrobe.filter((w) => w.homePlace === "gift-basket");
  const giftBasket = materials.find((w) => w.name.toLowerCase().includes("gift basket"));
  const equipped = wardrobe.filter((w) => w.equipped);
  const itemLabel = (item: State["wardrobe"][number]) =>
    `${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()}`;
  const renderItem = (item: State["wardrobe"][number], wearable: boolean) => (
    <li key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <span className="text-lg capitalize">
        {itemLabel(item)}
        <span className="block text-sm normal-case text-[var(--dim)]">
          {item.type}{item.equipped ? " · equipped" : ""}
        </span>
      </span>
      <div className="mt-2 flex flex-wrap gap-2">
        {wearable && (
          <button type="button" disabled={wear.isPending} onClick={() => wear.mutate(item.id)}
            aria-label={`Wear the ${itemLabel(item)}`}
            className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)]">
            Wear it
          </button>
        )}
        <button type="button" disabled={equip.isPending} onClick={() => equip.mutate(item.id)}
          aria-label={item.equipped ? `Unequip the ${itemLabel(item)}` : `Equip the ${itemLabel(item)} — you can equip more than one item`}
          className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
          {item.equipped ? "Unequip it" : "Equip it"}
        </button>
        {!item.name.toLowerCase().includes("gift basket") && (
          <button type="button" disabled={putInBasket.isPending} onClick={() => putInBasket.mutate(item.id)}
            aria-label={`Put the ${itemLabel(item)} in the gift basket`}
            className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
            Put in basket
          </button>
        )}
      </div>
    </li>
  );

  return (
    <section aria-labelledby="wardrobe-heading" className="mt-8">
      <h2 id="wardrobe-heading" className="font-display text-2xl font-semibold">
        Your closets
      </h2>
      <button
        type="button"
        onClick={onBack}
        className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium"
      >
        Back to your home
      </button>
      <p className="mt-3 text-base leading-relaxed">
        You're wearing: {[player.wornDress ?? player.wornTop, player.wornDress ? null : player.wornBottom, player.wornShoes, player.wornAccessories || null]
          .filter(Boolean)
          .join(", ")}
        . Put on shoes and your walking sound changes — heels click, sandals slap, comfy flats pad softly.
        {equipped.length > 0
          ? ` Equipped right now: ${equipped.map(itemLabel).join(", ")}.`
          : " Nothing equipped yet — equip whatever you need, more than one item at a time."}
      </p>

      <h3 className="font-display mt-7 text-xl font-semibold">Clothing closet</h3>
      <p className="mt-1 text-base text-[var(--dim)]">
        In your bedroom. Clothes, shoes, bows, sparkly bows, and brooches — wear them, and the talking mirror right after this closet gives you feedback on exactly what you put on.
      </p>
      {clothing.length === 0 ? (
        <p className="mt-3 text-base text-[var(--dim)]">
          Nothing here yet. Buy something at the clothing store and it will hang here, ready to wear.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">{clothing.map((item) => renderItem(item, true))}</ul>
      )}

      <HomeMirror player={player} say={say} />

      <h3 className="font-display mt-8 text-xl font-semibold">Linen closet — linen closet</h3>
      <p className="mt-1 text-base text-[var(--dim)]">
        Next to your bedroom, past the talking mirror. Open the linen closet to see everything
        in there: baskets, towels, blankets, tools, books, food, treats, and every useful thing
        you own. Grab a gift basket, then put anything you want to give someone in it — food,
        treats, clothing, cute things — with Put in basket on each thing. Send the filled basket
        from the Apartments tab.
      </p>
      <button
        type="button"
        aria-expanded={suppliesOpen}
        aria-label={suppliesOpen ? "Close linen closet" : "Open linen closet — see everything in there"}
        onClick={() => {
          setSuppliesOpen(!suppliesOpen);
          say(suppliesOpen
            ? "Linen closet closed."
            : `Linen closet open. ${materials.length === 0 ? "Nothing in here yet — gift baskets live in the basket aisle at Fresh and Go, grocery store." : `Inside: ${materials.map(itemLabel).join(", ")}.`}${giftBasket ? " Tap Grab gift basket, then Put in basket on anything you want to give." : ""}`);
        }}
        className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]"
      >
        {suppliesOpen ? "Close linen closet" : "Open linen closet"}
        <span className="block text-sm font-normal opacity-90">See everything in there, grab a gift basket, fill it with anything</span>
      </button>
      {suppliesOpen && (
        <>
          {giftBasket ? (
            <button
              type="button"
              disabled={equip.isPending}
              aria-label={`Grab gift basket — the ${itemLabel(giftBasket)}`}
              onClick={() => {
                if (!giftBasket.equipped) equip.mutate(giftBasket.id);
                say(`You grab the ${itemLabel(giftBasket)}. Now tap Put in basket on anything below — food, treats, clothing, anything at all — and it goes in the basket. When it is full of good things, send it from the Apartments tab.`);
              }}
              className="mt-3 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-left text-lg font-medium"
            >
              Grab gift basket
              <span className="block text-sm font-normal text-[var(--dim)]">
                {basketContents.length > 0
                  ? `In it now: ${basketContents.map(itemLabel).join(", ")}`
                  : "Empty right now — put anything in it"}
              </span>
            </button>
          ) : (
            <p className="mt-3 text-base">
              No gift basket in here yet. Gift baskets live in the basket aisle at Fresh and Go —
              grocery store. Buy one and it will be kept here, ready to grab and fill.
            </p>
          )}
          {basketContents.length > 0 && (
            <div className="mt-4">
              <h4 className="text-lg font-semibold">In your gift basket</h4>
              <ul className="mt-2 space-y-3">
                {basketContents.map((item) => (
                  <li key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                    <span className="text-lg capitalize">{itemLabel(item)}</span>
                    <div className="mt-2">
                      <button type="button" disabled={takeOutOfBasket.isPending}
                        onClick={() => takeOutOfBasket.mutate(item.id)}
                        aria-label={`Take the ${itemLabel(item)} out of the gift basket`}
                        className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                        Take out of basket
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {materials.length === 0 ? (
            <p className="mt-3 text-base text-[var(--dim)]">
              Nothing here yet. Useful things from Cozy Linens — linen shop, baskets from Fresh and
              Go — grocery store, and everything else you buy will be kept here.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">{materials.map((item) => renderItem(item, false))}</ul>
          )}
        </>
      )}
    </section>
  );
}
