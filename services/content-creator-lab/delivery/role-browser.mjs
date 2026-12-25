import fs from "node:fs";
import { firefox, webkit } from "playwright";
import assert from "node:assert/strict";
const js = fs
  .readFileSync("delivery/workspace.js", "utf8")
  .replace("export async function workspace", "async function workspace");
const html =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Education desk preview</title><style>' +
  fs.readFileSync("delivery/desk.css", "utf8") +
  '</style><main><header>OMNIQORA · ACADEMIC DESK <small>Private preview · fictional data</small></header><label>Preview role<select id="roles"></select></label><div id="body"></div><p id="status">Preview only. No data is saved or sent.</p></main><script>' +
  js +
  `
const select=document.getElementById('roles'),body=document.getElementById('body');
for(const [role,[name]] of Object.entries(desks))select.add(new Option(name,role));
function add(parent,tag,text){const el=document.createElement(tag);if(text!=null)el.textContent=text;parent.append(el);return el;}
async function render(){
 body.replaceChildren();delete body.dataset.ready;
 const role=select.value;
 const editorial=["author","reviewer"].includes(role);
 const info={currency:"GBP",revision:1,admission:"application",available:role==="tutor"?[{kind:"coaching",title:"Learning support"}]:[],actions:[],threads:editorial?[{edition:1,lesson:1,slide:2,reason:"Clarify how the credit is recorded.",replies:[]}]:undefined,
 centre:role==="director"?{totals:{runs:28,open:8,overdue:2,completed:13,attended:232,planned:270},matrix:[],finance:[{currency:"GBP",billed:120000,received:85000,outstanding:35000}]}:undefined,
 fees:role==="finance"?[{reference:"INV-01",minor:60000,paid:45000,balance:15000,verified:true,next:"Upcoming",payer:"learner"}]:undefined,
 modules:["assessor","moderator"].includes(role)?[{lesson:1,score:78,confirmed:true,minutes:90},{lesson:2,score:76}]:undefined,
 history:["learner","registrar","director"].includes(role)?[{at:Date.now()-86400000,action:"enrol"}]:undefined,
 poll:["learner","tutor"].includes(role)?{id:"trial",grouped:true,question:"Which entry increases a bank asset?",options:["Debit","Credit","Need more information"],counts:[16,5,3]}:undefined};
 const view={title:"Bookkeeping from purchase to close",phase:editorial?"draft":"studying",lessons:4,completed:3,revision:2,stage:"submitted",marks:role==="appealReviewer"?[2,1,2,1]:undefined,sessions:["learner","tutor","registrar"].includes(role)?["live","live","classroom","recorded"].map((mode,i)=>({mode,start:Date.now()+(i-2)*86400000})):[]};
 const request=async(path,p)=>{
 if(path==="/office"&&p){if(p.action==="pollVote")info.poll.choice=p.payload.choice;else if(p.action==="pollClose")info.poll.closed=true;else if(p.action==="pollOpen")info.poll={...p.payload,id:"trial",counts:p.payload.options.map(()=>0)};else document.getElementById("status").textContent="Preview only. Change not saved.";return info.poll;}
 if(path==="/office")return info;
 if(path==="/study")return {course:{version:"Practice edition",classes:[{title:"Cash purchases",explanation:"Record a debit to equipment and a credit to bank for a machine bought by transfer.",workedExample:"Equipment rises by £600 and the bank balance falls by £600.",revision:"Check both sides of the journal against the invoice.",slides:[],activity:"Explain the purchase of a machine paid by transfer.",quiz:"What happens to the bank balance?"}]},attempt:{current:0}};
 if(path==="/assessment"&&p.action==="view")return null;
 if(path==="/assessment"&&p.action==="start"){document.getElementById("status").textContent="Practice requires the private service.";return null}
 return {lines:[],tasks:[],suppressed:true,n:0,state:path==="/exchange"?"Private preview":undefined};
 };
 await workspace({add,body,role,base:"",view,request,perform:f=>f(),refresh:render});body.dataset.ready=role;
}
select.onchange=render;render();
</script></html>`;

for (const engine of [firefox, webkit]) {
  const b = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + "_PATH"],
  });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(3500);
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e);
    });
    await p.route("https://demo.invalid/", (r) =>
      r.fulfill({ contentType: "text/html", body: html }),
    );
    await p.addInitScript(() => {
      Object.defineProperty(globalThis, "LanguageModel", {
        value: {
          availability: async () => "available",
          create: async () => ({
            prompt: async () => globalThis.testAnswer,
            destroy() {},
          }),
        },
      });
    });
    await p.goto("https://demo.invalid/");
    for (const width of [360, 768, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      for (const role of await p
        .locator("#roles option")
        .evaluateAll((list) => list.map((x) => x.value))) {
        await p.selectOption("#roles", role);
        await p.waitForSelector('[data-ready="' + role + '"]');
        assert.equal(await p.locator(".hubCard").count(), 3);
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          role + " " + width,
        );
        if (role === "learner") {
          await p.getByText("Debit", { exact: true }).click();
          await p.getByText(/Response recorded/).waitFor();
          await p
            .locator("summary")
            .filter({ hasText: "Lesson help and revision" })
            .click();
          await p.getByLabel("Ask about this lesson").fill("What is a debit?");
          await p.evaluate(() => {
            globalThis.testAnswer = "0";
          });
          await p.getByText("Choose a passage with on-device AI").click();
          await p.getByText(/Suggested passage · Explanation/).waitFor();
          await p.evaluate(() => {
            globalThis.testAnswer = "Invented text";
          });
          await p.getByText("Choose a passage with on-device AI").click();
          await p.getByText(/No supported suggestion/).waitFor();
          await p.getByText("Practise a decision").click();
          await p.getByText("Check the supporting evidence").click();
          await p.getByText("Evidence supports the conclusion").click();
        }
      }
    }
    assert.equal(errors.length, 0);
    console.log(engine.name(), "30 role and width checks passed");
  } finally {
    await b.close();
  }
}
