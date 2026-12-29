// Private educational simulations only. Keep assessment bank out of learner files.
import {schools,validate} from '../web/course.js'
const access='https://www.caa.co.uk/air-passengers/assisted-travel/how-to-access-help-and-support/'
const delay='https://www.caa.co.uk/air-passengers/travel-problems-and-rights/flight-delays-and-cancellations/delays/'
const tracks={
 airservice:['Airport passenger services and accessibility',access],
 airdisruption:['Flight disruption and connections',delay],
 airdata:['Airport data and baggage records','Fictional Meridian terminal data dictionary. Count unique IDs separately from raw events. Record times in the stated local day.'],
 airenglish:['Passenger-facing English and shift communication','Meridian service style guide. Give the confirmed fact, action, owner and next update in plain English. No flight deck or radio phraseology.']
}
// Outcome, worked situation, reasoning, workshop, exit ticket, key, transfer check and distractors.
const rows=`airservice
Plan an assistance request|A traveller asks on Monday at noon for help with a Thursday 10:00 departure.|The gap is 70 hours. UK CAA guidance encourages requesting help when booking or at least 48 hours ahead where possible. Use the booking channel and record confirmation.|Take turns as agent and traveller. Move the request to Wednesday noon. Explain the shorter notice without promising a result.|How much notice remains on Wednesday?|22 hours. Still request assistance promptly and discuss possible delays.|A flight departs Friday 17:00. Which request gives exactly 48 hours of notice?|Wednesday 17:00|Thursday 17:00|Tuesday 17:00
Adapt a gate announcement|A passenger misses the spoken move from B6 to C2. The display still reads B6.|Confirm the latest gate with the designated information desk. Ask which format helps. Repeating an inaccessible message louder leaves the same barrier.|Write a message with a timestamp and a location. A partner reads it back and flags any unverified fact.|The desk confirms C2 at 12:05. What goes on the card?|Gate C2, confirmed at 12:05. Include the flight reference and offer directions.|The only confirmed change is a new desk. What should a written update contain?|Verified desk and time|A guessed boarding time|A medical explanation
Arrange a handover|Two travellers have different needs. One requests a quiet waiting place and one asks for written instructions.|Separate the requests. Record only what the next agent needs to deliver each service. Distinguish a request from a confirmed arrangement.|Write two private handover notes using synthetic references. Exchange them and identify who owns each action.|The quiet space is pending. May it be announced as booked?|No. Name the person checking availability and set a follow-up time.|A support request is awaiting a reply. Which status is accurate?|Requested|Completed|Declined
Estimate desk capacity|Three identical desks each take six minutes per party. Fifteen parties are present and there are no arrivals.|Five waves of three finish after 30 minutes. The final wave begins at minute 24. Completion and waiting time answer different questions.|Close one desk after two complete waves. Rebuild the timeline with two desks. Compare individual and group completion times.|When does the final party finish after the closure?|Six finished by minute 12. Nine remain, requiring five more waves. Finish at minute 42.|Two desks take four minutes each. When do nine waiting parties all finish?|20 minutes|18 minutes|16 minutes
Resolve a missed contact|A team promised an update by 16:00. At 16:02 the request is still open. A supervisor agrees to call by 16:15.|An update can acknowledge a missed commitment even when the original task is unresolved. Separate the contact deadline from the service result.|Draft an apology and a revised commitment. Switch roles and score accuracy, empathy and a clear owner.|What must remain open after the apology?|The underlying request. Log the agreed callback and check that it happens.|A callback is due at 13:10. What evidence closes the contact task?|Recorded completed contact|A reminder set for 13:10|An unsent message
airdisruption
Distinguish delay from cancellation|Flight MQ11 was scheduled for 08:20. At 07:55 the screen gives an estimate of 09:35.|Subtract the scheduled time from the new estimate to find 75 minutes. A time estimate alone establishes neither cancellation nor a boarding time.|Create a two-line departure board and a spoken announcement. At 08:10 revise the estimate to 09:05.|What is the revised delay and how much did it improve?|45 minutes after schedule, 30 minutes better than the first estimate.|Scheduled 12:55, estimated 14:20. What is the estimated delay?|85 minutes|65 minutes|125 minutes
Check a care enquiry|Assume UK rules apply. A 1,100 km flight is expected to depart 130 minutes late.|For this short flight the CAA describes a two-hour care threshold. The estimate exceeds it by ten minutes. Care and a cash compensation claim require different checks.|Compare delays of 115, 120 and 125 minutes on this same route. Prepare a referral to the airline and cite the current guidance.|Which two estimates reach the threshold here?|120 and 125 minutes. Verify scope and current flight information before advising.|Assume UK coverage. A 2,200 km flight is delayed 190 minutes. Which comparison is correct?|10 minutes beyond three hours|10 minutes below three hours|70 minutes below four hours
Model a tight connection|A revised arrival is 13:40 and the next departure is 14:15. A fictional walk takes 22 minutes.|There are 35 minutes between flights and a modelled 13 minutes after walking. This excludes queues and boarding cutoffs. Never guarantee a connection from this calculation.|Add a 16-minute queue and show the difference on a time line. Draft a request for the connections desk.|What does the updated model show?|A three-minute shortfall before considering other constraints. Ask the desk to check alternatives.|Arrival 09:48, departure 10:20, walk 12 minutes and queue 8. How much remains?|12 minutes|20 minutes|32 minutes
Reconcile care expenses|A traveller has receipts for meals of £18 and £12, transport of £24 and a duplicate image of the £18 receipt.|Unique expenditure totals £54. A receipt supports an amount. Eligibility and reasonableness need a separate decision by the responsible party.|Prepare a claim evidence sheet with date, supplier, amount and duplicate flag. Mark one receipt as disputed without deleting it.|How much is undisputed if transport is challenged?|£30 across two meal receipts. Preserve the challenged item separately.|Original receipts are £8, £9 and £21. A second image repeats £9. What is unique spend?|£38|£47|£29
Manage a recovery queue|Twelve requests open at 18:00. Five are resolved, two reopen and four new cases arrive.|The closing count is 12 minus 5 plus 2 plus 4, giving 13. Reopened cases return to the active queue and retain their original identifiers.|Design a handover with two urgent callbacks and a named owner. Show total open records separately from urgent records.|How many are open without urgent callbacks?|Eleven, assuming the two urgent callbacks concern distinct open cases.|Eight open, three closed, one reopened and two new. What is the closing queue?|8|6|7
airdata
Find duplicate bag events|Expected IDs are A1, A2, A3 and A4. Scans are A1, A2, A2 and A4.|Four scans represent three distinct IDs. The repeated A2 conceals the absence of A3. Matching totals alone cannot establish identity.|Build expected and observed sets on paper. Replace the repeated A2 with A5 and compare both directions.|Which differences remain after replacement?|Missing A3 and unexpected A5. Retain the original event history for review.|Expected P,Q,R. Observed P,R,R. Which ID is absent?|Q|R|P
Reconcile a passenger list|The exercise roster contains 186 distinct bookings, 172 recorded arrivals and nine cancellations, disjoint from arrivals.|Subtract both groups once. Five bookings remain unexplained. A gap in a record does not prove a physical location.|Create a reconciliation table. Then discover that two cancelled entries also appear among arrivals. Recalculate using the overlap.|How many bookings are unclassified now?|Seven. The union is 172 plus nine less two, or 179.|Of 90 records, 70 are in A, 18 in B and four in both. How many are outside both?|6|2|4
Compare reporting windows|One desk logs 36 resolved files in three hours. Another logs 48 in six hours.|The rates are 12 and eight per hour. Total counts favour the longer window. Rates alone cannot describe case difficulty or accuracy.|Build a comparison table with hours, totals and rates. Remove six incorrectly closed files from the first desk.|What is the corrected first rate?|30 divided by three gives ten per hour. Review the incorrect closures separately.|A desk resolves 42 cases in 3.5 hours. What is its hourly rate?|12|14|10
Track transfer timestamps|Two records for one bag show 23:52 on day one and 00:13 on day two in the same time zone.|Eight minutes to midnight plus thirteen after midnight gives 21 minutes. Sorting clock times without dates reverses the events.|Plot 23:52, 00:03 and 00:13 on a dated timeline. Ask a partner what would change if offsets differed.|What is the first interval?|Eleven minutes. Keep the date and offset attached when comparing systems.|From 23:38 to 00:08 the following day at the same offset, how long elapsed?|30 minutes|22 minutes|46 minutes
Audit a correction log|A clerk corrects six records. Two corrections concern the same record and all others are distinct.|Six actions affected five records. An audit log preserves the old value, the new value and the reason while the current view shows the latest state.|Draft a before-and-after table with fictional IDs. Insert one reversal and ask another group to reconstruct the state.|Does reversing a change erase its history?|No. Record the reversal as another event with its own time and reason.|Eight edit events include three on a single file. The others each affect a different file. How many files changed?|6|5|8
airenglish
Give a concise welcome|A visitor asks where to collect a replacement document. The desk is opposite the clock on level two.|Lead with the destination, add a landmark and offer help. Short chunks are easier to repeat than a chain of directions.|Deliver a 15-second spoken welcome. Your partner draws the route and identifies any missing step.|What two location details must survive the rewrite?|Level two and opposite the clock. Avoid adding an unconfirmed opening time.|Which wording gives a floor and a landmark?|Level one beside the lift|Go over there|Ask again shortly
Clarify similar flight numbers|The passenger says MQ15 and the agent hears MQ50. Both flights are displayed.|Ask the passenger to confirm the digits individually using the booking display. Similar sounds make guessing unreliable.|Practise fifteen and fifty, thirteen and thirty. A listener records the digits and requests clarification on any mismatch.|What should happen before giving a gate?|Confirm the exact flight reference using the relevant record.|Two references sound alike. Which response checks understanding?|Please confirm each digit|I will assume the first|Both use the same desk
Explain uncertainty politely|The desk expects information at 11:20. A passenger thinks departure is confirmed for 11:20.|Distinguish an information deadline from a departure estimate. Name the source responsible for the next update.|Write a message in 25 words or fewer. Translate it into a second language if available, then back into English.|Which meaning must survive both versions?|The next information is expected at 11:20. Departure remains unconfirmed.|What does a promised status update establish?|A time for information|A departure time|A guarantee of boarding
De-escalate a complaint|A passenger has repeated a request twice. The service lead can check the case at 14:40.|Acknowledge the repeated effort, summarise the issue and agree a concrete next step. Avoid attributing blame or promising an outcome.|Role-play a frustrated passenger and an agent. An observer checks for acknowledgement, ownership and a specific time.|Give a suitable final sentence.|I will check with the service lead at 14:40 and update you afterwards.|Which response accepts responsibility without a guarantee?|I will check and call back at noon|You will definitely be paid|Someone may look later
Close a shift in writing|At 20:00 two cases await replies. The late desk accepts both and must contact case F7 in writing by 20:15.|A useful handover pairs an open action with an owner, deadline and communication channel. Do not put identifying details on the public board.|Write a handover of three sentences. Ask a partner to read back the priority, owner and deadline.|What information distinguishes F7 from the other case?|It needs a written contact by 20:15, owned by the late desk.|Which handover is actionable?|Desk B to message case L2 by 18:00|Several matters remain|Contact as convenient`
import {createHash} from 'node:crypto'
const lessons={}
let current
for(const line of rows.split('\n')){
 if(Object.hasOwn(tracks,line)){current=lessons[line]=[];continue}
 const parts=line.split('|')
 if(parts.length!==10)throw Error('Incomplete aviation lesson')
 current.push(parts)
}
export const airPlans=Object.entries(tracks).map(([id,[title]])=>[id,title,Object.keys(schools).join(' ')])
export function airBank(org,id){
 if(!Object.hasOwn(schools,org)||!Object.hasOwn(tracks,id))throw Error('Unknown track')
 return lessons[id].map(([outcome,,,,,,prompt,right,b,c],i)=>{
  const options=[b,c],key=(i+1)%3
  options.splice(key,0,right)
  return {outcome,prompt,options,key,why:reasoning[id][i]}
 })
}
const reasoning={
 airservice:['Friday at 17:00 minus two whole days is Wednesday at 17:00.','The confirmed location and time let the recipient act and check currency.','A request is recorded but there is no outcome yet.','Four full pairs and one final party require five waves of four minutes.','The log must show that contact took place. A reminder is a plan.'],
 airdisruption:['Five minutes to 13:00 plus 80 minutes gives 85.','For this UK example the middle distance band is three hours. Subtract 180 from 190.','The 32-minute gap is reduced by 20 minutes.','Count each receipt once. Eight plus nine plus 21 gives 38.','8 − 3 + 1 + 2 = 8.'],
 airdata:['R appears twice but Q is absent.','The union is 70 + 18 − 4 = 84, leaving six.','42 divided by 3.5 gives 12 per hour.','22 minutes before midnight plus eight after gives 30.','Five individual events plus the one repeatedly edited file give six files.'],
 airenglish:['A floor narrows the search and a landmark identifies the point.','A read-back of individual digits distinguishes similar numbers.','The commitment concerns information only.','The speaker owns a follow-up at an agreed time without deciding the outcome.','The handover gives a desk, task, reference and deadline.']
}
export function airCourse(org,id){
 const bank=airBank(org,id),[title,source]=tracks[id]
 const stamp=createHash('sha256').update(JSON.stringify(bank)).digest('hex')
 const outcomes=bank.map(q=>q.outcome)
 const classes=lessons[id].map(([goal,scenario,method,task,quiz,answer],i)=>{
  const rubric='One point each for accurate facts, explained reasoning, an actionable response and a stated limitation. Repeat any missing element with new facts.'
  const homework='Change two details in the scenario. Submit the revised result, the evidence used and a short comparison with the original. Exchange work and correct one ambiguity.'
  const slides=[
   ['Opening decision',goal,'5 min · Ask each participant for an initial approach before discussion.'],
   ['Case file',scenario,'10 min · Mark each detail as a fact, assumption or missing item.'],
   ['Reasoning',method,'15 min · Model the reasoning aloud. Identify the point at which a guess could enter.'],
   ['Workshop',task,'20 min · Pair a desk agent with an observer. Include online learners through text or microphone.'],
   ['Peer review',rubric,'10 min · Compare two responses. Ask which fact would change the conclusion.'],
   ['Individual check',quiz,'10 min · Collect a private answer before sharing the model. '+answer],
   ['Debrief',answer,'10 min · Separate a correct answer from a justified one. Repeat the hardest step.'],
   ['Independent study',homework,'10 min · Agree a submission format and one test for a satisfactory correction.']
  ].map(([title,body,notes])=>({title,body,notes,support:goal}))
  return {ids:[i],focus:goal,content:{title:goal,explanation:method,workedExample:scenario+' '+method,activity:task,lab:scenario+' '+task,misconception:'Do not assume facts missing from the record. '+method,quiz,answer,homework,markScheme:answer+' '+rubric,rubric,revision:goal+'. '+quiz,narration:scenario+' '+method,reading:source,slides}}
 })
 return validate({title,school:schools[org],board:'Independent classroom simulation • no professional licence or operational authority',code:org+'-01',version:org+'-'+id+'.1-'+stamp,source,rights:'Original training exercises. Check source currency and rights before release.',language:'English',support:'Written prompts and oral or typed responses',level:'Foundation',delivery:'In class, online or hybrid',weeks:5,frequency:1,minutes:90,count:8,outcomes,classes},true)
}
// Build proposed review work only. A separate operator must verify the source and baseline.
export function airReview(org,id){
 const c=airCourse(org,id),tasks={}
 const add=(key,kind,lesson,prompt,model)=>tasks[key]={kind,lesson,prompt,model,reference:c.source+' • '+id+' lesson '+lesson}
 airBank(org,id).forEach((q,i)=>{
  const n=i+1,l=c.classes[i].content
  add('objective-'+n,'outcome',n,l.title+' • '+l.lab,l.workedExample)
  add('check-'+n,'assessment',n,l.quiz,l.answer)
  add('transfer-'+n,'assessment',n,q.prompt+' '+q.options.join(' / '),q.options[q.key]+' • '+q.why)
  add('workshop-'+n,'delivery',n,l.activity,l.rubric)
 })
 add('access','access',1,'Demonstrate a complete lesson with keyboard and written responses.','Record a test of focus order, magnification and equivalent text instructions.')
 add('rights','rights',1,'Check the source edition, permitted use and scope for the intended country.','Verify every external claim, preserve the independent status and attach dated evidence.')
 return tasks
}
