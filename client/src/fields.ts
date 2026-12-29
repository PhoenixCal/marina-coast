// Input limits for the fields App.tsx and phone.tsx spread onto inputs.
// In the original host these were generated from the server action
// schemas by a build macro; here they are written out with the SAME
// limits as server/src/actions.ts and server/src/phone.ts:
//   createCharacter.name        string 1..40
//   doActivity.temperatureF     int 55..90
//   adoptChild.name             string 1..30
//   adoptPet.name               string 1..30
//   inviteRoommate.name         string 1..30
//   adoptPetFromCuddly.name     string 1..30
//   saveBakeryPrepBatch.amount  int 1..200
//   placeBakeryOrder.customerName string 1..40
//   buyHouse.houseNumber        int 1..40
//   repayHouseLoan.amountDollars int 1..100000
//   atmTransfer.amountDollars   int 1..100000
//   phoneRegister.username      string 1..40
//   postPublicChat.body         string 1..500
//   sendText.body               string 1..1000
// If a limit changes in the server schemas, change it here too.
// No `type` here: these spread onto both <input> (text by default)
// and <textarea> (which must not get a type attribute).

const text = (maxLength: number) => ({ maxLength, required: true }) as const;
const number = (min: number, max: number) =>
  ({ type: "number", min, max, step: 1, required: true }) as const;

export const FIELDS = {
  createCharacter: { name: text(40) },
  doActivity: { temperatureF: number(55, 90) },
  adoptChild: { name: text(30) },
  adoptPet: { name: text(30) },
  inviteRoommate: { name: text(30) },
  adoptPetFromCuddly: { name: text(30) },
  saveBakeryPrepBatch: { amount: number(1, 200) },
  placeBakeryOrder: { customerName: text(40) },
  buyHouse: { houseNumber: number(1, 40) },
  repayHouseLoan: { amountDollars: number(1, 100000) },
  atmTransfer: { amountDollars: number(1, 100000) },
  phoneRegister: { username: text(40) },
  postPublicChat: { body: text(500) },
  sendText: { body: text(1000) },
} as const;
