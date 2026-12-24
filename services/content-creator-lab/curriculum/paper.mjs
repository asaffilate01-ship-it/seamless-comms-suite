// Independent practice only. Objective answers are recoverable from the offline page.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const data = `A business has assets of £82,000 and liabilities of £31,000. What is equity?|£51,000|£113,000|£31,000|Subtract the obligations from the resources.
The owner adds £4,000 cash to a sole trade. Which element increases alongside cash?|Capital|Sales|Expenses|A contribution from the owner is financing.
A company buys a van on credit for business use. Which account receives the debit?|Vehicles|Payables|Revenue|Recognise the asset and the corresponding liability.
A customer pays £340 against a previous invoice. Which account is credited?|Trade receivables|Sales|Bank|Settlement reduces the customer balance.
A supplier issues a £60 credit note for returned goods. What happens to the outstanding supplier balance?|It falls £60|It rises £60|It is unaffected|The liability falls when the credit is accepted.
Which document usually requests payment from a credit customer?|Sales invoice|Purchase order|Bank statement|An invoice describes the sale and payment due.
A ledger contains 8 units at £15 then 6 units at £18. Five are sold. Under FIFO, what is closing inventory?|£153|£75|£162|Three earlier units at £15 plus six later units at £18 remain.
A batch costs £800. Estimated proceeds are £910 with £160 of necessary selling costs. What carrying amount is appropriate?|£750|£800|£910|Net realisable value is £750, below cost.
Opening inventory £1,800, purchases £7,100 and closing inventory £2,300. What is cost of sales?|£6,600|£7,600|£8,900|Start with goods available and deduct those still held.
A machine costs £15,000, residual £3,000, useful life six years. What is annual straight-line depreciation?|£2,000|£2,500|£3,000|Allocate the £12,000 depreciable amount over six years.
An asset opens the year at £8,000 carrying amount. Reducing balance rate is 25%. What is the closing amount?|£6,000|£2,000|£7,500|Charge one quarter of opening carrying amount.
Equipment with a £3,100 carrying amount sells for £2,750. What is the outcome?|£350 loss|£350 gain|£2,750 gain|Proceeds fall short of carrying amount.
An annual £960 premium paid on 1 September covers twelve months. How much remains prepaid on 31 December?|£640|£320|£960|Eight months remain at £80 each.
December services of £175 will be billed in January. Which liability arises at December close?|Accrual|Prepayment|Share capital|The business has already consumed the service.
Opening wages payable £220, cash paid £4,000 and closing wages payable £380. What is wages expense?|£4,160|£3,840|£4,380|Deduct the prior period liability paid and add the new unpaid amount.
Receivables are £30,000. An allowance of 3% is required. What is the net amount?|£29,100|£30,900|£900|Deduct the required £900 allowance.
An existing allowance is £400. Required closing allowance is £650. With no other movements, what additional charge is needed?|£250|£650|£1,050|Only the increase is charged.
An unrecorded £18 bank fee appears on the statement. Which correction is needed?|Debit fees and credit bank|Debit bank and credit fees|No entry|The fee reduces cash and creates expense.
A payment is in the ledger but has yet to clear. How should it be treated?|Reconciliation timing item|Post the expense again|Recognise new income|The existing posting is valid.
Which error normally leaves a trial balance in balance?|Complete omission|Missing one debit|Credit entered as debit only|Both sides of an omitted entry are absent.
Debits total £13,900 and credits total £14,050. Which temporary suspense balance restores equality?|£150 debit|£150 credit|£300 debit|Debits are short by £150.
A £460 payment for repairs was capitalised by mistake. Ignore depreciation. How is profit affected before correction?|Overstated £460|Understated £460|Unchanged|An expense has been omitted from profit.
A supplier account opens at £800. New credit purchases £2,500 and payments £2,100 follow. What is owed?|£1,200|£400|£5,400|Opening balance plus purchases less payments.
Cash sales are £2,000, credit sales £5,000 and returns £400. What is net revenue?|£6,600|£7,400|£4,600|Deduct returns from both types of sales combined.
A business has revenue £50,000 and gross profit £15,000. What is gross margin?|30%|42.86%|70%|Divide gross profit by revenue.
Current assets £42,000 and current liabilities £21,000 give what current ratio?|2 to 1|0.5 to 1|21 to 1|Divide current assets by current liabilities.
Current assets £60,000 include inventory £24,000. Current liabilities are £18,000. What is the quick ratio using inventory as the only exclusion?|2 to 1|3.33 to 1|1.33 to 1|Liquid current assets are £36,000.
Annual credit sales total £365,000 and closing receivables £40,000. Use the closing balance and 365 days. What is the collection period?|40 days|9.125 days|25 days|Receivables divided by annual credit sales times 365.
What cash flow category typically includes a purchase of production equipment for cash?|Investing|Financing|No cash flow|Buying long-term operating assets is an investing activity.
A company receives cash from issuing ordinary shares. Which cash flow category applies?|Financing|Investing|Operating|The transaction raises equity finance.
Profit includes £900 depreciation. How is it treated in an indirect operating cash reconciliation?|Add back £900|Deduct £900 again|Treat as a new share issue|It reduced profit without a current cash payment.
Receivables increase £1,300 with no other relevant movements. What operating cash adjustment is needed under the indirect method?|Deduct £1,300|Add £1,300|None|More sales remain uncollected.
A parent controls 80% of the ordinary voting shares in a subsidiary. What percentage belongs to other shareholders?|20%|80%|100%|The remainder is the non-controlling interest.
Parent revenue £92,000 and subsidiary revenue £48,000 include £7,000 of sales between them. What is group revenue?|£133,000|£140,000|£147,000|Remove sales internal to the group once.
Goods costing £2,000 are transferred internally for £2,600. One quarter remains in group inventory. What profit must be eliminated from inventory?|£150|£600|£650|One quarter of the £600 internal profit remains unrealised.`;
export const questions = data.split("\n").map((line, i) => {
  const [prompt, a, b, c, why] = line.split("|"),
    options = [b, c],
    key = Number("12002121010220211020102112021001201"[i]);
  options.splice(key, 0, a);
  return { prompt, options, key, why };
});
export const long = [
  [
    "Prepare a statement of profit or loss",
    "A shop has revenue £82,000, returns £2,000, opening inventory £7,000, purchases £43,000 and closing inventory £10,000. Wages paid £12,000 exclude £600 due. Rent paid £9,000 includes £1,500 for next year. Equipment cost £20,000 with no residual value and a five-year life. Charge a full year of straight-line depreciation. Ignore tax and finance costs. Calculate net revenue (2), cost of sales (3), gross profit (2), corrected wages, rent and depreciation (6) and operating profit (2).",
    "Net revenue £80,000. Cost of sales £40,000. Gross profit £40,000. Wages £12,600. Rent £7,500. Depreciation £4,000. Operating profit £15,900. For each two-mark step give one method and one result mark. Give one mark per correct inventory or purchase term. Allow consistent follow-through.",
  ],
  [
    "Consolidate a trading group",
    "A parent owns its subsidiary in full for the year. Parent revenue is £160,000, subsidiary revenue £90,000. Their recorded costs of sales are £100,000 and £60,000. Parent sales include goods sold to the subsidiary for £20,000 at an original cost of £15,000. The subsidiary still holds 40% of them. Combined closing inventory is £35,000. Calculate group revenue (3), internal profit (2), unrealised profit (2), corrected inventory (2), group cost of sales (4) and gross profit (2).",
    "Revenue £230,000. Transfer profit £5,000. Unrealised £2,000. Inventory £33,000. Cost of sales £142,000 from £160,000 less £20,000 plus £2,000. Gross profit £88,000. Award revenue marks for combining, eliminating and result. Award cost marks for combining, eliminating, adding unrealised profit and result. Other steps earn method and result marks. Allow consistent follow-through.",
  ],
];
export function paper() {
  const items = questions
    .map(
      (q, i) =>
        "<fieldset><legend>" +
        (i + 1) +
        ". " +
        q.prompt +
        "</legend>" +
        q.options
          .map(
            (x, j) =>
              "<label><input type=radio name=q" +
              i +
              " value=" +
              j +
              "> " +
              x +
              "</label>",
          )
          .join("") +
        "<output></output></fieldset>",
    )
    .join("");
  return `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Reporting and group accounts • Practice 01</title><style>body{background:#eef2fa;color:#172741;font:17px/1.6 system-ui;max-width:820px;margin:auto;padding:4vw}h1{line-height:1.1;font-size:clamp(30px,5vw,50px)}fieldset,section{border:1px solid #d6dae8;border-radius:14px;background:white;padding:20px;margin:24px 0;min-width:0}legend,output{font-weight:650;background:white;padding:8px;border-radius:6px}output:empty{display:none}label,output{display:block;padding:10px}label:hover{background:#edf5ff}textarea{width:100%;min-height:12em;font:inherit}nav{position:sticky;top:0;background:#142452;color:white;padding:12px;border-radius:12px}button{color:white;background:#4941ac;padding:12px;font:inherit;border:0;border-radius:10px;margin:4px}#result{color:#14385b}@media print{nav,button{display:none}fieldset{break-inside:avoid}}</style>
 <small>INDEPENDENT ACCOUNTING PRACTICE / 01</small><h1>Reporting and group accounts</h1>
 <p>Original practice for learners studying financial accounting. Unofficial, unmoderated and unsuitable for secure assessment. Allow two hours as a study target. Work in pounds sterling. No data leaves this device. Save your work before closing.</p>
 <nav aria-live="polite">0 / 35 answered</nav><h2>Part A · 70 marks</h2>Choose one response per item. Each correct response earns two practice marks.
 ${items}<h2>Part B · 30 marks</h2>${long.map(([t, q], i) => "<section><h3>" + (36 + i) + ". " + t + "</h3><p>" + q + '</p><textarea aria-label="' + t + '" placeholder="Show calculations and explain adjustments"></textarea></section>').join("")}
 <button id=mark>Check Part A</button><button id=save>Save responses for tutor</button><output id=result aria-live=polite></output>
 <script>
 const keys=${JSON.stringify(questions.map((q) => [q.key, q.why]))},sets=Array.from(document.querySelectorAll('fieldset')),read=()=>sets.map(s=>s.querySelector(':checked')?.value??'')
 document.onchange=(event)=>{if(event.target.type!=='radio')return;document.querySelector('nav').textContent=read().filter(x=>x!=='').length+' / 35 answered';document.querySelector('#result').textContent='';sets.forEach(s=>s.querySelector('output').textContent='')}
 document.querySelector('#mark').onclick=()=>{let points=0;read().forEach((v,i)=>{const right=v===String(keys[i][0]);if(right)points+=2;sets[i].querySelector('output').textContent=v===''?'Unanswered':(right?'Correct. ':'Review. ')+keys[i][1]});document.querySelector('#result').textContent=points+' / 70 practice marks. Part B requires tutor review. No final grade.'}
 document.querySelector('#save').onclick=()=>{let a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify({paper:'Independent reporting 01',selections:read().map((s,n)=>s===''?null:sets[n].querySelectorAll('label')[Number(s)].textContent.trim()),written:Array.from(document.querySelectorAll('textarea'),t=>t.value)},null,2)],{type:'application/json'}));a.download='accounting-responses.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
 </script></html>`;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = process.argv[2];
  writeFileSync(join(root, "Practice", "Accounting-Practice.html"), paper());
  writeFileSync(
    join(root, "Staff", "Accounting-Key.txt"),
    [
      "Original practice 01. Verify against submitted work. Recalculate independently. No official result.",
      ...questions.map(
        (q, i) => i + 1 + ". " + q.options[q.key] + " — " + q.why,
      ),
      ...long.map(([title, , key]) => title + "\n" + key),
    ].join("\n\n"),
  );
}
