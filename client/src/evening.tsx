import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import { playChime, playEat, playPageTurns, playPicked } from "./sounds";
type Say=(t:string,o?:{assertive?:boolean})=>void;
const btn="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]";
const btn2="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg";
const box="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4";
export const SUBJECTS=["gardening","ocean","science","history","literature","music","space","animals","cooking","art","geography","weather","inventions","sports","fashion","plants","human body","cars","movies","languages","holidays","famous people","baking","pets"];
export const ALL_SHOPS=["Fresh and Go — grocery store","Snowflake Café — café","the Pinewood Restaurant — restaurant","the bakery — Mexican-style bakery","the clothing store — clothing store","Supreme Reads — bookstore","Comfort Overall — furniture shop","Cozy Linens — linen shop","self care — self-care store","All Things Bath — bath shop","the pharmacy — pharmacy","the pet shop — pet shop","Bulk Supplies — bulk supplies store","the music shop — music shop","the shoe store — shoe store","the baby store — baby store","the fancy clothing store — fancy clothing store","the food court — food court","Sea Shop — sea creature shop","the phone shop — phone shop","the car shop — car shop","the Dusty Attic Antique Shop — antique shop","Second Chance Thrift Shop — thrift shop"];
const ORDER_ITEMS:Record<string,string[]>={default:["jar of pickles","loaf of bread","milk, one gallon"],cafe:["hot chocolate with whipped cream","bagel with cream cheese"],restaurant:["cheeseburger","french fries","Coke"],bakery:["conchas, a dozen","churros, six"],grocery:["jar of pickles","eggs, a dozen","bacon, one pack","chips, a big bag"]};
function itemsFor(shop:string){const s=shop.toLowerCase();if(s.includes("café")||s.includes("cafe"))return ORDER_ITEMS.cafe!;if(s.includes("restaurant"))return ORDER_ITEMS.restaurant!;if(s.includes("bakery"))return ORDER_ITEMS.bakery!;if(s.includes("fresh"))return ORDER_ITEMS.grocery!;return ORDER_ITEMS.default!;}

export function DeliveryApp({say,invalidate}:{say:Say;invalidate:()=>void}){
 const [shop,setShop]=useState(ALL_SHOPS[0]!); const [picked,setPicked]=useState<string[]>([]);
 const [shift,setShift]=useState(false); const [order,setOrder]=useState<null|{who:string;real:boolean;shop:string;items:string[];dest:string;pay:number}>(null);
 const [stage,setStage]=useState(0); const [found,setFound]=useState(0); const [drive,setDrive]=useState<"auto"|"manual"|null>(null); const [route,setRoute]=useState(0);
 const [earnings,setEarnings]=useState<{label:string;pay:number}[]>(()=>{try{return JSON.parse(localStorage.getItem("mc-delivery-earnings")||"[]");}catch{return[];}});
 const timer=useRef<number|undefined>(undefined);
 const newOrder=async()=>{const real=Math.random()<0.5;const sh=ALL_SHOPS[Math.floor(Math.random()*ALL_SHOPS.length)]!;const o={who:real?"Jess1018 (real player)":"Marta from Harbor Complex (store courier order)",real,shop:sh,items:itemsFor(sh),dest:real?"Apartment 3 at Harbor Complex":"House 7 in Marina Bay",pay:1800+Math.floor(Math.random()*2200)};setOrder(o);setStage(0);setFound(0);setRoute(0);setDrive(null);await playChime();say(`New delivery order! ${o.real?"Real player order.":"Store courier order."} ${o.who} ordered ${o.items.join(", ")} from ${o.shop}, deliver to ${o.dest}, pay $${(o.pay/100).toFixed(2)}. Accept or Decline below.`,{assertive:true});};
 useEffect(()=>{if(!shift)return;const t=window.setTimeout(()=>void newOrder(),2500);return()=>window.clearTimeout(t);},[shift]);
 const place=async()=>{const items=picked.length?picked:itemsFor(shop);try{const r=await api.eveningOrder({shop,items,priceCents:1200+items.length*400});say(r.narration+" If no delivery worker accepts within 30 seconds, a store courier still brings it to your mailbox by your front door.");invalidate();}catch(e){say(e instanceof Error?e.message:"Order failed.");}};
 const finish=async()=>{if(!order)return;try{const r=await api.eveningEarn({kind:"delivery",payCents:order.pay,detail:`Delivered to ${order.dest}. You walk to the door and mailbox, leave the order safely, confirm delivery, and the game thanks you: thank you for delivering!`});const next=[...earnings,{label:`${order.shop} to ${order.dest}`,pay:order.pay}];setEarnings(next);try{localStorage.setItem("mc-delivery-earnings",JSON.stringify(next));}catch{}say(r.narration);setOrder(null);setStage(0);invalidate();}catch(e){say(e instanceof Error?e.message:"Delivery pay failed.");}};
 const dirs=["Go north, walk","Go east, walk","Go northeast, walk","Go south, walk to the front door"];
 return <section className={box}><h3 className="font-display text-xl font-semibold">Delivery app — order food and groceries, or deliver</h3>
 <p className="mt-1 text-base">Like DoorDash, right in your Phone. Every shop in Marina Coast is here for ordering — and any shop added later will be here too. Order for yourself, or start a delivery shift and earn.</p>
 <label className="mt-3 block text-lg">Choose a shop to order from<select aria-label="Choose a shop to order from" className="mt-1 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-lg" value={shop} onChange={e=>{setShop(e.target.value);setPicked([]);say(`${e.target.value}. Pick items below, then Place order.`);}}>{ALL_SHOPS.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
 {itemsFor(shop).map(it=><button key={it} className={btn2+" mt-2"} aria-pressed={picked.includes(it)} onClick={()=>{setPicked(picked.includes(it)?picked.filter(x=>x!==it):[...picked,it]);say(`${it} ${picked.includes(it)?"removed from":"added to"} your order from ${shop}.`);}}>{picked.includes(it)?"✓ ":""}Order {it} from {shop}</button>)}
 <button className={btn+" mt-3"} onClick={()=>void place()}>Place order from {shop} — delivered to my mailbox by my front door</button>
 <p className="mt-2 text-base">Real-player delivery workers get your order first, labeled real player. If nobody accepts within 30 seconds, a store courier still brings it and leaves it in your mailbox by your front door.</p>
 {!shift?<button className={btn+" mt-3"} onClick={()=>{setShift(true);say("Delivery shift started. Orders will pop up here with a little notification sound. Real-player orders say real player.");}}>Start a delivery shift — earn money delivering</button>
 :<button className={btn2+" mt-3"} onClick={()=>{setShift(false);setOrder(null);say("Delivery shift ended.");}}>End delivery shift</button>}
 {shift&&!order&&<button className={btn2+" mt-2"} onClick={()=>void newOrder()}>Check for a new delivery order</button>}
 {order&&stage===0&&<div role="dialog" aria-label="New delivery order" className="mt-3 rounded-xl border-2 border-[var(--accent)] px-3 py-3"><p className="text-lg font-semibold">New delivery order {order.real?"— real player":"— store courier order"}</p><p className="mt-1 text-base">Job description: {order.who} ordered {order.items.join(", ")} from {order.shop}. Deliver to {order.dest}. Pay ${(order.pay/100).toFixed(2)}.</p>
 <button className={btn+" mt-2"} onClick={()=>{setStage(1);say(`Accepted. Go to ${order.shop} and find the items one by one. First: find ${order.items[0]}.`);}}>Accept delivery order — ${(order.pay/100).toFixed(2)}</button>
 <button className={btn2+" mt-2"} onClick={()=>{say("Declined. Another order will come.");setOrder(null);}}>Decline delivery order</button></div>}
 {order&&stage===1&&<div className="mt-3"><p className="text-lg">At {order.shop}, shopping for {order.who}. Find items one by one:</p>
 {order.items.map((it,i)=><button key={it} disabled={i!==found} className={btn2+" mt-2"} onClick={()=>{setFound(found+1);say(`Found ${it}, added to the cart for ${order.who}. ${found+1<order.items.length?`Next, find ${order.items[found+1]}.`:"That is everything. Checkout this named order below."}`);}}>{i<found?"✓ In cart: ":"Find "}{it}{i===found?" — tap when found":""}</button>)}
 {found>=order.items.length&&<button className={btn+" mt-3"} onClick={()=>{setStage(2);say(`Checkout complete for ${order.who}'s named order at ${order.shop}. Now choose how to drive to ${order.dest}: automatic or manual.`);}}>Checkout {order.who}'s named order</button>}</div>}
 {order&&stage===2&&<div className="mt-3"><p className="text-lg">Route to {order.dest}. Driving choice:</p>
 <button className={btn2+" mt-2"} onClick={()=>{setDrive("auto");setStage(3);say(`Automatic driving: the car drives by itself — north, east, northeast — and stops at ${order.dest}. Walk to the door and mailbox below.`);}}>Automatic driving — car drives by itself</button>
 <button className={btn2+" mt-2"} onClick={()=>{setDrive("manual");say(`Manual driving. Step 1: ${dirs[0]}.`);}}>Manual driving — I drive each direction</button>
 {drive==="manual"&&route<dirs.length&&<button className={btn+" mt-2"} onClick={()=>{const d=dirs[route]!;setRoute(route+1);say(`${d}. ${route+1<dirs.length?`Next: ${dirs[route+1]}.`:`You arrive at ${order.dest}. Walk to the door and mailbox below.`}`);if(route+1>=dirs.length)setStage(3);}}>{dirs[route]}</button>}</div>}
 {order&&stage===3&&<button className={btn+" mt-3"} onClick={()=>void finish()}>Walk to the door and mailbox at {order.dest} — leave order and confirm delivery</button>}
 <div className="mt-4"><h4 className="text-lg font-semibold">Delivery earnings</h4>{earnings.length===0?<p className="text-base">No deliveries yet this phone. Finish a delivery and each pay amount is listed here.</p>:<><ul className="mt-1 space-y-1">{earnings.map((e,i)=><li key={i} className="text-base">{e.label} — ${(e.pay/100).toFixed(2)}</li>)}</ul><p className="mt-1 text-lg font-semibold">Total delivery earnings: ${(earnings.reduce((a,e)=>a+e.pay,0)/100).toFixed(2)}</p></>}</div>
 </section>;
}

export function JobsApp({say,invalidate,children}:{say:Say;invalidate:()=>void;children:ReactNode}){
 const [hosp,setHosp]=useState(false);const [bakery,setBakery]=useState(false);
 return <section className={box}><h3 className="font-display text-xl font-semibold">Jobs app — all jobs in your Phone</h3>
 <p className="mt-1 text-base">Jobs moved into your Phone as the Jobs app. Apply, then Clock in. New: hospital supply manager — watch supplies running low and place the order.</p>
 {children}
 <button className={btn2+" mt-3"} onClick={async()=>{try{const r=await api.applyForJob({jobId:"hospital-supply-manager"});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Could not apply.");}}}>Apply — Hospital supply manager</button>
 <button className={btn+" mt-2"} onClick={()=>{setHosp(true);say("Hospital supplies check: we're running low on Tylenol, bandages, and gloves. The order prompt is open below — place the order.");}}>Clock in — hospital supply manager, check supplies</button>
 {hosp&&<button className={btn+" mt-2"} onClick={async()=>{try{const r=await api.eveningEarn({kind:"hospital-supplies",payCents:8000,detail:"Order placed for Tylenol, bandages, and gloves. Delivery arrives, shelves restocked, nothing runs out."});say(r.narration);setHosp(false);invalidate();}catch(e){say(e instanceof Error?e.message:"Order failed.");}}}>Place hospital supplies order — Tylenol, bandages, gloves</button>}
 <button className={btn+" mt-3"} onClick={()=>{setBakery(true);say("Bakery supplies are running low: flour, sugar, and butter. The bakery order tab is open below.");}}>Bakery low stock — open the order tab</button>
 {bakery&&<button className={btn+" mt-2"} onClick={async()=>{try{const r=await api.eveningEarn({kind:"bakery-restock",payCents:3000,detail:"Bakery order placed automatically for exactly what was missing: flour, sugar, and butter, delivered to the back room."});say(r.narration);setBakery(false);invalidate();}catch(e){say(e instanceof Error?e.message:"Order failed.");}}}>Order missing bakery supplies automatically</button>}
 </section>;
}

export function LibraryLearn({say,invalidate,wardrobe}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;category:string}[]}){
 const [open,setOpen]=useState(false);const [shelf,setShelf]=useState(false);
 const read=async(topic:string,source:"library"|"book")=>{await playPageTurns();try{const r=await api.readBook({topic,source});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Reading failed.");}};
 const owned=wardrobe.filter(w=>w.category==="book");
 return <section className={box}><h3 className="font-display text-xl font-semibold">Learn about — endless real facts</h3>
 <p className="mt-1 text-base">Tap Learn about, pick a subject, and hear a real fact. Your intelligence in that subject grows every time, endlessly. Library facts are different from bought-book facts.</p>
 <button className={btn+" mt-2"} aria-expanded={open} onClick={()=>{setOpen(!open);say(open?"Learn about closed.":"Learn about open: all subjects are below. Tap one and a fact is read to you.");}}>Learn about — all subjects</button>
 {open&&SUBJECTS.map(t=><button key={t} className={btn2+" mt-2"} onClick={()=>void read(t,"library")}>Learn about {t} — library fact</button>)}
 <button className={btn+" mt-3"} aria-expanded={shelf} onClick={()=>{setShelf(!shelf);say(shelf?"Bookshelf closed.":owned.length?`Your bookshelf: ${owned.map(b=>b.name).join(", ")}. Read about buttons are below.`:"Your bookshelf is empty. Buy books at Supreme Reads — bookstore and they go on your bookshelf.");}}>Bookshelf — Read about my books</button>
 {shelf&&SUBJECTS.map(t=><button key={t} className={btn2+" mt-2"} onClick={()=>void read(t,"book")}>Read about {t} — from my bought book</button>)}
 </section>;
}

export function KitchenHome({say,invalidate,wardrobe,children}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;homePlace:string;category:string;color?:string}[];children:{id:number;name:string}[]}){
 const [room,setRoom]=useState("");const [selected,setSelected]=useState<number[]>([]);const [bowl,setBowl]=useState<string[]>([]);const [plate,setPlate]=useState<string[]>([]);
 const fridge=wardrobe.filter(w=>["fridge","pantry","freezer","cabinets"].includes(w.homePlace));
 const counter=wardrobe.filter(w=>w.homePlace==="counter");const table=wardrobe.filter(w=>w.homePlace==="table");
 const eat=async(name:string,crunch:boolean)=>{for(let n=0;n<8;n++){say(`Bite ${n+1} of 8 of ${name}.`);await playPicked(crunch?"eat-4":"eat-14");}say(`Finished ${name}. Throw trash away if you need to clean your spot.`);};
 const move=async(id:number,place:"counter"|"table",label:string)=>{try{const r=await api.placeHomeItem({id,place});say(r.narration+" "+label);invalidate();}catch(e){say(e instanceof Error?e.message:"Move failed.");}};
 return <section className={box}><h3 className="font-display text-xl font-semibold">Your kitchen — right next to the front door</h3>
 <p className="mt-1 text-base">The whole kitchen is together by the front door: pantry, stove, fridge, toaster, microwave, and coffee machine. Room options only appear after you walk to that room.</p>
 <button className={btn+" mt-2"} onClick={()=>{setRoom("kitchen");say("You walk to the kitchen, right next to the front door. Kitchen options are open: Walk to fridge, Walk to pantry, stove with pan and pot ready, toaster, microwave, coffee machine, mixing bowls, and your table.");}}>Walk to kitchen</button>
 {room==="kitchen"&&<><button className={btn2+" mt-2"} onClick={()=>{setRoom("fridge");say(`You walk to the fridge. Inside and in the pantry: ${fridge.length?fridge.map(f=>f.name).join(", "):"nothing yet — order groceries in the Phone delivery app or shop at Fresh and Go"}. Select items, then Put on counter.`);}}>Walk to fridge</button>
 <button className={btn2+" mt-2"} onClick={()=>say("Stove: pan and pot are already on the stove, no equipping. Cook bacon, cook egg, and recipe steps are in the kitchen below.")}>Walk to stove — pan and pot ready</button>
 <button className={btn2+" mt-2"} onClick={()=>say("Toaster, microwave, and coffee machine are here in the kitchen, ready to use below.")}>Walk to toaster, microwave, and coffee machine</button></>}
 {room==="fridge"&&<>{fridge.map(f=><button key={f.id} className={btn2+" mt-2"} aria-pressed={selected.includes(f.id)} onClick={()=>{setSelected(selected.includes(f.id)?selected.filter(x=>x!==f.id):[...selected,f.id]);say(`${f.name} ${selected.includes(f.id)?"unselected":"selected"}.`);}}>{selected.includes(f.id)?"✓ Selected: ":"Select "}{f.name} from the {f.homePlace}</button>)}
 {selected.length>0&&<button className={btn+" mt-2"} onClick={async()=>{for(const id of selected)await api.placeHomeItem({id,place:"counter"});say("Put on counter: your selected items are on the counter, each with its own Cook or Eat options below. Remaining ingredients keep their options.");setSelected([]);invalidate();}}>Put on counter — selected items</button>}</>}
 <h4 className="mt-4 text-lg font-semibold">On the counter</h4>
 {counter.length===0&&<p className="text-base">Counter is empty. Walk to fridge, select eggs and bacon, Put on counter.</p>}
 {counter.map(f=>{const n=f.name.toLowerCase();const snack=/chip|cookie|donut|doughnut|cracker|candy|granola|fruit/.test(n);const can=/can|pineapple|fruit cocktail/.test(n);return <div key={f.id} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-3"><p className="text-lg">{f.name} — on the counter</p>
 {/bacon/.test(n)&&<button className={btn+" mt-2"} onClick={async()=>{await playPicked("eat-8");say("Cook bacon: bacon sizzles in the pan, curling and crisping. Bacon is ready! Take it off and put it on a plate below.");setPlate([...plate,"bacon"]);}}>Cook bacon</button>}
 {/egg/.test(n)&&<button className={btn+" mt-2"} onClick={async()=>{await playPicked("eat-8");say("Cook egg: egg sizzles in the pan until the white is set and the yolk is just how you like it. Egg is ready — put it on a plate.");setPlate([...plate,"egg"]);}}>Cook egg</button>}
 {snack&&<button className={btn+" mt-2"} onClick={()=>void eat(f.name,/chip|cracker/.test(n))}>Eat {f.name} — snack, eat it directly</button>}
 {can&&<><button className={btn+" mt-2"} onClick={async()=>{await playPicked("eat-13");say(`Open can: the can opener turns, the lid pops. You can eat ${f.name} right out of the can, or pour it into the mixing bowl.`);}}>Open can — {f.name}</button>
 <button className={btn2+" mt-2"} onClick={()=>void eat(f.name,false)}>Eat {f.name} out of the can</button>
 <button className={btn2+" mt-2"} onClick={()=>{setBowl([...bowl,f.name]);say(`Poured ${f.name} into the mixing bowl. Add more, then Stir or Mix.`);}}>Pour {f.name} into the mixing bowl</button></>}
 <button className={btn2+" mt-2"} onClick={()=>void move(f.id,"table",`${f.name} is on your table. Eat it there below.`)}>Place {f.name} on table</button>
 {children.map(c=><button key={c.id} className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.serveChild({childId:c.id,food:f.name});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Serve failed.");}}}>Serve {f.name} to {c.name}</button>)}
 </div>;})}
 {plate.length>0&&<div className="mt-3"><p className="text-lg">On your plate: {plate.join(", ")}.</p><button className={btn+" mt-2"} onClick={()=>void eat(plate.join(" and "),true)}>Eat from my plate — eight bites</button>
 {children.map(c=><button key={c.id} className={btn2+" mt-2"} onClick={async()=>{const r=await api.serveChild({childId:c.id,food:plate.join(" and ")});say(r.narration);setPlate([]);invalidate();}}>Serve plate to {c.name}</button>)}</div>}
 <h4 className="mt-4 text-lg font-semibold">Mixing bowl — anything mixable or baking</h4>
 <p className="text-base">{bowl.length?`In the mixing bowl: ${bowl.join(", ")}.`:"Mixing bowl is empty. Open a can on the counter and pour it in, or add baking ingredients."}</p>
 {bowl.length>0&&<button className={btn+" mt-2"} onClick={()=>{const made=bowl.some(b=>/fruit cocktail|pineapple/.test(b.toLowerCase()))?"fruit cocktail":"your creation";say(`Stir, stir, mix it all around. Oh — you made ${made}! Eat it below, or keep adding.`);setPlate([...plate,made]);setBowl([]);}}>Stir / Mix the mixing bowl</button>}
 <h4 className="mt-4 text-lg font-semibold">At your table</h4>
 {table.length===0?<p className="text-base">Nothing on the table. Place snacks on the table from the counter — chips and a granola bar, then Eat each one right there.</p>:<><p className="text-base">On table: {table.map(t=>t.name).join(", ")}.</p>{table.map(t=><button key={t.id} className={btn+" mt-2"} onClick={()=>void eat(t.name,/chip|cracker/.test(t.name.toLowerCase()))}>Eat {t.name} at the table</button>)}</>}
 {children.length>0&&<p className="mt-3 text-base">Family: {children.map(c=>c.name).join(", ")}. If a child is hungry you will hear it with their name — make food and tap Serve to that child.</p>}
 </section>;
}

export function LinenCloset({say,invalidate,wardrobe}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;homePlace:string;category:string;color?:string}[]}){
 const [cat,setCat]=useState("");
 const cats:[string,(w:{name:string;category:string})=>boolean][]=[["blankets",w=>/blanket|quilt|throw/.test(w.name.toLowerCase())],["sheets and linens",w=>/sheet|curtain|towel|pillow|rug|scarf|linen/.test(w.name.toLowerCase())],["shoes",w=>w.category==="shoes"],["materials",w=>true]];
 const items=wardrobe.filter(w=>w.homePlace==="linen-closet"||w.homePlace==="closet"||w.homePlace==="");
 return <section className={box}><h3 className="font-display text-xl font-semibold">Linen closet — blankets, shoes, linens and materials</h3>
 <p className="mt-1 text-base">Your supplies closet is now your linen closet, with labeled categories. Tap a category to hear just those things. Move options live in each item's popup, so they never get in the way.</p>
 {cats.map(([label,test])=><div key={label}><button className={btn2+" mt-2"} aria-expanded={cat===label} onClick={()=>{setCat(cat===label?"":label);const list=items.filter(test);say(cat===label?`${label} closed.`:`${label}: ${list.length?list.map(w=>`${w.color?w.color+" ":""}${w.name}`).join(", "):"nothing here yet"}.`);}}>{label} — linen closet category</button>
 {cat===label&&items.filter(test).map(w=><details key={w.id} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-2"><summary className="min-h-11 cursor-pointer text-lg">{w.color?`${w.color} `:""}{w.name}</summary>
 <button className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:w.id,place:"linen-closet"});say(r.narration);invalidate();}}>Move {w.name} to linen closet</button>
 <button className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:w.id,place:"bedroom"});say(r.narration);invalidate();}}>Move {w.name} to bedroom / on my bed</button>
 <button className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:w.id,place:"bathroom"});say(r.narration);invalidate();}}>Move {w.name} to bathroom</button></details>)}</div>)}
 </section>;
}

export function GaragePanel({say,invalidate,wardrobe}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;homePlace:string;category:string;color?:string;placement?:string|null}[]}){
 const items=wardrobe.filter(w=>w.homePlace==="garage"||w.category==="furniture");
 const spots=["living room, against the wall","living room, by the window","bedroom, beside the bed","bedroom, at the foot of the bed","kitchen, in the corner","living room, in the corner"];
 return <section className={box}><h3 className="font-display text-xl font-semibold">Garage — furniture waiting to be placed</h3>
 <p className="mt-1 text-base">Furniture you buy waits in your garage, labeled by color and item — like blue sofa. Tap Place and choose wherever you want it.</p>
 {items.length===0?<p className="text-base">Garage is empty. Buy furniture at Comfort Overall — furniture shop; stock rotates about every two minutes, pick your color in the popup, then Buy or Add to cart.</p>:items.map(w=><details key={w.id} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-2"><summary className="min-h-11 cursor-pointer text-lg">{w.color?`${w.color} `:""}{w.name}{w.placement?` — ${w.placement}`:""}</summary>
 {spots.map(spot=><button key={spot} className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.placeFurniture({id:w.id,placement:spot as never});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Place failed.");}}}>Place {w.color?`${w.color} `:""}{w.name} — {spot}</button>)}</details>)}
 </section>;
}
export function RotatingNote({place}:{place:string}){
 const [tick,setTick]=useState(0);
 useEffect(()=>{const t=window.setInterval(()=>setTick(x=>x+1),110000);return()=>window.clearInterval(t);},[]);
 if(place!=="furniture"&&place!=="oddsends")return null;
 return <p className="mt-3 text-base">{place==="furniture"?"Fresh furniture rotates in about every two minutes — tap an item, pick your color from many colors in its popup, then Buy or Add to cart. After checkout it waits in your garage labeled by color and item.":`Cozy Linens stock rotates every minute and a half to two minutes (rotation ${tick+1}) — throw blankets, scarves, rugs, sheet sets, pillows, curtains, towels, and quilts, all extremely descriptive. Sheets and blankets go to your room or bed, towels to your bathroom; move anything from its popup.`}</p>;
}
