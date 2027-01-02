import { useState } from "react";
import { api } from "./api";
import { eatSoundFor, playFoodBite, playPicked } from "./sounds";
type Say=(t:string,o?:{assertive?:boolean})=>void;
const btn="min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]";
const btn2="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg";
const box="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4";
export function StepFlow({title,intro,steps,say,onDone,doneLabel}:{title:string;intro:string;steps:{label:string;say:string;sound?:string}[];say:Say;onDone?:()=>void;doneLabel?:string}){
 const [i,setI]=useState(-1);
 return <section className={box}><h3 className="font-display text-xl font-semibold">{title}</h3><p className="mt-1 text-base">{intro}</p>
 {i<0&&<button className={btn+" mt-3"} onClick={()=>{setI(0);say(`${title}. Step 1 of ${steps.length}: ${steps[0]!.label}.`);}}>Start — {title}</button>}
 {i>=0&&i<steps.length&&<><p className="mt-2 text-base">Step {i+1} of {steps.length}</p><button className={btn+" mt-2"} onClick={async()=>{const s=steps[i]!;if(s.sound)await playPicked(s.sound);say(s.say+(i+1<steps.length?` Next, step ${i+2}: ${steps[i+1]!.label}.`:""));setI(i+1);}}>{steps[i]!.label}</button></>}
 {i>=steps.length&&<><p className="mt-2 text-base">All done.</p>{onDone&&<button className={btn+" mt-2"} onClick={onDone}>{doneLabel??"Finish"}</button>}<button className={btn2+" mt-2"} onClick={()=>setI(-1)}>Start again</button></>}
 </section>;
}
const RECIPES=[
 {name:"Spaghetti and meatballs",price:1200,items:["spaghetti, one box","ground beef, one pound","marinara sauce, one jar"],steps:[["Put butter in the pan","Butter goes in the pan on the stove and starts melting, sizzling softly."],["Put the onion in the pan with the butter","Onion joins the butter in the pan — you are adding onto what is already in there."],["Add the ground beef and roll meatballs","Meatballs brown in the pan, turning until cooked through."],["Boil spaghetti in the pot","The pot boils, spaghetti goes in, and it softens until tender."],["Pour marinara over the meatballs","Sauce bubbles around the meatballs."],["Put spaghetti and meatballs on plates on the table","Dinner is plated: spaghetti, meatballs, and sauce."]]},
 {name:"Plain spaghetti",price:700,items:["spaghetti, one box","butter, a pack of four sticks"],steps:[["Fill the pot and boil the water","Water bubbles in the pot on the stove."],["Put spaghetti in the pot","Spaghetti softens in the boiling water."],["Drain it in the strainer","Steam rises as the water drains away."],["Put butter on the hot spaghetti","Butter melts through every strand."],["Put plain spaghetti on plates on the table","A warm, buttery plate of plain spaghetti."]]},
 {name:"Grilled cheese",price:800,items:["sandwich bread, one loaf","cheddar cheese block","butter, a pack of four sticks"],steps:[["Put butter in the pan","Butter melts in the pan on the stove."],["Lay bread in the pan","Bread toasts in the butter."],["Put cheese on the bread","Cheese starts melting over the toast."],["Top with the second slice and flip","Golden and crisp on both sides, cheese pulling."],["Put grilled cheese on plates on the table","Cut corner to corner, cheese stretching."]]},
 {name:"Chicken Alfredo",price:1400,items:["penne pasta, a box","chicken breasts, two pounds","butter, a pack of four sticks"],steps:[["Put butter in the pan","Butter melts in the pan."],["Put chicken in the pan with the butter","Chicken sizzles in the butter until cooked through."],["Boil penne in the pot","Penne boils until tender."],["Stir cream and cheese into the pan","Alfredo sauce turns silky around the chicken."],["Toss pasta through the sauce","Every piece is coated."],["Put chicken Alfredo on plates on the table","Creamy chicken Alfredo, ready to eat."]]},
] as const;
export function KitchenInteractive({wardrobe,say,invalidate}:{wardrobe:{id:number;name:string;homePlace:string;category:string}[];say:Say;invalidate:()=>void}){
 const [meal,setMeal]=useState("");
 const mailbox=wardrobe.filter(w=>w.homePlace==="mailbox");
 const eat=async()=>{const food=meal||"soft sandwich";for(let n=0;n<8;n++){say(`Bite ${n+1} of 8 of ${food}.`);await playFoodBite(food,n);}say("That was the last bite. Throw trash away is below.");};
 return <div>
 <section className={box}><h3 className="font-display text-xl font-semibold">Mailbox by your front door</h3>
 {mailbox.length>0?<><p className="mt-1 text-base">You have mail: {mailbox.map(m=>m.name).join(", ")}.</p>
 <button className={btn+" mt-2"} onClick={async()=>{for(const m of mailbox)await api.placeHomeItem({id:m.id,place:"counter"});say("You grab everything from the mailbox by your front door and put it all on the counter, ready to cook with.");invalidate();}}>Grab everything from the mailbox — put it all on the counter</button>
 {mailbox.map(m=><button key={m.id} className={btn2+" mt-2"} onClick={async()=>{const r=await api.placeHomeItem({id:m.id,place:"counter"});say(r.narration);invalidate();}}>Grab {m.name} from the mailbox — put it on the counter</button>)}</>
 :<p className="mt-1 text-base">No ingredient deliveries right now. Order ingredients automatically below and they arrive here right away — you will hear, You have mail.</p>}
 <button className={btn2+" mt-2"} onClick={()=>say(mailbox.length>0?`You check your mailbox by your front door. You have mail: ${mailbox.map(m=>m.name).join(", ")}. Tap Grab everything from the mailbox, or Grab on each one, and they go to the counter.`:"You check your mailbox by your front door. No mail right now — order ingredients automatically below and they will arrive here right away.")}>Check mailbox by your front door</button>
 </section>
 <section className={box}><h3 className="font-display text-xl font-semibold">Your kitchen appliances</h3><p className="mt-1 text-base">Every house and apartment has a microwave, a coffee machine, and a toaster — and the pan and pot are already on the stove, no equipping. Fresh bakery bread works here too, for sandwiches or toast.</p>
 <div className="mt-3 space-y-2">
 <button className={btn2} onClick={async()=>{await playFoodBite("warm soft food",0);say("Microwave: you heat your food up, it hums, dings, and comes out steaming hot.");}}>Use the microwave — heat food up</button>
 <button className={btn2} onClick={async()=>{await playFoodBite("coffee",0);say("Coffee machine: it brews your coffee from the coffee aisle supplies — grounds, water, and a warm mug at the end. Sip and enjoy.");}}>Use the coffee machine — brew coffee</button>
 <button className={btn2} onClick={async()=>{await playFoodBite("toast",0);say("Toaster: bread goes down, toasts golden, and pops up crisp — bakery bread makes the best toast.");}}>Use the toaster — toast bread</button>
 </div></section>
 {RECIPES.map(r=><div key={r.name}><StepFlow title={`Start cooking ${r.name} — step by step`} intro={`Ingredients: ${r.items.join(", ")}. Missing something? Order ingredients automatically for $${(r.price/100).toFixed(2)} — they arrive in your mailbox by the front door right away — the mailbox is at the top of this kitchen — then grab them to the counter.`} say={say} steps={r.steps.map((s,idx)=>({label:s[0],say:s[1],sound:eatSoundFor(r.name,idx)}))} onDone={()=>{setMeal(r.name);say(`${r.name} is ready. Eat it below, eight bites, then throw the trash away.`);}} doneLabel={`Finish cooking ${r.name}`}/>
 <button className={btn2+" mt-2"} onClick={async()=>{try{const res=await api.orderIngredients({recipe:r.name,items:[...r.items],priceCents:r.price});say(res.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Ordering failed.");}}}>Order ingredients automatically for {r.name} — ${(r.price/100).toFixed(2)}, delivered to my mailbox</button></div>)}
 <section className={box}><h3 className="font-display text-xl font-semibold">Eat your meal</h3><p className="mt-1 text-base">{meal?`Your ${meal} is ready.`:"Cook something above, or eat out — every meal takes eight bites, so it feels real. Crunchy food crunches, soft food sounds soft, drinks gulp."}</p>
 <button className={btn+" mt-3"} onClick={()=>void eat()}>Eat — eight bites</button>
 <button className={btn2+" mt-2"} onClick={()=>say("You throw the trash away. Trash has been thrown away, and your spot is clean.")}>Throw trash away</button></section>
 </div>;
}
export function HospitalInteractive({job,say}:{job:string|null;say:Say}){
 return <div>
 <StepFlow title="Doctor and nurse — see a patient" intro="Clock in hands-on: a patient comes in, you take them to the back room, check vitals, ask what's wrong, and give medicine." say={say} steps={[
 {label:"Patient has come in — take them to the back room",say:"A patient has come in. You walk them to the back room and help them sit down."},
 {label:"Take their blood pressure",say:"Cuff on the arm, pump, pump, release. Blood pressure taken and written down.",sound:"hosp-1"},
 {label:"Check with the electric blood pressure monitor",say:"The monitor pumps and beeps out the reading.",sound:"hosp-2"},
 {label:"Listen to their heartbeat with the stethoscope",say:"Thump, thump — a steady heartbeat.",sound:"hosp-4"},
 {label:"Listen again and check their lungs",say:"Deep breath in, deep breath out. Lungs sound clear.",sound:"hosp-5"},
 {label:"Ask the patient what's wrong",say:"They say: runny nose, coughing, feeling yucky all week."},
 {label:"Give them medicine",say:"Pills shake out of the bottle. They take the medicine with water and already feel looked after.",sound:"hosp-9"},
 {label:"Send them home feeling better",say:"Patient checked, medicine given, vitals recorded. Next patient, please."}]}/>
 <StepFlow title="Veterinarian — check a pet" intro="The hospital pet area, hands-on: bring the pet in, check them gently, and help them feel better." say={say} steps={[
 {label:"Bring the nervous dog in",say:"A nervous little dog whines softly. You speak gently and let it sniff your hand.",sound:"hosp-10"},
 {label:"Check the dog over",say:"Panting slows as the dog calms down. Ears, teeth, and paws all checked.",sound:"hosp-11"},
 {label:"Listen to the pet's heartbeat",say:"A small, fast, healthy heartbeat.",sound:"hosp-4"},
 {label:"Give shots and medicine",say:"Shots done quick, medicine given, and the owner is told when the next shots are due."},
 {label:"Send the pet home happy",say:"Tail wagging. Another pet feeling better."}]}/>
 {job&&job!=="doctor"&&job!=="nurse"&&job!=="veterinarian"&&<p className="mt-3 text-base">Tip: apply for Doctor, Nurse, or Veterinarian in the Job Center to make this your paid shift.</p>}
 </div>;
}
const CARDS=[{name:"Marta",order:"a dozen cupcakes",when:"for tomorrow"},{name:"Deshawn",order:"a dozen apple pies",when:"for next week"},{name:"Priya",order:"two dozen conchas",when:"for Saturday"}];
export function BakeryCards({say}:{say:Say}){
 const [state,setState]=useState<Record<string,string>>({});
 return <section className={box}><h3 className="font-display text-xl font-semibold">Bakery order cards</h3><p className="mt-1 text-base">When the shop is closed, customers drop off cards for big orders. Start making or prepping each card, box it up with the customer's name, then open the shop and they come back to pick it up.</p>
 {CARDS.map(c=>{const st=state[c.name]??"card";return <div key={c.name} className="mt-3 rounded-xl border border-[var(--border)] px-3 py-3"><p className="text-lg">{c.name} — {c.order}, {c.when}. {st==="card"?"Card waiting.":st==="making"?"Making it now.":st==="boxed"?`Boxed order for ${c.name}, ready.`:"Picked up."}</p>
 {st==="card"&&<button className={btn+" mt-2"} onClick={()=>{setState({...state,[c.name]:"making"});say(`Start making: ${c.order} for ${c.name}, ${c.when}. Prep is underway.`);}}>Start making — {c.order} for {c.name}</button>}
 {st==="making"&&<button className={btn+" mt-2"} onClick={()=>{setState({...state,[c.name]:"boxed"});say(`Boxed up with ${c.name}'s name on the box. Open the shop and ${c.name} can come back for it.`);}}>Box it up with {c.name}'s name on it</button>}
 {st==="boxed"&&<button className={btn+" mt-2"} onClick={()=>{setState({...state,[c.name]:"done"});say(`Open shop: ${c.name} comes back — this customer previously ordered ${c.order}. Here is the boxed order for ${c.name}. Thank you, come again!`);}}>Open shop — {c.name} picks up the boxed order</button>}
 </div>;})}</section>;
}
export function RestaurantWork({place,say,invalidate}:{place:string;say:Say;invalidate:()=>void}){
 const finish=async(kind:string)=>{try{if(kind==="chef"){const r=await api.workShift({});say(r.narration);}else{const r=await api.finishRestaurantShift({ordersServed:1});say(r.narration);}invalidate();}catch(e){say(e instanceof Error?e.message:"Apply for the job first in the Job Center.");}};
 return <div>
 <StepFlow title={`Server at the ${place} — hands-on`} intro="Take table orders, carry them to the kitchen, pour drinks, load the tray, and bring each table exactly what they ordered — orders never get mixed up." say={say} steps={[
 {label:"Take table 1's order",say:"Table 1 wants a burger with french fries and a Coke. Order written down exactly."},
 {label:"Walk the order to the kitchen",say:"You walk table 1's order to the kitchen and call it out clear."},
 {label:"Pour table 1's Coke",say:"Ice, then Coke poured fizzy to the top.",sound:"eat-13"},
 {label:"Put everything on the tray",say:"Burger, fries, and Coke balanced on the tray."},
 {label:"Walk to table 1 and serve",say:"Table 1 gets exactly their burger, fries, and Coke. Happy table."},
 {label:"Clear the table and throw trash away",say:"Table cleared, trash thrown away, ready for the next guests."}]} onDone={()=>void finish("server")} doneLabel="End serving shift — get paid"/>
 <StepFlow title={`Chef at the ${place} — hands-on`} intro="Apply to be just a chef: orders come in by table, and you cook every step yourself, nothing burns." say={say} steps={[
 {label:"Order for table 1: cheeseburger, fries, large drink",say:"Ticket in: table 1 wants a cheeseburger, fries, and a large drink."},
 {label:"Step 1: place patty on grill",say:"Patty sizzles on the grill."},
 {label:"Patty done — take it off the grill",say:"Patty done, juicy and hot."},
 {label:"Place patty on bun with cheese",say:"Cheese melts over the patty on the bun."},
 {label:"Fry the french fries",say:"Fries bubble golden and crisp.",sound:"eat-4"},
 {label:"Pour the large drink",say:"Large drink poured and lidded.",sound:"eat-13"},
 {label:"Put it all on the tray for the server",say:"Tray loaded: cheeseburger, fries, large drink. The server takes it to table 1 — you are the cook, and it is perfect."}]} onDone={()=>void finish("chef")} doneLabel="End chef shift — get paid"/>
 <button className={btn2+" mt-3"} onClick={async()=>{try{const r=await api.applyForJob({jobId:"chef"});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Could not apply.");}}}>Apply to be a chef</button>
 </div>;
}
export function TruckInteractive({say,invalidate}:{say:Say;invalidate:()=>void}){
 return <StepFlow title="Truck and delivery driving — hands-on" intro="Feel like you are really driving: turning, stopping, backing up. Each destination takes about a second — no long hassle. Pay is $85 a shift plus the delivery pay, and deliveries pay well." say={say} steps={[
 {label:"Load up: deliver groceries to the pet shop — paying $300",say:"Loaded. This delivery pays $300 on top of your $85 shift pay."},
 {label:"Turn onto Harbor Road",say:"Turning here, smooth and wide with the trailer."},
 {label:"Stop at the stop sign",say:"Stopping here. Look both ways, then roll on."},
 {label:"Turn at the beach road",say:"Turning here, waves on your left."},
 {label:"Arrive at the pet shop — back up to the dock",say:"Arrived at destination in about a second. Backing up to the dock, beep, beep, perfect."},
 {label:"Unload and get signed for",say:"Groceries delivered and signed for. Great driving."}]} onDone={async()=>{try{const r=await api.workShift({mode:"self"});say(r.narration);invalidate();}catch(e){say(e instanceof Error?e.message:"Apply for Truck driver first.");}}} doneLabel="Finish truck shift — $85 plus delivery pay"/>;
}
export function SideQuests({say}:{say:Say}){
 const [done,setDone]=useState<string[]>([]);
 const quests=[["Deliver a basket to a neighbor","Knock, hand it over, and make their day."],["Help at the beach cleanup","Ten minutes, sand smooth, shore beautiful."],["Walk a friend's dog at the park","Happy dog, happy friend."],["Taste-test a new bakery treat","One bite, honest opinion, baker delighted."],["Read to a kid at the library","Stories with all the voices."]];
 return <section className={box}><h3 className="font-display text-xl font-semibold">Side quests — more things to do</h3>{quests.map(q=><button key={q[0]} className={btn2+" mt-2"} disabled={done.includes(q[0]!)} onClick={()=>{setDone([...done,q[0]!]);say(`Side quest done: ${q[0]}. ${q[1]}`);}}>{done.includes(q[0]!)?"Done: ":""}{q[0]}</button>)}</section>;
}
export function JobDepth({jobLabel,say}:{jobLabel:string|null;say:Say}){
 if(!jobLabel)return null;
 return <StepFlow title={`Clock in hands-on — ${jobLabel}`} intro="Every job is interactive now: clock in and do the real steps of the work, one tap at a time, then finish your shift above to get paid." say={say} steps={[
 {label:"Clock in and get set up",say:`Clocked in as ${jobLabel}. Everything is ready for you.`},
 {label:"Do the first real task of the job",say:"First task done properly, hands-on."},
 {label:"Help a customer or coworker",say:"You help someone and they leave smiling."},
 {label:"Do the next task",say:"Next task done — the work feels real."},
 {label:"Tidy up your area",say:"Area tidy, everything back where it belongs."},
 {label:"Clock out",say:"Clocked out. Finish your shift to collect your pay."}]}/>;
}
