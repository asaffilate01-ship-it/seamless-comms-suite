import {expect,test} from "bun:test";
import {canRespond,practiceMoney,proposalOpen,requestReviewActions,practiceDate} from "../../src/modules/practice-delivery/presentation";
test("role and request status affordances",()=>{
 expect(canRespond("client_owner","outstanding")).toBe(true);
 expect(canRespond("client_contributor","rejected")).toBe(true);
 expect(canRespond("client_viewer","outstanding")).toBe(false);
 expect(canRespond("client_owner","submitted")).toBe(false);
 expect(requestReviewActions("submitted")).toEqual(["accepted","rejected","waived"]);
 expect(requestReviewActions("accepted")).toEqual([]);
});
test("proper minor unit and date display and proposal expiry",()=>{
 expect(practiceMoney(12345,"GBP")).toBe("£123.45");
 expect(practiceMoney(500,"JPY")).toContain("500");
 expect(practiceDate(null)).toBe("Not set");
 expect(proposalOpen("issued","2026-01-01",Date.parse("2026-02-01"))).toBe(false);
 expect(proposalOpen("issued",null)).toBe(true);
});
