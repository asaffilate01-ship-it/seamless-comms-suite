import {airPlans,airCourse} from '../curriculum/aviation.mjs';
import { createHash } from "node:crypto";
import { annual, units } from "./year.mjs";
import { validate, schools } from "../web/course.js";

const digital = [
  ["The newest filename", "The largest file"],
  ["Bold text alone", "An empty line"],
  ["£64", "£72"],
  ["9%", "11%"],
  ["Four", "Two"],
  ["4", "6"],
  ["No", "Only for groups of 19"],
  ["B1", "B2"],
  ["The public directions", "A public timetable"],
  ["Nine", "Twelve"],
  ["£108", "£126"],
  ["Only the final filename", "An untested claim"],
];
const digitalGoals = annual("skillfinch").outcomes;
export const digitalCases = units.flatMap(
  ([topic, skill, rule, example, problem, make, q, a, verify, check], i) => {
    const rows = [
      [problem + " " + make + " " + example + " " + q, a, ...digital[i], rule],
      [
        "Which risk should you check when you " + skill + "?",
        problem,
        units[(i + 3) % 12][4],
        units[(i + 7) % 12][4],
        rule,
      ],
      [
        "Which practical task demonstrates how to " + skill + "?",
        make,
        units[(i + 2) % 12][5],
        units[(i + 6) % 12][5],
        example,
      ],
      [
        "Which test most directly supports your evidence for " +
          topic.toLowerCase() +
          "?",
        verify,
        units[(i + 4) % 12][8],
        units[(i + 9) % 12][8],
        check,
      ],
    ];
    return rows.map(([prompt, right, b, c, why], j) => {
      const key = (i + j) % 3,
        opts = [b, c];
      opts.splice(key, 0, right);
      return [
        "digital-" + (i + 1) + "-" + (j + 1),
        topic,
        digitalGoals[i * 4 + j],
        rule,
        example,
        make,
        "",
        prompt,
        opts,
        key,
        why,
      ];
    });
  },
);
// Independent revision prompts. The private instructor archive is never bundled.
const questions = [
  [
    "Who uses accounts to judge whether to offer trade credit?",
    "A supplier",
    "Only the payroll clerk",
    "A competitor setting its logo",
    "The supplier assesses the risk of delayed payment.",
  ],
  [
    "An estimate lacks adequate support. What should a preparer do?",
    "Seek reliable evidence",
    "Select the largest amount",
    "Ignore uncertainty",
    "A judgement needs a documented basis.",
  ],
  [
    "What ordinarily records receipt of ordered goods?",
    "Goods received note",
    "Sales forecast",
    "Payment reminder",
    "Receipt is a separate event from ordering.",
  ],
  [
    "A cash purchase of a machine increases which account by debit?",
    "Equipment",
    "Bank",
    "Revenue",
    "The equipment asset increases.",
  ],
  [
    "A £200 sale has a 10% trade discount. What is the net amount before tax?",
    "£180",
    "£190",
    "£220",
    "Deduct £20 from £200.",
  ],
  [
    "An exercise assumes 10% tax on £80 net. What is the gross price?",
    "£88",
    "£8",
    "£72",
    "Add £8 tax.",
  ],
  [
    "Inventory cost £70 and estimated net realisable value £62. Which is lower?",
    "£62",
    "£70",
    "£132",
    "The estimated recovery is £8 below cost.",
  ],
  [
    "FIFO uses ten units at £2 before five at £3. What do twelve units issued cost?",
    "£26",
    "£24",
    "£36",
    "Ten at £2 and two at £3.",
  ],
  [
    "Equipment carried at £450 sells for £500. What is the gain before costs?",
    "£50",
    "£450",
    "£950",
    "Deduct the carrying value from the proceeds.",
  ],
  [
    "Cost £900, residual £100, four years straight line. Annual charge?",
    "£200",
    "£225",
    "£250",
    "Allocate £800 over four years.",
  ],
  [
    "Ignoring prior losses, what is the increase from £70 to £95 on revaluation?",
    "£25",
    "£165",
    "£70",
    "Compare the revised value with the carrying value.",
  ],
  [
    "Which phase explores possible solutions before feasibility is demonstrated?",
    "Research",
    "Distribution",
    "Collection",
    "Exploration alone does not establish development criteria.",
  ],
  [
    "A £600 six-month policy has two months unused. What is prepaid?",
    "£200",
    "£100",
    "£400",
    "Two months of £100 remain.",
  ],
  [
    "Receivables are £2,000 and the closing allowance £80. Net amount?",
    "£1,920",
    "£2,080",
    "£80",
    "Subtract the allowance.",
  ],
  [
    "Which feature distinguishes a provision from a fixed invoice?",
    "Uncertain timing or amount",
    "A guaranteed profit",
    "A fixed payment date and amount",
    "The obligation is estimated.",
  ],
  [
    "Issuing 100 £1 shares at £1.40 each raises how much cash?",
    "£140",
    "£100",
    "£40",
    "Multiply the issue price by the number of shares.",
  ],
  [
    "A £7 bank charge has not reached the books. How does the book bank balance change?",
    "Falls £7",
    "Rises £7",
    "Stays the same",
    "The charge reduces cash.",
  ],
  [
    "A £60 credit note is absent from the purchases ledger. What happens to the payable when posted?",
    "Falls £60",
    "Rises £60",
    "Doubles",
    "The supplier has reduced the liability.",
  ],
  [
    "Which error can leave both trial balance totals equal?",
    "Complete omission",
    "One-sided debit",
    "A missing credit only",
    "Neither side was recorded.",
  ],
  [
    "A debit of £300 was posted as £30. What additional debit is needed?",
    "£270",
    "£330",
    "£30",
    "Correct the difference.",
  ],
  [
    "Opening receivables £90, receipts £60, closing £100. With no other changes, credit sales?",
    "£70",
    "£50",
    "£250",
    "Closing less opening plus receipts.",
  ],
  [
    "Opening capital £400, profit £100, drawings £40. Closing capital?",
    "£460",
    "£540",
    "£360",
    "Profit adds to capital and drawings reduce it.",
  ],
  [
    "Retained earnings £900, profit £200, dividends £75. Closing balance?",
    "£1,025",
    "£1,175",
    "£775",
    "Add profit and deduct dividends.",
  ],
  [
    "An event confirms a condition existing at year end. Which treatment merits consideration?",
    "Adjustment",
    "Automatic exclusion",
    "Recording as drawings",
    "The evidence concerns the reporting date.",
  ],
  [
    "Credit sales £900 and receivables increase £40, with no other changes. Cash collected?",
    "£860",
    "£940",
    "£40",
    "The increase remains uncollected.",
  ],
  [
    "How is depreciation treated when reconciling operating profit to cash indirectly?",
    "Add back the non-cash expense",
    "Deduct it twice",
    "Treat it as a receipt",
    "The expense reduced profit without a cash payment.",
  ],
  [
    "A buyer pays £700 for all net assets worth £600 at acquisition with no other adjustments. Goodwill?",
    "£100",
    "£600",
    "£1,300",
    "Consideration exceeds the identifiable net assets by £100.",
  ],
  [
    "A group company owes another group company £45. What happens on consolidation?",
    "Eliminate both reciprocal balances",
    "Double the receivable",
    "Keep only the liability",
    "The group does not owe itself.",
  ],
  [
    "Which subsidiary income period is included after a mid-year acquisition?",
    "The period under control",
    "Always the whole year",
    "Only the prior year",
    "Start at the date control is obtained.",
  ],
  [
    "What is 30% of an associate’s £500 post-acquisition profit?",
    "£150",
    "£350",
    "£500",
    "Multiply £500 by 0.30.",
  ],
  [
    "Current assets £300 and current liabilities £150. Current ratio?",
    "2 to 1",
    "1 to 2",
    "3 to 1",
    "Divide assets by liabilities.",
  ],
  [
    "A margin has fallen. What is a useful next step?",
    "Compare changes in prices and costs",
    "Assume fraud",
    "Ignore period length",
    "Investigate drivers before attributing cause.",
  ],
];
const faV2 = {
  skillfinch: "c90bf39cb6352d7d500f8bf02f8c3e1109beaebe4a7cc7fb75c6a49c63893bb5",
  unipathway: "577f165f88feddab3ece94a4ec29f6d4ecf33a00307a61011c2c4b3f6f36faa6",
};
const fingerprint = x => createHash("sha256").update(JSON.stringify(x)).digest("hex");
export function privateFA(org, source) {
  if (!["skillfinch", "unipathway"].includes(org))
    throw Error("Wrong institution");
  const c = validate(source, true);
  if(c.version===org+"-fa-2627.v2-draft"){
    if(fingerprint(c)!==faV2[org])throw Error("Recheck FA teaching edition");
    return c;
  }
  if (
    c.school !== schools[org] ||
    ![org + "-01", org + "-fa-2627"].includes(c.code) ||
    c.version !== org + "-fa-2627.v1-draft" ||
    c.count !== 8 ||
    c.classes.length !== questions.length ||
    c.classes.some((l, i) => l.ids.length !== 1 || l.ids[0] !== i)
  )
    throw Error("Unexpected FA edition");
  if (
    createHash("sha256").update(JSON.stringify(c.outcomes)).digest("hex") !==
    "2f79667986761ed198f117bb3fc6d04d0a5e48e2f64ef87335d91b1e5c39646c"
  )
    throw Error("Re-map FA assessment before changing outcomes");
  return { ...c, code: org + "-01" };
}
export function faBank(org, source) {
  const c = privateFA(org, source);
  if(c.version===org+"-fa-2627.v2-draft"){
    if(!Array.isArray(source.checks)||fingerprint(source.checks)!=="0ae1bb3889d31842e45dfc6d4aac531029f22bc1911d4e8d113c70b2752ba84c")
      throw Error("Supply the verified FA check bank separately");
    return source.checks.map(({lesson,...item})=>({...item,outcome:c.outcomes[lesson]}));
  }
  return questions.map(([prompt, right, b, d, why], i) => {
    const options = [b, d],
      key = i % 3;
    options.splice(key, 0, right);
    return { prompt, options, key, why, outcome: c.outcomes[i] };
  });
}
export function specialCourse(org, id, source) {
  if(airPlans.some(([key])=>key===id))return airCourse(org,id);
  if (id === "fa2627") return privateFA(org, source);
  if (id === "year") return annual(org);
}
