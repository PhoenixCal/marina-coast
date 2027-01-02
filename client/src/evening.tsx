import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import { playChime, playEat, playFoodBite, playPageTurns, playPicked } from "./sounds";
import { RECIPES, RECIPE_SECTIONS, type Recipe } from "./recipes";
type Say=(t:string,o?:{assertive?:boolean})=>void;
const btn="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]";
const btn2="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg";
const box="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4";
export const SUBJECTS=["gardening","ocean","science","history","literature","music","space","animals","cooking","art","geography","weather","inventions","sports","fashion","plants","human body","cars","movies","languages","holidays","famous people","baking","pets"];
export const DELIVERY_SHOPS:{key:string;label:string}[]=[
 {key:"grocery",label:"Fresh and Go — grocery store"},{key:"cafe",label:"Snowflake Café — café"},
 {key:"restaurant",label:"the Pinewood Restaurant — restaurant"},{key:"bakery",label:"the bakery — Mexican-style bakery"},
 {key:"store",label:"the clothing store — clothing store"},{key:"bookstore",label:"Supreme Reads — bookstore"},
 {key:"furniture",label:"Comfort Overall — furniture shop"},{key:"oddsends",label:"Cozy Linens — linen shop"},
 {key:"selfcare",label:"self care — self-care store"},{key:"bath",label:"All Things Bath — bath shop"},
 {key:"pharmacy",label:"the pharmacy — pharmacy"},{key:"cuddly",label:"the pet shop — pet shop"},
 {key:"bulk",label:"Bulk Supplies — bulk supplies store"},{key:"music",label:"the music shop — music shop"},
 {key:"shoestore",label:"the shoe store — shoe store"},{key:"babystore",label:"the baby store — baby store"},
 {key:"fancystore",label:"the fancy clothing store — fancy clothing store"},{key:"foodcourt",label:"the food court — food court"},
 {key:"seashop",label:"Sea Shop — sea creature shop"},{key:"phone",label:"the phone shop — phone shop"},
 {key:"carshop",label:"the car shop — car shop"},{key:"antique",label:"the Dusty Attic Antique Shop — antique shop"},
 {key:"thrift",label:"Second Chance Thrift Shop — thrift shop"},{key:"toystore",label:"Wonder Toys — toy store"}];
export const ALL_SHOPS=DELIVERY_SHOPS.map(s=>s.label);
type CatalogItem={key:string;name:string;type:string;category:string;priceCents:number;colors:string[];detail:string};
const money=(c:number)=>`$${(c/100).toFixed(2)}`;
function autoPutAwayOn():boolean{try{const raw=window.localStorage.getItem("frost-springs-sound-settings");if(!raw)return true;const p=JSON.parse(raw) as {autoPutAway?:unknown};return typeof p.autoPutAway==="boolean"?p.autoPutAway:true;}catch{return true;}}

export function DeliveryApp({say,invalidate}:{say:Say;invalidate:()=>void}){
 const [shopKey,setShopKey]=useState("grocery");
 const shop=DELIVERY_SHOPS.find(s=>s.key===shopKey)??DELIVERY_SHOPS[0]!;
 const [catalog,setCatalog]=useState<CatalogItem[]>([]); const [loading,setLoading]=useState(false);
 const [openKey,setOpenKey]=useState(""); const [qty,setQty]=useState(1); const [color,setColor]=useState("");
 const [cart,setCart]=useState<{item:CatalogItem;qty:number;color:string}[]>([]);
 const [shift,setShift]=useState(false); const [order,setOrder]=useState<null|{who:string;real:boolean;shop:string;items:string[];dest:string;pay:number}>(null);
 const [stage,setStage]=useState(0); const [found,setFound]=useState(0); const [drive,setDrive]=useState<"auto"|"manual"|null>(null); const [route,setRoute]=useState(0);
 const [earnings,setEarnings]=useState<{label:string;pay:number}[]>(()=>{try{return JSON.parse(localStorage.getItem("mc-delivery-earnings")||"[]");}catch{return[];}});
 const loadCatalog=async(key:string,label:string)=>{
   setLoading(true); setOpenKey(""); setCart([]);
   try{const r=await api.getDeliveryCatalog({shop:key as never}); setCatalog(r.items as CatalogItem[]);
     say(`${label}. Real catalog: ${r.items.length} items, same items and prices as in the shop. Tap an item to open it — amount and Add to order are right next to the product.`);
   }catch(e){setCatalog([]); say(e instanceof Error?e.message:"Catalog failed to load.");}
   setLoading(false);
 };
 useEffect(()=>{void loadCatalog("grocery","Fresh and Go — grocery store");},[]);
 const total=cart.reduce((a,c)=>a+c.item.priceCents*c.qty,0);
 const addToOrder=(item:CatalogItem)=>{
   setCart(prev=>{const i=prev.findIndex(c=>c.item.name===item.name&&c.color===color);
     if(i>=0){const next=[...prev];next[i]={...next[i]!,qty:Math.min(12,next[i]!.qty+qty)};return next;}
     return [...prev,{item,qty,color}];});
   say(`Added ${qty} × ${color?color+" ":""}${item.name} to your order from ${shop.label}. Order total so far ${money(total+item.priceCents*qty)}. Keep picking, or Checkout and pay below.`);
 };
 const place=async()=>{
   if(cart.length===0){say("Your order is empty. Tap an item in the real catalog, choose how many right next to it, and Add to order.");return;}
   try{const r=await api.eveningOrder({shop:shopKey as never,shopLabel:shop.label,items:cart.map(c=>({name:c.item.name,qty:c.qty,color:c.color})),autoPutAway:autoPutAwayOn()});
     say(r.narration); setCart([]); invalidate();
   }catch(e){say(e instanceof Error?e.message:"Order failed.");}
 };
 const newOrder=async()=>{
   const target=DELIVERY_SHOPS[Math.floor(Math.random()*DELIVERY_SHOPS.length)]!;
   let items:string[]=[];
   try{const r=await api.getDeliveryCatalog({shop:target.key as never});
     const pool=[...(r.items as CatalogItem[])].sort(()=>Math.random()-0.5);
     items=pool.slice(0,2+Math.floor(Math.random()*3)).map(i=>i.name);
   }catch{items=[];}
   if(items.length===0){say("No delivery order right now. Check again in a moment.");return;}
   const real=Math.random()<0.5;
   const o={who:real?"Jess1018 (real player)":"Marta from Harbor Complex (store courier order)",real,shop:target.label,items,dest:real?"Apartment 3 at Harbor Complex":"House 7 in Marina Bay",pay:1800+Math.floor(Math.random()*2200)};
   setOrder(o);setStage(0);setFound(0);setRoute(0);setDrive(null);await playChime();
   say(`New delivery order! ${o.real?"Real player order.":"Store courier order."} ${o.who} ordered ${o.items.join(", ")} from ${o.shop}, deliver to ${o.dest}, pay ${money(o.pay)}. Accept or Decline below.`,{assertive:true});
 };
 useEffect(()=>{if(!shift)return;const t=window.setTimeout(()=>void newOrder(),2500);return()=>window.clearTimeout(t);},[shift]);
 const finish=async()=>{if(!order)return;try{const r=await api.eveningEarn({kind:"delivery",payCents:order.pay,detail:`Delivered to ${order.dest}. You walk to the door and mailbox — the mailbox is for drop-offs like this, delivering for someone else — leave the order safely, confirm delivery, and the game thanks you: thank you for delivering!`});const next=[...earnings,{label:`${order.shop} to ${order.dest}`,pay:order.pay}];setEarnings(next);try{localStorage.setItem("mc-delivery-earnings",JSON.stringify(next));}catch{}say(r.narration);setOrder(null);setStage(0);invalidate();}catch(e){say(e instanceof Error?e.message:"Delivery pay failed.");}};
 const dirs=["Go north, walk","Go east, walk","Go northeast, walk","Go south, walk to the front door"];
 return <section className={box}><h3 className="font-display text-xl font-semibold">Delivery app — order food and groceries, or deliver</h3>
 <p className="mt-1 text-base">Like DoorDash, right in your Phone. Every shop in Marina Coast is here with its real catalog — the same items and prices as in the shop — and any shop added later will be here too. An order for you is delivered to you and put away where it belongs: kitchen cabinets, pantry, fridge, or freezer. The mailbox by your front door is only for drop-offs when you are delivering for someone else.</p>
 <label className="mt-3 block text-lg">Choose a shop to order from<select aria-label="Choose a shop to order from" className="mt-1 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-lg" value={shopKey} onChange={e=>{setShopKey(e.target.value);const t=DELIVERY_SHOPS.find(s=>s.key===e.target.value);void loadCatalog(e.target.value,t?.label??e.target.value);}}>{DELIVERY_SHOPS.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
 {loading&&<p className="mt-2 text-base">Loading the real catalog from {shop.label}…</p>}
 {!loading&&<p className="mt-2 text-base">{shop.label} — {catalog.length} real items. Tap an item to open it; amount, color if it has colors, and Add to order are right next to the product.</p>}
 {catalog.map(item=><div key={item.key} className="mt-2">
   <button className={btn2} aria-expanded={openKey===item.key} aria-label={`Open ${item.name}, ${money(item.priceCents)} — amount and Add to order right here`} onClick={()=>{const opening=openKey!==item.key;setOpenKey(opening?item.key:"");setQty(1);setColor(item.colors[0]??"");say(opening?`${item.name}, ${money(item.priceCents)}. ${item.detail} Amount is 1 — One fewer and One more are right here, then Add to order.`:`${item.name} closed.`);}}>{item.name} — {money(item.priceCents)}</button>
   {openKey===item.key&&<div className="mt-1 rounded-xl border border-[var(--border)] px-3 py-3">
     <p className="text-base">{item.detail}</p>
     {item.colors.length>0&&<label className="mt-2 block text-base">Color or style<select aria-label={`Color or style for ${item.name}`} className="mt-1 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-lg" value={color} onChange={e=>{setColor(e.target.value);say(`${item.name} in ${e.target.value}.`);}}>{item.colors.map(c=><option key={c} value={c}>{c}</option>)}</select></label>}
     <p className="mt-2 text-lg">Amount of {item.name}: {qty} — {money(qty*item.priceCents)}</p>
     <button className={btn2+" mt-1"} aria-label={`One fewer ${item.name}`} onClick={()=>{const n=Math.max(1,qty-1);setQty(n);say(`Amount of ${item.name}: ${n}.`);}}>One fewer</button>
     <button className={btn2+" mt-1"} aria-label={`One more ${item.name}`} onClick={()=>{const n=Math.min(12,qty+1);setQty(n);say(`Amount of ${item.name}: ${n}.`);}}>One more</button>
     <button className={btn+" mt-2"} aria-label={`Add ${qty} of ${item.name} to my delivery order`} onClick={()=>addToOrder(item)}>Add {qty} × {item.name} to my order — {money(qty*item.priceCents)}</button>
   </div>}
 </div>)}
 <div className="mt-4 rounded-xl border border-[var(--border)] px-3 py-3">
   <h4 className="text-lg font-semibold">Your order from {shop.label}</h4>
   {cart.length===0?<p className="mt-1 text-base">Nothing yet. Add real items from the catalog above.</p>:
   <><ul className="mt-1 space-y-1">{cart.map((c,i)=><li key={i} className="text-base">{c.qty} × {c.color?c.color+" ":""}{c.item.name} — {money(c.qty*c.item.priceCents)}</li>)}</ul>
   <p className="mt-1 text-lg font-semibold">Order total: {money(total)}</p></>}
   <button className={btn+" mt-2"} onClick={()=>void place()}>Checkout and pay {money(total)} — delivered to me, put away in my kitchen</button>
   <p className="mt-2 text-base">Real-player delivery workers get your order first, labeled real player. If nobody accepts within 30 seconds, a store courier still brings it to you — and it is put away automatically in your kitchen cabinets, pantry, fridge, or freezer, and the game tells you where everything went. The mailbox is only for drop-offs when you deliver for someone else.</p>
 </div>
 {!shift?<button className={btn+" mt-3"} onClick={()=>{setShift(true);say("Delivery shift started. Orders will pop up here with a little notification sound. Real-player orders say real player.");}}>Start a delivery shift — earn money delivering</button>
 :<button className={btn2+" mt-3"} onClick={()=>{setShift(false);setOrder(null);say("Delivery shift ended.");}}>End delivery shift</button>}
 {shift&&!order&&<button className={btn2+" mt-2"} onClick={()=>void newOrder()}>Check for a new delivery order</button>}
 {order&&stage===0&&<div role="dialog" aria-label="New delivery order" className="mt-3 rounded-xl border-2 border-[var(--accent)] px-3 py-3"><p className="text-lg font-semibold">New delivery order {order.real?"— real player":"— store courier order"}</p><p className="mt-1 text-base">Job description: {order.who} ordered {order.items.join(", ")} from {order.shop}. Deliver to {order.dest}. Pay {money(order.pay)}.</p>
 <button className={btn+" mt-2"} onClick={()=>{setStage(1);say(`Accepted. Go to ${order.shop} and find the items one by one. First: find ${order.items[0]}.`);}}>Accept delivery order — {money(order.pay)}</button>
 <button className={btn2+" mt-2"} onClick={()=>{say("Declined. Another order will come.");setOrder(null);}}>Decline delivery order</button></div>}
 {order&&stage===1&&<div className="mt-3"><p className="text-lg">At {order.shop}, shopping for {order.who}. Find items one by one:</p>
 {order.items.map((it,i)=><button key={it+i} disabled={i!==found} className={btn2+" mt-2"} onClick={()=>{setFound(found+1);say(`Found ${it}, added to the cart for ${order.who}. ${found+1<order.items.length?`Next, find ${order.items[found+1]}.`:"That is everything. Checkout this named order below."}`);}}>{i<found?"✓ In cart: ":"Find "}{it}{i===found?" — tap when found":""}</button>)}
 {found>=order.items.length&&<button className={btn+" mt-3"} onClick={()=>{setStage(2);say(`Checkout complete for ${order.who}'s named order at ${order.shop}. Now choose how to drive to ${order.dest}: automatic or manual.`);}}>Checkout {order.who}'s named order</button>}</div>}
 {order&&stage===2&&<div className="mt-3"><p className="text-lg">Route to {order.dest}. Driving choice:</p>
 <button className={btn2+" mt-2"} onClick={()=>{setDrive("auto");setStage(3);say(`Automatic driving: the car drives by itself — north, east, northeast — and stops at ${order.dest}. Walk to the door and mailbox below.`);}}>Automatic driving — car drives by itself</button>
 <button className={btn2+" mt-2"} onClick={()=>{setDrive("manual");say(`Manual driving. Step 1: ${dirs[0]}.`);}}>Manual driving — I drive each direction</button>
 {drive==="manual"&&route<dirs.length&&<button className={btn+" mt-2"} onClick={()=>{const d=dirs[route]!;setRoute(route+1);say(`${d}. ${route+1<dirs.length?`Next: ${dirs[route+1]}.`:`You arrive at ${order.dest}. Walk to the door and mailbox below.`}`);if(route+1>=dirs.length)setStage(3);}}>{dirs[route]}</button>}</div>}
 {order&&stage===3&&<button className={btn+" mt-3"} onClick={()=>void finish()}>Walk to the door and mailbox at {order.dest} — leave order and confirm delivery</button>}
 <div className="mt-4"><h4 className="text-lg font-semibold">Delivery earnings</h4>{earnings.length===0?<p className="text-base">No deliveries yet this phone. Finish a delivery and each pay amount is listed here.</p>:<><ul className="mt-1 space-y-1">{earnings.map((e,i)=><li key={i} className="text-base">{e.label} — {money(e.pay)}</li>)}</ul><p className="mt-1 text-lg font-semibold">Total delivery earnings: {money(earnings.reduce((a,e)=>a+e.pay,0))}</p></>}</div>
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
 {shelf&&owned.length===0&&<p className="mt-2 text-base">No bought books on your bookshelf yet. Buy a subject book at Supreme Reads — bookstore and it lands on your bookshelf, ready to Read about.</p>}
 {shelf&&SUBJECTS.filter(t=>owned.some(b=>b.name.toLowerCase().includes(`book about ${t}`))).map(t=><button key={t} className={btn2+" mt-2"} onClick={()=>void read(t,"book")}>Read about {t} — from my bought book on my bookshelf</button>)}
 </section>;
}

export function KitchenHome({say,invalidate,wardrobe,children}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;homePlace:string;category:string;color?:string}[];children:{id:number;name:string;age?:number}[]}) {
 // Kitchen declutter (Selena, 2026-12-31): Walk to kitchen first, then
 // ONLY categories — Fridge / Pantry / Cabinets / Counter / Stove /
 // Table / Recipes. Tap one, only that opens. No Serve button ever:
 // guests ask for something specific from what you actually have,
 // and plates go on the table for guests and kids automatically.
 const [inside,setInside]=useState(false); const [cat,setCat]=useState("");
 const [section,setSection]=useState(""); const [recipe,setRecipe]=useState<Recipe|null>(null); const [step,setStep]=useState(0);
 const [tableFood,setTableFood]=useState<string[]>([]); const [guest,setGuest]=useState(false); const [bowl,setBowl]=useState<string[]>([]);
 const snackRef=useRef(0);
 const byPlace=(places:string[])=>wardrobe.filter(w=>places.includes(w.homePlace));
 const fridge=byPlace(["fridge","freezer"]); const pantry=byPlace(["pantry"]); const cabinets=byPlace(["cabinets"]);
 const counter=byPlace(["counter"]); const tableItems=byPlace(["table"]);
 const potItems=byPlace(["pot"]); const panItems=byPlace(["pan"]);
 const diningTable=wardrobe.find(w=>w.name.toLowerCase().includes("dining table"));
 const eatingKids=children.filter(c=>(c.age??6)>=2);
 const everyone=[...eatingKids.map(c=>c.name),...(guest?["Maya, your guest"]:[])];
 const eatBites=async(name:string)=>{for(let n=0;n<8;n++){say(`Bite ${n+1} of 8 of ${name}.`);await playFoodBite(name,n);}};
 const move=async(id:number,place:"counter"|"table"|"garage"|"pot"|"pan",label:string)=>{try{const r=await api.placeHomeItem({id,place});say(r.narration+" "+label);invalidate();}catch(e){say(e instanceof Error?e.message:"Move failed.");}};
 // Creative cooking (Selena, 2027-01-01): counter ingredient -> Put in
 // pot / Put in pan. It disappears from the counter because it is in
 // there; the next ingredient joins what is already cooking. No limit.
 const putInVessel=async(f:{id:number;name:string},vessel:"pot"|"pan")=>{
   const already=(vessel==="pot"?potItems:panItems).map(i=>i.name.toLowerCase());
   try{await api.placeHomeItem({id:f.id,place:vessel});
     say(already.length?`You put the ${f.name.toLowerCase()} in the ${vessel}. It joins ${already.join(", ")} already cooking in the ${vessel}. The ${f.name.toLowerCase()} is off the counter now — it is in the ${vessel}. Put the next counter ingredient in too, as many as you want, or finish cooking the ${vessel} on the Stove.`:`You put the ${f.name.toLowerCase()} in the ${vessel} on the stove. It disappears from the counter because it is in the ${vessel} now. Put the next counter ingredient in the ${vessel} to join it — as many ingredients as you want, no limit — or finish cooking on the Stove.`);
     invalidate();}catch(e){say(e instanceof Error?e.message:"That did not go in.");}};
 const finishVessel=async(vessel:"pot"|"pan")=>{
   const items=vessel==="pot"?potItems:panItems;
   if(!items.length){say(`The ${vessel} is empty. Put counter ingredients in the ${vessel} first — as many as you want.`);return;}
   const names=items.map(i=>i.name.toLowerCase());
   try{
     if(items.length>=2){const r=await api.experimentCook({ingredientIds:items.map(i=>i.id)});say(r.narration);invalidate();}
     else{await api.placeHomeItem({id:items[0]!.id,place:"table"});invalidate();}
     finishCooking(`your creative ${vessel} dish of ${names.join(", ")}`);
   }catch(e){say(e instanceof Error?e.message:"Cooking did not finish.");}};
 const finishCooking=(food:string)=>{
   setTableFood(prev=>[...prev,food]); setRecipe(null); setStep(0); setCat("Table");
   say(`${food} is ready! You put plates on the table and spoon ${food} onto each plate${everyone.length?` — a plate for you, and plates for ${everyone.join(" and ")} too, automatically. Everyone comes to the table together`:""}. Now: Walk to table and eat ${food}.`);
 };
 const eatAtTable=async(food:string)=>{
   say(`You walk to the table and sit down. Your plate of ${food} is right in front of you${everyone.length?`, and ${everyone.join(" and ")} ${everyone.length===1?"is":"are"} at the table with you, plates in front of them too`:""}.`);
   await eatBites(food);
   try{const r=await api.eatAtTable({food,childIds:eatingKids.map(c=>c.id)});say(r.narration+" Throw trash away if you need to clean your spot.");}catch{/* narration already given */}
   setTableFood(prev=>prev.filter(f=>f!==food)); invalidate();
 };
 // Snacks left on the table: kids and guests occasionally come eat
 // some, and the game lets you know who ate what (Selena 2026-12-31).
 useEffect(()=>{
   if(!tableItems.length||!everyone.length)return;
   const t=window.setInterval(()=>{
     if(Date.now()-snackRef.current<180000)return;
     if(Math.random()>0.5)return;
     const snack=tableItems[Math.floor(Math.random()*tableItems.length)]!;
     const who=everyone[Math.floor(Math.random()*everyone.length)]!;
     snackRef.current=Date.now();
     say(`${who} came to the table and ate some of the ${snack.name.toLowerCase()} you left there.`);
   },60000);
   return()=>window.clearInterval(t);
 },[tableItems.length,everyone.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
 const itemButtons=(items:typeof wardrobe,from:string)=>items.length===0
   ?<p className="text-base">Nothing here yet. Shop at Fresh and Go — grocery store, or order in the Phone delivery app; groceries put themselves away here.</p>
   :items.map(f=><div key={f.id} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-3">
     <p className="text-lg">{f.color?`${f.color} `:""}{f.name} — in the {from}</p>
     {from!=="counter"&&<button className={btn2+" mt-2"} onClick={()=>void move(f.id,"counter",`${f.name} is on the counter, ready to cook or eat.`)}>Put {f.name} on counter</button>}
     <button className={btn2+" mt-2"} onClick={()=>void move(f.id,"table",`${f.name} is on your table. Walk to table and eat it there — kids and guests may come eat some too, and you'll hear who ate what.`)}>Place {f.name} on table</button>
     {from==="counter"&&f.category==="food"&&<><button className={btn+" mt-2"} aria-label={`Put ${f.name} in pot — creative cooking, joins what is already in the pot`} onClick={()=>void putInVessel(f,"pot")}>Put {f.name} in pot</button><button className={btn+" mt-2"} aria-label={`Put ${f.name} in pan — creative cooking, joins what is already in the pan`} onClick={()=>void putInVessel(f,"pan")}>Put {f.name} in pan</button></>}
     {from==="counter"&&/bacon/.test(f.name.toLowerCase())&&<button className={btn2+" mt-2"} onClick={async()=>{await playFoodBite("crispy bacon",0);finishCooking("crispy bacon");}}>Cook bacon in the pan</button>}
     {from==="counter"&&/egg/.test(f.name.toLowerCase())&&<button className={btn2+" mt-2"} onClick={async()=>{await playFoodBite("fried eggs",0);finishCooking("fried eggs");}}>Cook eggs in the pan</button>}
     {from==="counter"&&/can|pineapple|fruit cocktail/.test(f.name.toLowerCase())&&<>
       <button className={btn2+" mt-2"} onClick={async()=>{await playFoodBite("canned food",0);say(`Open can: the can opener turns, the lid pops. Eat ${f.name} right out of the can at the table, or pour it into the mixing bowl.`);}}>Open can — {f.name}</button>
       <button className={btn2+" mt-2"} onClick={()=>{setBowl([...bowl,f.name]);say(`Poured ${f.name} into the mixing bowl. Add more, then Stir or Mix.`);}}>Pour {f.name} into the mixing bowl</button></>}
   </div>);
 const cats=["Fridge","Pantry","Cabinets","Counter","Stove","Table","Recipes"];
 return <section className={box}><h3 className="font-display text-xl font-semibold">Your kitchen — right next to the front door</h3>
 <p className="mt-1 text-base">Walk to kitchen first. Then only categories: Fridge, Pantry, Cabinets, Counter, Stove, Table, Recipes. Tap one and only that opens — nothing kitchen cluttering your home list.</p>
 {!inside&&<button className={btn+" mt-2"} onClick={()=>{setInside(true);say("You walk to the kitchen, right next to the front door. Categories: Fridge. Pantry. Cabinets. Counter. Stove. Table. Recipes. Tap one.");}}>Walk to kitchen</button>}
 {inside&&<>
 {cats.map(c=><button key={c} className={(cat===c?btn:btn2)+" mt-2"} aria-expanded={cat===c} onClick={()=>{setCat(cat===c?"":c);say(cat===c?`${c} closed. Kitchen categories: Fridge, Pantry, Cabinets, Counter, Stove, Table, Recipes.`:`${c} open.`);}}>{c} — kitchen category</button>)}
 {cat==="Fridge"&&<><h4 className="mt-3 text-lg font-semibold">Fridge and freezer</h4>{itemButtons(fridge,"fridge")}</>}
 {cat==="Pantry"&&<><h4 className="mt-3 text-lg font-semibold">Pantry</h4>{itemButtons(pantry,"pantry")}</>}
 {cat==="Cabinets"&&<><h4 className="mt-3 text-lg font-semibold">Kitchen cabinets — dishes and food put away here</h4>{itemButtons(cabinets,"cabinets")}</>}
 {cat==="Counter"&&<><h4 className="mt-3 text-lg font-semibold">Counter</h4>{itemButtons(counter,"counter")}
   <p className="mt-3 text-base">{bowl.length?`In the mixing bowl: ${bowl.join(", ")}.`:"Mixing bowl is empty. Open a can on the counter and pour it in, or add baking ingredients."}</p>
   {bowl.length>0&&<button className={btn+" mt-2"} onClick={()=>{const made=bowl.some(b=>/fruit cocktail|pineapple/.test(b.toLowerCase()))?"fruit cocktail":"your mixing bowl creation";setBowl([]);finishCooking(made);}}>Stir / Mix the mixing bowl</button>}
   <p className="mt-3 text-base">{potItems.length?`In the pot on the stove: ${potItems.map(i=>i.name.toLowerCase()).join(", ")}. The next ingredient you put in the pot joins them.`:"The pot on the stove is empty. Put any counter ingredient in the pot — as many as you want, no limit."}</p>
   {potItems.length>0&&<button className={btn+" mt-2"} onClick={()=>void finishVessel("pot")}>Finish cooking the pot — {potItems.map(i=>i.name.toLowerCase()).join(", ")}</button>}
   <p className="mt-3 text-base">{panItems.length?`In the pan on the stove: ${panItems.map(i=>i.name.toLowerCase()).join(", ")}. The next ingredient you put in the pan joins them.`:"The pan on the stove is empty. Put any counter ingredient in the pan — as many as you want, no limit."}</p>
   {panItems.length>0&&<button className={btn+" mt-2"} onClick={()=>void finishVessel("pan")}>Finish cooking the pan — {panItems.map(i=>i.name.toLowerCase()).join(", ")}</button>}
   <p className="mt-3 text-base">Toaster, microwave, and coffee machine are here on the counter, ready. Toast bread for sandwiches, heat leftovers, brew coffee — recipes in the Recipes category use them step by step.</p></>}
 {cat==="Stove"&&<><h4 className="mt-3 text-lg font-semibold">Stove — pan and pot already on, no equipping</h4>
   <p className="text-base">The pan and pot sit on the stove ready. Creative cooking: put counter ingredients in the pot or pan, one joining the next, as many as you want. Built-in recipes are separate, in Recipes, with Start cooking beside each one.</p>
   <p className="mt-2 text-base">{potItems.length?`In the pot: ${potItems.map(i=>i.name.toLowerCase()).join(", ")}.`:"Pot is empty."} {panItems.length?`In the pan: ${panItems.map(i=>i.name.toLowerCase()).join(", ")}.`:"Pan is empty."}</p>
   {potItems.length>0&&<button className={btn+" mt-2"} onClick={()=>void finishVessel("pot")}>Finish cooking the pot — {potItems.map(i=>i.name.toLowerCase()).join(", ")}</button>}
   {panItems.length>0&&<button className={btn+" mt-2"} onClick={()=>void finishVessel("pan")}>Finish cooking the pan — {panItems.map(i=>i.name.toLowerCase()).join(", ")}</button>}
   <button className={btn+" mt-2"} onClick={()=>{setCat("Recipes");say("Recipes open. Sections: Breakfast, Lunch, Dinner, Desserts, Snacks. All cuisines — Mexican, Italian, American, Asian, everything.");}}>Open Recipes — cook step by step</button></>}
 {cat==="Table"&&<><h4 className="mt-3 text-lg font-semibold">Table — eat here together</h4>
   <p className="text-base">{diningTable?`Your ${diningTable.color?diningTable.color+" ":""}${diningTable.name} is here${diningTable.homePlace==="garage"?" — wait, it's in your garage right now; place it back from the Garage":""}. Every home starts with a basic two-chair dining table.`:"No dining table right now — Comfort Overall — furniture shop has dining sets, and a basic two-chair table came with your home."}</p>
   {diningTable&&diningTable.homePlace!=="garage"&&<><button className={btn2+" mt-2"} onClick={()=>void move(diningTable.id,"garage","Your dining table is in the garage. Place it back any time from Garage, inside your home list.")}>Put dining table in garage</button>
   <button className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.sellOwnedItem({id:diningTable.id});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Sell failed.");}}}>Sell dining table</button></>}
   {tableFood.map(food=><button key={food} className={btn+" mt-2"} onClick={()=>void eatAtTable(food)}>Walk to table and eat {food}</button>)}
   {tableItems.map(t=><button key={t.id} className={btn+" mt-2"} onClick={()=>void eatAtTable(t.name)}>Walk to table and eat {t.name}</button>)}
   {tableFood.length===0&&tableItems.length===0&&<p className="text-base">Nothing on the table yet. Cook a recipe, or place a snack on the table from the Fridge, Pantry, Cabinets, or Counter.</p>}
   {!guest&&<button className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.hostVisitor({mode:"invite"});setGuest(true);say(r.narration);}catch(e){say(e instanceof Error?e.message:"Invite failed.");}}}>Invite Maya, your friend, over for food</button>}
   {guest&&<><p className="mt-3 text-base">Maya is here with you. She will tell you exactly what she wants, from what you actually have. When you cook, plates go on the table for Maya{eatingKids.length?` and ${eatingKids.map(c=>c.name).join(", ")}`:""} automatically — everyone eats together.</p>
   <button className={btn+" mt-2"} onClick={async()=>{try{const r=await api.guestFoodRequest({});say(r.narration);}catch(e){say(e instanceof Error?e.message:"Maya got shy.");}}}>Maya, what would you like to eat?</button>
   <button className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.hostVisitor({mode:"hangout"});say(r.narration);}catch(e){say(e instanceof Error?e.message:"Hangout failed.");}}}>Hang out with Maya</button>
   <button className={btn2+" mt-2"} onClick={()=>{setGuest(false);say("Maya hugs you goodbye and heads home. Come back soon, Maya!");}}>Say goodbye to Maya</button></>}
   {eatingKids.map(c=><p key={c.id} className="mt-2 text-base">{c.name} eats at the table with you — when you cook, a plate for {c.name} goes on the table automatically. Talk to {c.name} at the top of Your children, or in your Phone beside Find my child.</p>)}
 </>}
 {cat==="Recipes"&&<><h4 className="mt-3 text-lg font-semibold">Recipes — step by step, all cuisines</h4>
   <p className="text-base">Sections: Breakfast (cereal lives here, with eggs, pancakes, and bacon), Lunch, Dinner (Mexican, Italian, American, Asian, everything), Desserts, Snacks. {RECIPES.length} recipes, tons of options. Cook step by step, food goes on plates on the table, then Walk to table and eat.</p>
   {RECIPE_SECTIONS.map(sec=><button key={sec} className={(section===sec?btn:btn2)+" mt-2"} aria-expanded={section===sec} onClick={()=>{setSection(section===sec?"":sec);setRecipe(null);say(section===sec?`${sec} closed.`:`${sec} recipes: ${RECIPES.filter(r=>r.section===sec).map(r=>r.name).join(". ")}.`);}}>{sec} — recipe section</button>)}
   {section&&!recipe&&RECIPES.filter(r=>r.section===section).map(r=>{
     const have=wardrobe.map(w=>w.name.toLowerCase());
     const missing=r.needs.filter(n=>!have.some(h=>h.includes(n)||n.includes(h)));
     const orderPrice=missing.length*350;
     return <div key={r.name} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-3">
       <p className="text-lg">{r.name} — {r.cuisine}. Needs: {r.needs.join(", ")}.{missing.length?` Missing: ${missing.join(", ")}.`:" You have everything!"}</p>
       <button className={btn+" mt-2"} aria-label={`Start cooking ${r.name} — step by step`} onClick={()=>{setRecipe(r);setStep(0);say(`Start cooking ${r.name} — ${r.cuisine} ${r.section.toLowerCase()}. You need: ${r.needs.join(", ")}.${missing.length?` Missing from your kitchen: ${missing.join(", ")} — Order ingredients is right beside this recipe, or cook it anyway with what you have.`:" You have everything!"}. Step 1 of ${r.steps.length} is next.`);}}>Start cooking {r.name}</button>
       {missing.length>0&&<button className={btn2+" mt-2"} aria-label={`Order ingredients for ${r.name} — missing ${missing.join(", ")}, ${money(orderPrice)}`} onClick={async()=>{try{const res=await api.orderIngredients({recipe:r.name,items:missing,priceCents:orderPrice});say(res.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Ordering did not work.");}}}>Order ingredients — {missing.join(", ")} — {money(orderPrice)}</button>}
     </div>;
   })}
   {recipe&&<div className="mt-3 rounded-xl border border-[var(--border)] px-3 py-3">
     <p className="text-lg font-semibold">{recipe.name} — {recipe.cuisine}, step {Math.min(step+1,recipe.steps.length)} of {recipe.steps.length}</p>
     {step<recipe.steps.length
       ?<button className={btn+" mt-2"} onClick={async()=>{await playFoodBite(recipe.name,step);say(`Step ${step+1}: ${recipe.steps[step]}`);setStep(step+1);}}>Step {step+1}: {recipe.steps[step]}</button>
       :<button className={btn+" mt-2"} onClick={()=>finishCooking(recipe.name.toLowerCase())}>Put plates on the table — {recipe.name} is ready</button>}
     <button className={btn2+" mt-2"} onClick={()=>{setRecipe(null);setStep(0);say("Recipe put away. Pick another, or close Recipes.");}}>Stop this recipe</button>
   </div>}
 </>}
 </>}
 </section>;
}

export function LinenCloset({say,invalidate,wardrobe}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;homePlace:string;category:string;color?:string}[]}) {
 // Categorized like the closets players love (Selena, 2026-12-31),
 // collapsed until opened so home stays calm.
 const [open,setOpen]=useState(false); const [cat,setCat]=useState("");
 const cats:[string,RegExp][]=[
   ["Blankets and quilts",/blanket|quilt|throw/],["Sheets and sheet sets",/sheet/],
   ["Towels",/towel/],["Pillows",/pillow/],["Curtains",/curtain/],
   ["Rugs and bath mats",/rug|bath mat/],["Scarves",/scarf|scarves/],
   ["Shoes",/shoe|boot|sandal|flat|heel/],["Materials and everything else",/.*/]];
 const items=wardrobe.filter(w=>["linen-closet","closet",""].includes(w.homePlace)&&w.category!=="food");
 const claimed=new Set<number>(); const grouped=cats.map(([label,re])=>{
   const list=items.filter(w=>!claimed.has(w.id)&&(label==="Shoes"?w.category==="shoes":re.test(w.name.toLowerCase())));
   list.forEach(w=>claimed.add(w.id)); return [label,list] as const;
 });
 return <section className={box}><h3 className="font-display text-xl font-semibold">Linen closet — categorized</h3>
 {!open&&<button className={btn+" mt-2"} onClick={()=>{setOpen(true);say(`Linen closet open. Categories: ${grouped.map(([l,list])=>`${l}, ${list.length}`).join(". ")}. Tap a category to hear just those things.`);}}>Open linen closet</button>}
 {open&&<><p className="mt-1 text-base">Categories like your clothing closet — tap one, only that opens. Move options live inside each item.</p>
 {grouped.map(([label,list])=><div key={label}><button className={(cat===label?btn:btn2)+" mt-2"} aria-expanded={cat===label} onClick={()=>{setCat(cat===label?"":label);say(cat===label?`${label} closed.`:`${label}: ${list.length?list.map(w=>`${w.color?w.color+" ":""}${w.name}`).join(", "):"nothing here yet"}.`);}}>{label} — linen closet category, {list.length} items</button>
 {cat===label&&list.map(w=><details key={w.id} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-2"><summary className="min-h-11 cursor-pointer text-lg">{w.color?`${w.color} `:""}{w.name}</summary>
 <button className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:w.id,place:"linen-closet"});say(r.narration);invalidate();}}>Move {w.name} to linen closet</button>
 <button className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:w.id,place:"bedroom"});say(r.narration);invalidate();}}>Move {w.name} to bedroom / on my bed</button>
 <button className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:w.id,place:"bathroom"});say(r.narration);invalidate();}}>Move {w.name} to bathroom</button></details>)}</div>)}
 <button className={btn2+" mt-2"} onClick={()=>{setOpen(false);setCat("");say("Linen closet closed.");}}>Close linen closet</button></>}
 </section>;
}

export function GaragePanel({say,invalidate,wardrobe}:{say:Say;invalidate:()=>void;wardrobe:{id:number;name:string;homePlace:string;category:string;color?:string;placement?:string|null}[]}) {
 // Garage declutter (Selena, 2026-12-31): put/move/sell options ONLY
 // show when the player clicks Garage — never a long list at the
 // bottom of home.
 const [open,setOpen]=useState(false);
 const items=wardrobe.filter(w=>w.homePlace==="garage"||w.category==="furniture");
 const inGarage=items.filter(w=>w.homePlace==="garage");
 const spots=["living room, against the wall","living room, by the window","bedroom, beside the bed","bedroom, at the foot of the bed","kitchen, in the corner","living room, in the corner"];
 return <section className={box}><h3 className="font-display text-xl font-semibold">Garage</h3>
 {!open&&<button className={btn+" mt-2"} onClick={()=>{setOpen(true);say(`Garage open. ${inGarage.length?`In your garage: ${inGarage.map(w=>`${w.color?w.color+" ":""}${w.name}`).join(", ")}.`:"Your garage is empty."} Put-in-garage, place, and sell options are only in here.`);}}>Open Garage — furniture, put away, sell</button>}
 {open&&<><p className="mt-1 text-base">Furniture you buy waits in your garage, labeled by color and item. Place it, put things away here, or sell — all inside Garage, never cluttering home.</p>
 {items.length===0?<p className="text-base">Garage is empty. Buy furniture at Comfort Overall — furniture shop; pick your color in the popup, then Buy or Add to cart.</p>:items.map(w=><details key={w.id} className="mt-2 rounded-xl border border-[var(--border)] px-3 py-2"><summary className="min-h-11 cursor-pointer text-lg">{w.color?`${w.color} `:""}{w.name}{w.homePlace==="garage"?" — in garage":w.placement?` — ${w.placement}`:""}</summary>
 {w.homePlace!=="garage"&&<button className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.placeHomeItem({id:w.id,place:"garage"});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Move failed.");}}}>Put {w.color?`${w.color} `:""}{w.name} in garage</button>}
 {spots.map(spot=><button key={spot} className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.placeFurniture({id:w.id,placement:spot as never});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Place failed.");}}}>Place {w.color?`${w.color} `:""}{w.name} — {spot}</button>)}
 <button className={btn2+" mt-2"} onClick={async()=>{try{const r=await api.sellOwnedItem({id:w.id});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Sell failed.");}}}>Sell {w.color?`${w.color} `:""}{w.name}</button></details>)}
 <button className={btn2+" mt-2"} onClick={()=>{setOpen(false);say("Garage closed.");}}>Close Garage</button></>}
 </section>;
}

export function RotatingNote({place}:{place:string}){
 const [tick,setTick]=useState(0);
 useEffect(()=>{const t=window.setInterval(()=>setTick(x=>x+1),110000);return()=>window.clearInterval(t);},[]);
 if(place!=="furniture"&&place!=="oddsends")return null;
 return <p className="mt-3 text-base">{place==="furniture"?"Fresh furniture rotates in about every two minutes — tap an item, pick your color from many colors in its popup, then Buy or Add to cart. After checkout it waits in your garage labeled by color and item.":`Cozy Linens stock rotates every minute and a half to two minutes (rotation ${tick+1}) — throw blankets, scarves, rugs, sheet sets, pillows, curtains, towels, and quilts, all extremely descriptive. Sheets and blankets go to your room or bed, towels to your bathroom; move anything from its popup.`}</p>;
}
