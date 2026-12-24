// Original workshop cases. Each record includes an independent check and follow-up.
export const extraPlans = [
  [
    "finance",
    "Financial accounting skills clinic",
    "skillfinch unipathway",
    "stock asset accrual profit cash group ratio",
    "Independent FA preparation • scope review pending",
  ],
  [
    "controls",
    "Bookkeeping controls clinic",
    "skillfinch unipathway",
    "credit ledger bank trial",
    "Independent AAT practice • scope review pending",
  ],
  [
    "projects",
    "Managing a small project",
    "skillfinch unipathway aldermere",
    "scope risk deliver",
    "Project management fundamentals • independent practice",
  ],
  [
    "team",
    "Leading a team",
    "skillfinch unipathway aldermere",
    "role feedback training",
    "People practice • independent professional development",
  ],
  [
    "ai",
    "AI literacy at work",
    "skillfinch unipathway stemcoach",
    "evidence privacy evaluate",
    "Independent AI literacy",
  ],
  [
    "serviceops",
    "Hospitality operations",
    "skillfinch unipathway",
    "capacity margin reserve",
    "Hospitality business skills",
  ],
  [
    "networks",
    "Networking essentials",
    "unipathway skillfinch stemcoach",
    "connect latency throughput",
    "Independent technology preparation",
  ],
  [
    "urdu",
    "کاروباری اردو",
    "unipathway",
    "urmail urtime urreply",
    "Urdu workplace communication",
  ],
];
export const extend = {
  coding: "branch list test",
  english: "argument comparetext speaking",
  algebra: "linear roots graph",
  catering: "trace change",
  records: "quote amend",
  storage: "access cost",
  service: "assist transfer",
  returns: "weights recovery",
  language: "termin nachricht",
  debrief: "reflect target",
};
// Columns: key, topic, goal, principle, model, application, checkpoint, correct, two distractors, reasoning, follow-up, criteria.
const rows = `stock|Closing inventory|Apply the lower of cost and net realisable value.|Compare cost with the expected selling price less completion and selling costs for each item.|A unit costs £30 and could sell for £34 after £7 of further costs. Carry it at £27.|Make a table for 12 units costing £50 each. Selling price is £54 with £9 selling costs.|What is the total carrying value?|£540|£600|£648|The recoverable £45 per unit is below cost.|Recalculate if selling costs fall to £2.|Use £50 per unit, £600 total. Do not write up beyond cost.
asset|Depreciation|Calculate straight-line depreciation for part of a year.|Allocate cost less residual value over useful life. Start when available for use.|Equipment costing £9,000 with £1,000 residual value over four years costs £2,000 a year.|A machine costing £14,000 has a £2,000 residual value and a six-year life. It is ready on 1 July. Work to 31 December.|What is the six-month charge?|£1,000|£2,000|£1,167|The annual charge of £2,000 is halved.|Prepare the first two year-end carrying values.|£13,000 and £11,000 if estimates remain unchanged.
accrual|Unbilled expenses|Record an expense incurred before the invoice arrives.|Recognise the amount consumed in the period and the outstanding obligation.|December cleaning of £180 billed in January gives a debit to cleaning and credit to accruals in December.|The last three weeks of December cost £95 per week. No invoice has arrived. Draw the two accounts.|How much should be accrued?|£285|£95|£0|Three weeks of work have been received.|Explain profit and liabilities if the accrual is omitted.|Profit is £285 too high and liabilities are £285 too low.
profit|Income statement|Reconcile gross profit with operating profit.|Revenue less cost of sales gives gross profit. Deduct operating expenses next.|Revenue £2,000, goods sold £1,100 and admin £300 produce £900 gross and £600 operating profit.|Build a statement using sales £8,000, opening inventory £900, purchases £4,300, closing inventory £700 and overheads £1,200.|What is operating profit?|£2,300|£3,500|£2,100|Cost of sales is £4,500. Gross profit is £3,500.|Show the effect of overstating closing inventory by £100.|Reported cost of sales falls £100 and profit rises £100.
cash|Profit and cash|Explain a working capital adjustment.|A rise in trade receivables generally means some recognised revenue remains uncollected.|Sales £900 with receivables rising £200 imply £700 collected if there are no other movements.|Opening receivables £400, credit sales £2,100 and closing receivables £650. Reconcile receipts with no other movements.|How much cash was collected?|£1,850|£2,350|£2,100|Opening balance plus sales less closing balance equals receipts.|Model a closing balance of £500.|£2,000 collected and a £100 increase in receivables.
group|Group trading|Eliminate sales within a wholly owned group.|Combine parent and subsidiary revenues, then remove internal sales. Consider inventory profit separately.|Parent revenue £9,000 includes £800 sold to its subsidiary. Subsidiary revenue £4,000 gives £12,200 group revenue.|Parent sales £40,000 include £5,000 sold to the subsidiary. Subsidiary sales are £19,000. All goods were resold externally.|What is consolidated revenue?|£54,000|£59,000|£49,000|Remove the £5,000 internal sale once.|Explain the change if half the goods remain unsold and total internal profit is £1,000 at a uniform margin.|Revenue elimination remains £5,000. Eliminate £500 unrealised profit from group inventory and profit.
ratio|Interpreting margins|Compare a profit margin with a markup.|Margin divides profit by sales. Markup divides profit by cost.|A £75 item sold at £100 has 25% margin and 33.33% markup.|A café sells a bundle for £40 with direct costs of £28. Label each denominator.|What is its gross margin?|30%|42.86%|70%|£12 divided by £40 is 30%.|Find the price needed for a 20% margin at £28 cost.|£35 because cost is 80% of sales.
credit|Credit notes|Reduce a receivable for returned goods.|A credit note reduces the original sale and amount owed. Ignore tax in this case.|A customer owes £450. A £40 allowance reduces the balance to £410.|Prepare a ledger for a £900 invoice, a £120 credit note and receipt of £500.|What remains due?|£280|£520|£400|Deduct both the allowance and the receipt.|Show the balance if the credit note is duplicated.|£160, understated by £120. Trace both references.
ledger|Reconcile a control account|Check a summary against individual customer accounts.|Agree totals before investigating the underlying differences. Do not force balances to agree.|Individual balances £220 and £140 total £360. A control of £390 exceeds them by £30.|The control shows £940. Customer balances are £200, £340 and £320.|What is the discrepancy?|£80|£120|£0|The individual balances total £860.|Explain the correction if an £80 invoice appears in the control only.|Post to the correct customer account after checking the source. Avoid duplicating the control entry.
bank|Bank reconciliation|Separate a missing fee from a timing difference.|Record bank transactions missing from the ledger. Keep genuine timing items on a reconciliation.|A cash book of £910 missing a £10 bank charge becomes £900.|Cash book £1,230 lacks a £30 fee. A £100 payment already recorded has yet to clear. The statement shows £1,300.|What is the corrected cash book?|£1,200|£1,100|£1,300|Only the fee needs a cash-book entry.|Reconcile from the bank statement and explain the outstanding payment.|£1,300 less £100 equals £1,200. Do not post the payment twice.
trial|Suspense and correction|Identify a missing side in a trial balance.|Trace the actual posting before using a correcting journal.|A £60 bank debit with no matching credit makes debits £60 higher.|Debits total £4,150 and credits £4,000. A sale was debited to bank but the sales credit was omitted. No suspense entry was made.|What is missing?|£150 sales credit|£150 bank debit|£300 sales credit|The missing credit equals the difference.|Show the correction if a temporary £150 suspense credit had already been posted.|Debit suspense £150 and credit sales £150. Confirm suspense clears.
branch|Conditional logic|Implement an inclusive threshold.|Check values immediately below, at and above the threshold.|A free pass requires points >= 8. Seven fails and eight succeeds.|Write a function returning whether a whole-number score reaches 12. Trace 11, 12 and 13.|Which expression includes 12?|score >= 12|score > 12|score == 13|Equality matters at the threshold.|Add an upper bound of 20 and test 21.|Use 12 <= score <= 20. The value 21 is rejected.
list|Filtering a list|Preserve valid zero readings.|Missing values and a recorded zero have different meanings.|For [0, None, 2], filtering with is not None keeps 0 and 2.|Filter [None, 0, 3, 6] and compute the mean of valid values.|What is the mean?|3|4.5|2.25|Three values sum to nine.|Handle a list containing only None.|Return an explicit missing result before dividing. Test both cases.
test|Testing a function|Detect a boundary defect with a repeatable test.|An assertion compares a predicted result against the observed result.|An assertion that double(3) equals 6 tests an ordinary input.|A function returns x + x for positive inputs and 1 otherwise. Specify doubling for all integers.|Which input exposes the defect?|0|3|10|Zero should return zero.|Correct the function and provide three tests.|Return 2*x. Include a negative integer, zero and a positive integer.
argument|Planning an argument|State a position and acknowledge a limitation.|A persuasive paragraph links a claim to a reason and example.|A later library closing time could help shift workers, although staffing costs might rise.|Plan an essay on whether evening classes should be free. Write one claim, two reasons and a counterargument.|Which phrase introduces a concession?|Although|Therefore|For example|A concession recognises a competing point.|Write a 250-word response and underline your position.|Review relevance, development and clarity. Do not issue an official band.
comparetext|Reading for evidence|Distinguish contradiction from missing information.|Only conclude that a statement is false if the passage contradicts it.|A centre opens at nine on weekdays. The fee on Saturday is unspecified.|Read this statement. The library lends laptops for three days. Tablets are available on site only.|Laptops are free to borrow. What does the passage establish?|Not stated|Definitely true|Definitely false|Availability does not establish cost.|Write one supported and one contradicted statement.|Three-day laptop loans are supported. Taking tablets home contradicts the passage.
speaking|Develop a spoken answer|Move from a short opinion to a reasoned example.|Give an answer, add a reason and illustrate it naturally.|I prefer mornings because it is quiet. Yesterday I finished a report before breakfast.|Explain a useful skill for one minute. A partner asks a follow-up question.|What directly supports an opinion?|A relevant example|A memorised greeting|An unrelated statistic|The example shows how the opinion applies.|Repeat the answer using a different example.|Comment on clarity, cohesion and relevance. Do not penalise accent itself.
linear|Solve linear equations|Apply inverse operations to both sides.|Maintain equality by doing the same thing to each side.|For 2x + 3 = 11, subtract 3 then divide by 2 to get 4.|Solve 3x − 5 = 16 and substitute your value.|What is x?|7|11|3|Add five to obtain 21 then divide by three.|Solve 4x + 6 = 2x + 18.|Collect terms to get 2x = 12 and verify x = 6.
roots|Repeated roots|Recognise a perfect square.|A repeated linear factor gives one distinct zero.|x² + 6x + 9 equals (x + 3)².|Factorise x² − 10x + 25 and sketch its intercept.|How many distinct roots are there?|One|Two|None|The same factor occurs twice.|Explain why the graph touches the axis at x = 5.|The square is nonnegative and reaches zero at 5.
graph|Gradient and intercept|Calculate a line from two coordinates.|Divide vertical change by horizontal change.|From (1, 4) to (3, 10), gradient is 6 divided by 2, giving 3.|Use (2, 7) and (5, 13) to find the line.|What is the gradient?|2|3|6|Change in y is 6 and change in x is 3.|Find the intercept and predict y when x = 9.|Intercept 3. The prediction is 21.
trace|Trace a menu item|Link a fictional batch to its records.|Use the batch reference to match a delivery to the supporting record. Escalate uncertainty.|Two identical packs have different batch codes. A photograph of the front alone cannot identify the delivery.|Match batch J2 to a delivery log containing J1 on Monday and J2 on Tuesday.|What establishes the match?|Batch reference|Package colour|Shelf position|Appearance can be shared across batches.|Design a fictional discrepancy record for an unreadable code.|Record the affected item, time, issue and escalation. Qualified review required.
change|Shift handover|Communicate an unresolved change without guessing.|A handover should identify the outstanding decision and the person responsible.|The incoming supervisor reads back the reference to a pending menu check.|Write a short handover for an ingredient change still awaiting verification.|What confirms understanding?|Read-back of the unresolved issue|Silence|A guessed ingredient list|Read-back reveals misunderstandings.|Write an example of how a replacement record is identified.|Include item, version, decision owner and confirmation. Follow local procedure.
quote|Reported speech|Attribute a statement accurately.|Distinguish direct words from a summary and from observation.|A fictional person says “I would like a quieter seat.” The note records the request without inferring a diagnosis.|Compare a reported request for rest with a claim that the person is unwell.|What can be recorded directly?|The request for rest|An assumed illness|A guessed motive|The person made a request. A diagnosis has not been established.|Draft a fictional record with action and time.|Require an explicit source and factual detail only.
amend|Correcting records|Explain the purpose of an amendment history.|A correction should preserve the earlier entry and explain the change under local policy.|The author adds a dated correction when the fictional appointment time is confirmed.|Design a correction entry for a transcription error from 10 am to 11 am.|What is important to preserve?|Original entry and reason|Only the new time|An invented signature|A reviewer needs the history.|Explain how a second person could verify the correction.|Reference the authorised source, time, role and reason.
access|Role-based access|Choose permissions for a shared classroom.|Give each role only the capabilities needed for its work.|A learner reads their worksheet while an assessor has a separate private key.|Build a permissions matrix for an author, a learner and a reviewer.|Who should see unpublished marking notes?|Assigned reviewer|All visitors|Any learner|Review requires specific authority.|Show what changes when a tutor leaves.|Remove unnecessary access and retain appropriately scoped audit evidence.
cost|Budget a cloud workshop|Estimate a fictional lab bill.|Multiply metered use by unit cost before applying a budget limit.|Ten workstations at £0.20 per hour for two hours cost £4.|Calculate the projected cost of 25 labs at £0.40 an hour for three hours. No live services.|What is the total?|£30|£10|£75|25 times 0.40 times three equals 30.|Compare a two-hour limit with the original plan.|£20 with £10 saved. Identify automatic shutdown and billing checks.
assist|Accessible passenger information|Offer a clear alternative format.|Ask about the preferred method instead of assuming the person’s needs.|An announcement is paired with a written message containing the same verified training details.|Present a fictional desk change in writing and verbally. Check the details agree.|Which detail must be consistent?|Confirmed desk identifier|Font style|Speaker voice|A different identifier changes the instruction.|Create a short, accessible update and ask a peer to repeat the information.|Assess clarity and consistency only. No operational authority.
transfer|Escalate an uncertain connection|Distinguish confirmed information from a request for assistance.|Do not promise an outcome that has not been authorised.|A fictional connection query is referred to the designated exercise lead for confirmation.|Prepare a handover when two classroom timetable cards disagree.|Which response is appropriate?|Request verification|Promise the connection|Choose a time at random|The exercise lead owns the confirmation.|Draft an update acknowledging uncertainty.|Require an identified source and no implied travel guarantee.
weights|Portfolio weights|Calculate a weighted return for a synthetic portfolio.|Weight each fictional return by its starting allocation.|Equal holdings returning 4% and 0% produce 2% before costs.|Model a 60% weight returning 10% and 40% returning −5%.|What is the aggregate return?|4%|2.5%|5%|Six percentage points less two gives four.|Repeat with the weights reversed.|Four points less three gives 1%. Fictional exercise only.
recovery|Recovering a loss|Identify the base in a percentage calculation.|The new base after a loss is smaller.|A fall from 50 to 40 requires a gain of 10 on 40 to recover.|Calculate the recovery after a decline from 120 to 90.|What gain restores 120?|33.33% approximately|25%|30%|Divide 30 by 90.|Explain why a 25% rise is insufficient.|90 multiplied by 1.25 is 112.50. No investment recommendation.
termin|Termine vereinbaren|Einen Termin eindeutig bestätigen.|Nennen Sie Tag, Datum, Uhrzeit und Ort.|Wir treffen uns am 5. März um 10 Uhr im Raum drei.|Formulieren Sie eine Einladung für den 7. April um 14 Uhr in Berlin.|Welche Angabe bezeichnet die Uhrzeit?|Um 14 Uhr|Am 7. April|In Berlin|Die Präposition um steht hier vor der Uhrzeit.|Verschieben Sie das Treffen auf 15 Uhr und bitten Sie um Bestätigung.|Neue Uhrzeit, Datum und Bitte um Rückmeldung prüfen.
nachricht|Eine Absage schreiben|Einen Alternativtermin anbieten.|Eine höfliche Absage enthält eine kurze Erklärung und einen neuen Vorschlag.|Leider kann ich am Montag nicht kommen. Passt Ihnen Dienstag?|Schreiben Sie eine kurze Absage für eine Besprechung am Freitag.|Welche Formulierung ist ein Vorschlag?|Wie wäre es am Montag?|Vielen Dank.|Guten Morgen.|Eine Frage bietet eine Alternative an.|Verfassen Sie eine Antwort mit einer anderen Uhrzeit.|Höflichkeit, Verständlichkeit und genaue Zeit prüfen.
reflect|Reflective listening|Confirm a learner’s account without making a judgement.|Repeat the main point and invite correction before agreeing the next goal.|A learner says instructions felt rushed. The tutor asks whether a slower briefing would help.|In a stationary discussion, practise two neutral follow-up questions.|Which question invites clarification?|Which part felt rushed?|Why did you fail?|You understand now, right?|An open question invites detail.|Write a fictional summary and mark unresolved items.|Distinguish learner comment from instructor evidence.
target|Agree a learning goal|Make a reflection observable.|Describe what will be demonstrated under instructor supervision.|A learner agrees to explain a route diagram before a supervised lesson.|Use a paper map to identify two features to discuss with the instructor.|Which is measurable?|Label two map features|Be more confident|Get everything right|The count can be checked.|Write a review question for the next lesson.|Use a specific classroom task and no declaration of driving competence.`;
const additions = `scope|Scope control|Describe an accepted deliverable.|State what is included, excluded and testable.|A booking page must issue a reference. Online payment is excluded.|Write acceptance conditions for an event calendar with date filtering only.|Which condition can be tested?|Only chosen dates appear|The page feels perfect|Everyone is impressed|A specified input has a visible expected result.|Write one exclusion and a change request.|Check the boundary and require approval before expanding it.
risk|Risk planning|Separate a future uncertainty from a current issue.|A risk may happen. An issue already exists.|A possible room closure is a risk. A confirmed closure is an issue.|Make a register for a possible late delivery with an owner and response.|What changes when the deadline passes without delivery?|It becomes an issue|It disappears|It becomes a benefit|The event is now real.|Write a decision log for using an alternative supplier.|Include trigger, authority, impact and next check.
deliver|Project handover|Verify an output before acceptance.|Agreement should refer to evidence against defined criteria.|A room plan is checked against attendance and access needs before sign-off.|Test a fictional event calendar using two valid dates and a date with no sessions.|Which evidence supports acceptance?|Dated test results|A verbal prediction|An unfinished plan|Recorded observations can be reviewed.|Write a handover with one unresolved defect.|Distinguish accepted items from open defects and name a decision owner.
role|Role clarity|Identify ownership of a recurring task.|Separate the person doing work from the person authorised to accept it.|An assistant prepares a rota and the manager confirms coverage.|Map preparation, verification and approval of an induction schedule.|What prevents conflicting approvals?|A named decision owner|No deadline|Several anonymous approvers|Clear accountability resolves ambiguity.|Write a vacancy cover plan for a fictional team.|Identify a delegate, limits and handback.
feedback|Constructive feedback|Use observed evidence in a development conversation.|Describe an event, its effect and a practical next step.|Two meeting notes arrived after the deadline, delaying review. Agree a reminder.|Replace a judgement about motivation with a dated example and an open question.|Which phrase describes observable behaviour?|Two updates were late|You never care|You are unreliable|The count can be verified.|Write an agreed action with a follow-up date.|Use respectful language, specific evidence and a review point.
training|Training evaluation|Compare performance before and after practice.|Use comparable tasks and note other possible explanations.|Scores improved from 6 to 8 out of 10 after a workshop. The change alone does not prove causation.|A team resolves 12 of 20 cases before training and 16 of 20 after.|What is the change in percentage points?|20|4|33|80% minus 60% gives 20 points.|Explain a limitation if later cases were easier.|Task difficulty may explain the change. Suggest matched cases.
evidence|Verify AI claims|Trace an assertion back to supplied data.|Treat generated output as a draft and verify each checkable statement.|A generated report says 30 learners attended. The register records 30 bookings but 24 arrivals.|Compare a claim of 100% attendance with 24 arrivals from 30 bookings.|What was attendance?|80%|100%|60%|24 divided by 30 equals 0.8.|Write a corrected two-sentence report without guessing reasons.|State the denominator and flag unknown causes.
privacy|Choose appropriate inputs|Use synthetic examples for classroom drafting.|An invented example can teach a format without transferring personal records.|A fictional learner X receives feedback on a made-up essay.|Design a prompt for a practice email using fictional products and no contact details.|What belongs in this workshop prompt?|A fictional case|A real learner file|A private customer message|The exercise only needs a structure.|Rewrite a draft prompt containing unnecessary identifiers using placeholders.|Remove identifiable details and avoid unauthorised uploads.
evaluate|Evaluate a model response|Compare two drafts using explicit criteria.|Define the test before comparing model answers.|A concise but inaccurate date fails the accuracy test even if the writing is fluent.|Score two fictional reports against accuracy, clarity and missing evidence. Use 0 or 1 for each.|Which score should block a factual release?|Zero for accuracy|One for clarity|One for evidence|Readable errors remain errors.|Document one unresolved disagreement for human review.|Keep both drafts and explain the evidence behind the decision.
capacity|Plan service capacity|Estimate covers under a stated constraint.|Capacity depends on seats, turns and operating limits.|Twenty seats filled twice serve 40 covers if all seats are used.|Model 32 seats with two turns and average occupancy of 75%.|How many covers are expected?|48|64|24|32 times two times 0.75 equals 48.|Compare with one full turn.|32 covers, a reduction of 16 from the original expectation.
margin|Menu costing|Calculate contribution before fixed costs.|Subtract variable costs from the selling price using consistent tax assumptions.|A £10 meal with £4 variable costs contributes £6 before fixed costs.|An example dish sells for £12 excluding tax. Ingredients cost £4 and packaging costs £1.|What is the unit contribution?|£7|£8|£5|Both variable costs are deducted.|Calculate how many sales cover £140 of fixed cost at that contribution.|20 sales. State assumptions and distinguish contribution from profit.
reserve|Resolve duplicate bookings|Reconcile duplicate references before changing capacity.|One customer may make several genuine reservations. Match unique references.|A copied booking with the same ID is flagged before changing the seating plan.|A fictional list shows R1 for four, R2 for two and R1 again for four. Verify that R1 is a duplicate.|How many covers after verification?|6|10|4|Count the confirmed reservation once.|Write a change log and confirm the resulting seat requirement.|Retain the evidence and show the correction.
connect|Network diagrams|Distinguish endpoints from infrastructure.|An endpoint consumes a service. A switch links devices on a local network.|A laptop and printer connect to a classroom switch.|Draw a network with two laptops, one printer and one switch. Use fictional labels.|How many endpoints are shown?|Three|Four|One|The switch is infrastructure.|Explain where a second printer would appear.|Add an endpoint and a link without altering existing devices.
latency|Latency and time|Convert milliseconds into seconds.|Delay and transfer rate measure different properties.|Four consecutive waits of 50 milliseconds total 0.2 seconds.|A fictional app performs five sequential requests with an 80 ms wait each. Ignore processing.|What is the total wait?|0.4 seconds|4 seconds|0.08 seconds|400 milliseconds is 0.4 seconds.|Compare a single combined request under the same assumptions.|One 80 ms wait saves 320 ms. State the idealisation.
throughput|Transfer rate|Calculate ideal transfer duration.|Convert bytes to bits before dividing by bits per second.|A 10 MB file is 80 megabits in decimal units. At 20 Mbps it takes four seconds before overhead.|Estimate the ideal time for 25 MB at 10 Mbps.|What is the result?|20 seconds|2.5 seconds|200 seconds|25 times eight divided by ten is 20.|Repeat at half the rate and discuss overhead.|40 seconds ideally. Real transfers can take longer.
urmail|رسمی درخواست|مختصر اور واضح درخواست لکھیے۔|سلام کے بعد مقصد اور مطلوبہ معلومات بیان کریں۔|محترم جناب، براہ کرم اگلی کلاس کا وقت بتا دیں۔|دو سطروں میں کورس کی فیس دریافت کریں۔|کون سا جملہ درخواست ہے؟|براہ کرم فیس بتا دیں۔|آج پیر ہے۔|میں گھر پر ہوں۔|براہ کرم سے مؤدبانہ درخواست ظاہر ہوتی ہے۔|کلاس کے مقام کے بارے میں ای میل لکھیے۔|سلام، واضح سوال اور اختتام دیکھیں۔
urtime|وقت کی تصدیق|ملاقات کا وقت واضح طور پر لکھیے۔|دن اور وقت دونوں کا ذکر کریں۔|ہم منگل کو صبح دس بجے ملیں گے۔|بدھ کی دوپہر دو بجے کی دعوت لکھیے۔|کون سا لفظ دن ظاہر کرتا ہے؟|بدھ|دوپہر|بجے|بدھ ہفتے کا ایک دن ہے۔|وقت تبدیل کرنے کی درخواست لکھیے۔|پرانا اور نیا وقت واضح کریں۔
urreply|جوابی پیغام|درخواست کا مناسب جواب دیجیے۔|پہلے سوال کا جواب دیں اور پھر اگلا قدم بیان کریں۔|جی، نشست دستیاب ہے۔ اپنا فارم جمع کرائیں۔|داخلے سے متعلق ایک فرضی پیغام کا جواب تیار کریں۔|اگلا قدم کیا ہے؟|فارم جمع کرانا|کھیلنا|کھانا کھانا|پیغام میں فارم کا ذکر ہے۔|مزید معلومات کے لیے مؤدبانہ سوال لکھیے۔|متعلقہ جواب اور مؤدبانہ انداز دیکھیں۔`;
export const extraCases = (rows + "\n" + additions)
  .split("\n")
  .map((line, i) => {
    const [
      k,
      name,
      goal,
      concept,
      model,
      lab,
      prompt,
      right,
      b,
      c,
      why,
      homework,
      key,
    ] = line.split("|");
    if (!key) throw Error("Incomplete case " + k);
    const de = ["termin", "nachricht"].includes(k),
      ur = k.startsWith("ur");
    const options = [b, c],
      correct = (i * 7 + 2) % 3;
    options.splice(correct, 0, right);
    const pair = ur
      ? "ساتھی کے ساتھ مثال پر بات کریں اور باری باری جواب دیں۔"
      : de
        ? "Üben Sie das Beispiel zu zweit und wechseln Sie die Rollen."
        : "Explain the example to a partner, change one detail and ask which part of the conclusion changes. Share the revised example in chat or on paper.";
    return [
      k,
      name,
      goal,
      concept,
      model,
      pair,
      lab,
      prompt,
      options,
      correct,
      why,
      ur
        ? "غیر متعلقہ جواب سے بچیں۔"
        : de
          ? "Prüfen Sie die Formulierung."
          : "Ask why each alternative fails. " + why,
      why,
      homework,
      key,
    ];
  });
