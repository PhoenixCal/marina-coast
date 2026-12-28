// Input limits for the fields App.tsx spreads onto inputs. In the original
// host these were generated from the server action schemas by a build macro;
// here they are written out with the SAME limits as server/src/actions.ts:
//   createCharacter.name        string 1..40
//   doActivity.temperatureF     int 55..90
//   adoptChild.name             string 1..30
//   adoptPet.name               string 1..30
//   inviteRoommate.name         string 1..30
//   adoptPetFromCuddly.name     string 1..30
//   saveBakeryPrepBatch.amount  int 1..200
//   placeBakeryOrder.customerName string 1..40
//   buyHouse.houseNumber        int 1..20
//   repayHouseLoan.amountDollars int 1..100000
//   atmTransfer.amountDollars   int 1..100000
// If a limit changes in actions.ts, change it here too.

const text = (maxLength: number) => ({ type: "text", maxLength, required: true }) as const;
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
  buyHouse: { houseNumber: number(1, 20) },
  repayHouseLoan: { amountDollars: number(1, 100000) },
  atmTransfer: { amountDollars: number(1, 100000) },
} as const;
