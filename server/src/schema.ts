// Marina Coast game state.
//
// One singleton player row (id = 1), the player's wardrobe of owned clothing,
// and the clothing store's shopping-cart rows. Cart rows carry a checkout
// status: cart -> counter -> scanned -> paid -> bagged. When checkout
// finishes, bagged rows move into the wardrobe and the cart rows are deleted.
//
// On move-in the player is randomly assigned a basic or luxury apartment
// (basic on floors 1-2, luxury on floors 3-4) and the first month is free.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const player = sqliteTable("player", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  bodyType: text("body_type").notNull(),
  season: text("season", { enum: ["winter", "spring", "summer", "fall"] })
    .notNull()
    .default("winter"),
  // Every player starts with $3000 (300000 cents).
  moneyCents: integer("money_cents").notNull().default(300000),
  hunger: integer("hunger").notNull().default(80),
  energy: integer("energy").notNull().default(90),
  hygiene: integer("hygiene").notNull().default(85),
  temperatureF: integer("temperature_f").notNull().default(70),
  // What the player is wearing, stored as friendly descriptions.
  wornTop: text("worn_top"),
  wornBottom: text("worn_bottom"),
  wornDress: text("worn_dress"),
  wornShoes: text("worn_shoes").notNull().default("white comfy flats"),
  // Walking-sound family derived from the worn shoes: sneakers | heels | sandals.
  shoeSound: text("shoe_sound").notNull().default("sneakers"),
  // Apartment assigned randomly on move-in.
  apartmentTier: text("apartment_tier", { enum: ["basic", "luxury"] })
    .notNull()
    .default("basic"),
  apartmentBedrooms: integer("apartment_bedrooms").notNull().default(1),
  apartmentBathrooms: integer("apartment_bathrooms").notNull().default(1),
  apartmentFloor: integer("apartment_floor").notNull().default(1),
  apartmentSqft: integer("apartment_sqft").notNull().default(850),
  rentCents: integer("rent_cents").notNull().default(80000),
  // 1 = first month free is still active for this player.
  firstMonthFree: integer("first_month_free").notNull().default(1),
  petFriendly: integer("pet_friendly").notNull().default(0),
  hasAquarium: integer("has_aquarium").notNull().default(0),
  // 1 = this player is the game's creator. Set only on the already
  // registered creator save; there is no in-game way to claim it.
  // In game the creator username shows a Creator badge.
  isCreator: integer("is_creator").notNull().default(0),
  // Life systems (Selena's original plan): the job the player currently
  // holds (a job id like "cashier"), how dirty the tile floors have
  // gotten from coming and going (0 = spotless, 100 = filthy), how
  // many outfits are waiting in the laundry basket, whether the $200
  // pet deposit has been paid, and a roommate's name when one moves in.
  currentJob: text("current_job"),
  floorDirtiness: integer("floor_dirtiness").notNull().default(30),
  dirtyClothes: integer("dirty_clothes").notNull().default(0),
  petDepositPaid: integer("pet_deposit_paid").notNull().default(0),
  roommateName: text("roommate_name"),
  // Quest progress counters: meals cooked at home, park visits.
  mealsCooked: integer("meals_cooked").notNull().default(0),
  parkVisits: integer("park_visits").notNull().default(0),
  // Knowledge, raised by reading books (and by cooking): one level
  // counter per subject. Facts actually learned live in learned_facts;
  // dishes invented at the stove live in discovered_recipes.
  knowHistory: integer("know_history").notNull().default(0),
  knowCooking: integer("know_cooking").notNull().default(0),
  knowScience: integer("know_science").notNull().default(0),
  knowMusic: integer("know_music").notNull().default(0),
  knowGardening: integer("know_gardening").notNull().default(0),
  // Marina Coast / Harbor Bay update: how the character looks, worn
  // bows and brooches, the starter aquarium breeding pairs grant,
  // beach-walking distance, and the Marina Bay beach house goal.
  lookDescription: text("look_description").notNull().default(""),
  // 0 = this player still needs the one-time look re-pick (Selena,
  // 2026-12-29: everyone chooses how their character looks again,
  // username and progress untouched). New characters are created
  // with 1; existing saves gain the column defaulting to 0.
  lookRepickDone: integer("look_repick_done").notNull().default(0),
  wornAccessories: text("worn_accessories").notNull().default(""),
  seaStarterGranted: integer("sea_starter_granted").notNull().default(0),
  beachSteps: integer("beach_steps").notNull().default(0),
  homeKind: text("home_kind", { enum: ["apartment", "house"] }).notNull().default("apartment"),
  houseNumber: integer("house_number"),
  houseBedrooms: integer("house_bedrooms").notNull().default(0),
  houseHasAquarium: integer("house_has_aquarium").notNull().default(0),
  houseHasPorch: integer("house_has_porch").notNull().default(1),
  // Job Center documents and Harbor Bank accounts/cards/loans.
  hasId: integer("has_id").notNull().default(0),
  hasDriversLicense: integer("has_drivers_license").notNull().default(0),
  hasDebitCard: integer("has_debit_card").notNull().default(0),
  hasCreditCard: integer("has_credit_card").notNull().default(0),
  debitBalanceCents: integer("debit_balance_cents").notNull().default(0),
  creditLimitCents: integer("credit_limit_cents").notNull().default(0),
  loanBalanceCents: integer("loan_balance_cents").notNull().default(0),
  houseWallColor: text("house_wall_color").notNull().default("soft sandy cream"),
  houseFlooring: text("house_flooring").notNull().default("warm pale wood"),
  // Big home batch (Selena, 2026-12-28): countertops remodel too,
  // bedrooms can be renamed/converted (JSON map roomKey -> {name,kind}),
  // and every home gets starter cookware once so nobody starts cooking
  // from scratch.
  houseCountertop: text("house_countertop").notNull().default("warm butcher block"),
  roomCustomizations: text("room_customizations").notNull().default("{}"),
  starterCookwareGranted: integer("starter_cookware_granted").notNull().default(0),
  // $100 inconvenience gift (Selena, 2026-12-29) for the database
  // lockout the night before: paid once to every player on load.
  inconvenienceGrantDone: integer("inconvenience_grant_done").notNull().default(0),
  // Private one-time account-restore grant flag (Creator approved,
  // 2026-12-30): set by the server only, never announced in game.
  privateRestoreGrantDone: integer("private_restore_grant_done").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const wardrobeItems = sqliteTable("wardrobe_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull(),
  category: text("category", {
    enum: ["top", "bottom", "dress", "shoes", "outerwear", "accessory", "instrument", "food", "book", "furniture", "phone", "car", "toy", "supply", "other", "service"],
  }).notNull(),
  color: text("color").notNull(),
  priceCents: integer("price_cents").notNull(),
  // 1 = equipped from the clothing or linen closet. More than one
  // item can be equipped at the same time.
  equipped: integer("equipped").notNull().default(0),
  // Furniture placement chosen by the player, e.g. "living room, by
  // the window". Null for non-furniture and for furniture bought
  // before placements existed (the player can place it at home).
  placement: text("placement"),
  // Where a thing lives at home: kitchen (groceries just brought home,
  // waiting to be put away), pantry, fridge, cabinets, counter,
  // garage (houses), or balcony-storage (apartments). Empty = closet.
  homePlace: text("home_place").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Family, integrated into the same city game (not a separate app):
// children the player has or adopts, who go to daycare and have
// playdates at the park.
export const children = sqliteTable("children", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  age: integer("age").notNull(),
  // v37 family expansion (additive, defaults keep old saves intact):
  // how the child looks, their ethnicity/background, which Adoption
  // Center child they were (so nobody is adopted twice), allowance
  // for ages 12+ (weekly amount + the child's own saved balance),
  // and where they are / who they are with, so a parent always knows.
  lookDescription: text("look_description").notNull().default(""),
  ethnicity: text("ethnicity").notNull().default(""),
  sourceId: text("source_id").notNull().default(""),
  allowanceCents: integer("allowance_cents").notNull().default(0),
  allowanceBalanceCents: integer("allowance_balance_cents").notNull().default(0),
  whereabouts: text("whereabouts").notNull().default("at home"),
  withWhom: text("with_whom").notNull().default(""),
  personality: text("personality").notNull().default(""),
  kidState: text("kid_state").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// A child (12+) asking a parent to buy something: the parent answers
// yes or no. Pending until answered; approved buys come out of the
// child's allowance balance first, then the parent's money.
export const childRequests = sqliteTable("child_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  childId: integer("child_id").notNull(),
  itemName: text("item_name").notNull(),
  priceCents: integer("price_cents").notNull(),
  kind: text("kind").notNull().default("buy"),
  detail: text("detail").notNull().default(""),
  placeKey: text("place_key").notNull().default(""),
  status: text("status", { enum: ["pending", "approved", "declined"] })
    .notNull()
    .default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Pets: cats, dogs, birds, fish, and turtles, allowed in pet-friendly
// apartments with a $200 deposit and $50 a month pet rent.
export const pets = sqliteTable("pets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["cat", "dog", "bird", "fish", "turtle", "bunny"] }).notNull(),
  name: text("name").notNull(),
  // Hospital pet area (Selena, 2026-12-28): a minor illness being
  // treated (sneezing and the like — never anything critical), when
  // the pet was last treated, and its shots schedule. The game tells
  // the player when shots are due; the veterinarian at the hospital
  // pet area gives them and treats minor illnesses.
  illness: text("illness"),
  lastTreatedAt: integer("last_treated_at", { mode: "timestamp_ms" }),
  lastShotsAt: integer("last_shots_at", { mode: "timestamp_ms" }),
  nextShotsAt: integer("next_shots_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Quests: each starter quest can be completed once; completions are
// saved here so progress survives updates.
export const completedQuests = sqliteTable("completed_quests", {
  questId: text("quest_id").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Facts learned from reading books, one row per fact, so the game
// never teaches the same fact twice and Your life can list them.
export const learnedFacts = sqliteTable("learned_facts", {
  id: text("id").primaryKey(),
  topic: text("topic").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Dishes discovered by mixing ingredients freely at the stove.
export const discoveredRecipes = sqliteTable("discovered_recipes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  ingredients: text("ingredients").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const cartItems = sqliteTable("cart_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull(),
  category: text("category", {
    enum: ["top", "bottom", "dress", "shoes", "outerwear", "accessory", "instrument", "food", "book", "furniture", "phone", "car", "toy", "supply", "other", "service"],
  }).notNull(),
  color: text("color").notNull(),
  priceCents: integer("price_cents").notNull(),
  section: text("section", { enum: ["women", "men", "kids", "music", "mall", "cafe", "restaurant", "bakery", "grocery", "furniture", "bookstore", "carshop", "antique", "thrift", "phone", "daycare", "library", "bank", "dmv", "hospital", "park", "cityhall", "leasing", "cuddly", "bulk", "seashop", "oddsends", "selfcare", "beach", "pier", "castingdock", "houses", "atm", "adoption", "bath", "pharmacy", "shoestore", "babystore", "fancystore", "foodcourt", "toystore"] }).notNull(),
  // "gift-basket" / "gift-basket-paid" are the Send a basket rows
  // (Selena, 2026-12-29): a separate basket in this player's OWN
  // save, never the shared database, so one player's cart and
  // basket can never mix with another player's. Paid basket rows
  // stay put until the gift actually sends, so a failed send can
  // be retried without paying twice.
  status: text("status", {
    enum: ["cart", "counter", "scanned", "paid", "bagged", "gift-basket", "gift-basket-paid"],
  })
    .notNull()
    .default("cart"),
  // For furniture: where in the player's own home it should be
  // delivered and put. The game knows which home is theirs, so no
  // house number is ever typed for delivery.
  placement: text("placement"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Bakery back-room supplies (flour, sugar, sprinkles, café supplies...).
// The bakery starts with a big stock of every supply; buying at
// Bulk Supplies — bulk supplies store restocks these rows automatically
// at checkout, and baking/prepping special orders uses them up.
export const bakerySupplies = sqliteTable("bakery_supplies", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  units: integer("units").notNull().default(0),
});

// Special orders taken at the bakery (a dozen cupcakes, ten pies, a
// wedding cake with a design and a message...). They sit in the order
// book as pending, get prepped in the back (ready), and are handed over
// when the customer arrives (delivered).
export const bakeryOrders = sqliteTable("bakery_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customerName: text("customer_name").notNull(),
  description: text("description").notNull(),
  priceCents: integer("price_cents").notNull(),
  status: text("status", { enum: ["pending", "ready", "delivered"] })
    .notNull()
    .default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Batches made with the bakery Prep popup: the player picks what to
// make (donuts, cookies...), types how many, follows the numbered
// steps, decorates, boxes them up, and chooses the display case or
// the back room for a next-day order. Saved so the display/back list
// survives updates.
export const bakeryPrepBatches = sqliteTable("bakery_prep_batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemName: text("item_name").notNull(),
  amount: integer("amount").notNull(),
  decoration: text("decoration").notNull(),
  destination: text("destination", { enum: ["display", "back"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Harbor Bay sea life: creatures caught in nets, bought at the Sea
// Shop, or bred in the home aquarium. Location says where each one
// is: the tank, the kitchen ready to cook, or the catch basket
// waiting for the player to choose tank, cook, or sell.
export const seaCreatures = sqliteTable("sea_creatures", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  species: text("species").notNull(),
  label: text("label").notNull(),
  rarity: text("rarity").notNull().default("common"),
  size: text("size").notNull().default("small"),
  location: text("location", { enum: ["tank", "kitchen", "catch", "sold", "cooked"] })
    .notNull()
    .default("catch"),
  source: text("source").notNull().default("caught"),
  sellPriceCents: integer("sell_price_cents").notNull().default(500),
  canTank: integer("can_tank").notNull().default(1),
  canCook: integer("can_cook").notNull().default(1),
  breedable: integer("breedable").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Shells and cool beach finds collected while walking the beach.
// Each has its own rarity and its own sell-or-keep choice; kept
// shells can be crafted into brooches, necklaces, and more.
export const shells = sqliteTable("shells", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  rarity: text("rarity").notNull().default("plain"),
  status: text("status", { enum: ["basket", "kept", "sold", "crafted"] })
    .notNull()
    .default("basket"),
  sellPriceCents: integer("sell_price_cents").notNull().default(100),
  craftedInto: text("crafted_into"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Casting nets: small, medium, and large. Up to 12 can be set out at
// once in any mix, at the pier or left at the Casting Dock. Nets
// never tear.
export const nets = sqliteTable("nets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  size: text("size", { enum: ["small", "medium", "large"] }).notNull(),
  location: text("location", { enum: ["owned", "pier", "dock"] })
    .notNull()
    .default("owned"),
  // 1 = equipped to the player. Buying a net equips it automatically,
  // so there is no closet step before using it at the pier or dock.
  equipped: integer("equipped").notNull().default(0),
  setAt: integer("set_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// The breeding journal: which pairs made which babies, kept forever.
export const breedingJournal = sqliteTable("breeding_journal", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  species: text("species").notNull(),
  label: text("label").notNull(),
  babies: integer("babies").notNull(),
  note: text("note").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Gift baskets filled for guests or sent to a friend by house number.
export const giftBasketSends = sqliteTable("gift_basket_sends", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  basketName: text("basket_name").notNull(),
  houseNumber: integer("house_number"),
  note: text("note").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Every Marina Bay house the player owns. Players can buy as many
// houses as they can afford outright or with a Harbor Bank loan;
// player.houseNumber is simply the one they currently live in.
export const ownedHouses = sqliteTable("owned_houses", {
  houseNumber: integer("house_number").primaryKey(),
  bedrooms: integer("bedrooms").notNull(),
  hasAquarium: integer("has_aquarium").notNull().default(0),
  hasPorch: integer("has_porch").notNull().default(1),
  priceCents: integer("price_cents").notNull(),
  loanCents: integer("loan_cents").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// --- People, phone, texts, calls, and voice chat (Selena, 2026-12-28) ---
// Everyone gets a Marina Coast 18 Pro phone automatically. Each device
// has its own phone profile: a public id other players see and use to
// add/text/call, and a device secret only that device knows (never
// returned to anyone), so nobody can pretend to be another player.
// Usernames are unique. Presence, mic on/off, and the Everyone /
// Friends only voice audience live here so other players can see them.
export const phoneProfiles = sqliteTable("phone_profiles", {
  publicId: text("public_id").primaryKey(),
  deviceSecret: text("device_secret").notNull().unique(),
  username: text("username").notNull(),
  usernameLower: text("username_lower").notNull().unique(),
  micOn: integer("mic_on").notNull().default(0),
  // Creator moderation (Selena, 2026-12-28): muted players cannot
  // talk (mic forced off, no Public Chat/texts/calls); kicked
  // players are off the social server entirely until Phoenix lets
  // them back in. Their town save is never touched.
  muted: integer("muted").notNull().default(0),
  kicked: integer("kicked").notNull().default(0),
  audience: text("audience", { enum: ["everyone", "friends"] }).notNull().default("everyone"),
  // Apartments directory + nearby + together (Selena, 2026-12-29):
  // where this player lives (synced from their own save), which area
  // they are in right now, and who they are together with.
  homeKind: text("home_kind").notNull().default("apartment"),
  homeLabel: text("home_label").notNull().default(""),
  homeDetail: text("home_detail").notNull().default(""),
  // Every home labeled correctly (Selena, 2026-12-29): a unique
  // Harbor Complex apartment number for every player (repaired if
  // missing/duplicated), plus the structured home facts the label
  // is built from, so no home ever reads unlabeled or doubled.
  apartmentNumber: integer("apartment_number"),
  houseNumber: integer("house_number"),
  houseBedrooms: integer("house_bedrooms").notNull().default(0),
  apartmentTier: text("apartment_tier").notNull().default("basic"),
  apartmentBedrooms: integer("apartment_bedrooms").notNull().default(1),
  apartmentFloor: integer("apartment_floor").notNull().default(1),
  area: text("area").notNull().default(""),
  areaLabel: text("area_label").notNull().default(""),
  areaAt: integer("area_at", { mode: "timestamp_ms" }),
  togetherWith: text("together_with").notNull().default(""),
  togetherName: text("together_name").notNull().default(""),
  childPresence: text("child_presence").notNull().default("[]"),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Friend requests from the People tab: Add sends one, it pops up on
// the other player's screen, and they accept or decline it.
export const friendRequests = sqliteTable("friend_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromPublicId: text("from_public_id").notNull(),
  toPublicId: text("to_public_id").notNull(),
  status: text("status", { enum: ["pending", "accepted", "declined"] }).notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  respondedAt: integer("responded_at", { mode: "timestamp_ms" }),
});

// Accepted friendships, stored once per pair (a < b).
export const friendships = sqliteTable("friendships", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  aPublicId: text("a_public_id").notNull(),
  bPublicId: text("b_public_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Text messages sent from the in-game phone.
export const textMessages = sqliteTable("text_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromPublicId: text("from_public_id").notNull(),
  toPublicId: text("to_public_id").notNull(),
  body: text("body").notNull(),
  replyToId: integer("reply_to_id"),
  replyToUsername: text("reply_to_username").notNull().default(""),
  replyToBody: text("reply_to_body").notNull().default(""),
  readAt: integer("read_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Phone calls from the in-game phone: ringing -> accepted -> ended,
// or declined / missed.
export const phoneCalls = sqliteTable("phone_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  callerPublicId: text("caller_public_id").notNull(),
  calleePublicId: text("callee_public_id").notNull(),
  status: text("status", { enum: ["ringing", "accepted", "declined", "ended", "missed"] }).notNull().default("ringing"),
  // Group calls (Selena, 2027-01-01): JSON [{id,status,invitedAt}] —
  // caller + callee + up to 4 added specific people.
  participants: text("participants").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  answeredAt: integer("answered_at", { mode: "timestamp_ms" }),
  endedAt: integer("ended_at", { mode: "timestamp_ms" }),
});

// WebRTC signaling for real voice: offers, answers, and ICE
// candidates exchanged between two players' phones. Room is "voice"
// for open voice chat, or "call:<id>" for a phone call. Rows are
// short-lived and cleaned up as they age out.
export const callSignals = sqliteTable("call_signals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  room: text("room").notNull(),
  fromPublicId: text("from_public_id").notNull(),
  toPublicId: text("to_public_id").notNull(),
  kind: text("kind", { enum: ["offer", "answer", "ice"] }).notNull(),
  payload: text("payload").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Public Chat (Selena, 2026-12-28): everyone is automatically in —
// no joining, no invites. Messages show the sender's username;
// notifications on/off is each player's own device setting.
export const publicChatMessages = sqliteTable("public_chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromPublicId: text("from_public_id").notNull(),
  username: text("username").notNull(),
  body: text("body").notNull(),
  replyToId: integer("reply_to_id"),
  replyToUsername: text("reply_to_username").notNull().default(""),
  replyToBody: text("reply_to_body").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Message reports (Selena, 2026-12-28): Reply/Report actions on every
// message; reports go to Phoenix, the Creator, only.
export const messageReports = sqliteTable("message_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reporterPublicId: text("reporter_public_id").notNull(),
  reporterUsername: text("reporter_username").notNull(),
  kind: text("kind", { enum: ["public", "text"] }).notNull(),
  messageId: integer("message_id").notNull(),
  reportedPublicId: text("reported_public_id").notNull(),
  reportedUsername: text("reported_username").notNull(),
  body: text("body").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Door visits (Selena, 2026-12-29): knock / ring the doorbell /
// invite over, from the Apartments tab under Harbor Complex. The
// resident answers Open door / Accept or Not now. Only Phoenix,
// Creator, can go inside any apartment or house.
export const doorVisits = sqliteTable("door_visits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromPublicId: text("from_public_id").notNull(),
  fromUsername: text("from_username").notNull(),
  toPublicId: text("to_public_id").notNull(),
  kind: text("kind", { enum: ["knock", "doorbell", "invite"] }).notNull(),
  status: text("status", { enum: ["pending", "opened", "declined"] }).notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  respondedAt: integer("responded_at", { mode: "timestamp_ms" }),
});

// Gifts sent to another player (Selena, 2026-12-29): a basket of
// goodies, a random basket, chocolate and a teddy bear, a decorative
// mug, another cute combo, or a customized gift basket. The gift
// waits by their front door until Collect gift puts everything
// inside it in their supplies closet. Contents are a JSON list.
export const playerGifts = sqliteTable("player_gifts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromPublicId: text("from_public_id").notNull(),
  fromUsername: text("from_username").notNull(),
  toPublicId: text("to_public_id").notNull(),
  title: text("title").notNull(),
  contents: text("contents").notNull().default("[]"),
  status: text("status", { enum: ["waiting", "collected"] }).notNull().default("waiting"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  collectedAt: integer("collected_at", { mode: "timestamp_ms" }),
});

// Real phone notifications (Selena, 2026-12-29): Web Push
// subscriptions for players who added Marina Coast to their home
// screen and turned notifications on, plus the server's own VAPID
// keys (kept here, in the shared save — never in code or git).
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  publicId: text("public_id").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const serverKeys = sqliteTable("server_keys", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Public tank (Selena, 2026-12-31): ONE shared tank on the Map —
// everyone puts sea catches in, anyone takes creatures out to cook.
// Lives in the shared database; home tanks are gone.
export const publicTank = sqliteTable("public_tank", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  species: text("species").notNull(),
  label: text("label").notNull(),
  rarity: text("rarity").notNull().default("common"),
  size: text("size").notNull().default("small"),
  sellPriceCents: integer("sell_price_cents").notNull().default(500),
  canCook: integer("can_cook").notNull().default(1),
  fromUsername: text("from_username").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
