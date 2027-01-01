"""All media and approvals here are temporary test fixtures."""
import unittest
import tempfile
import wave
import hashlib
import json
import uuid
import struct
import math
from unittest.mock import patch
from pathlib import Path
import desk
import studio


class Cases(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        settings=patch.multiple(studio,BANK=self.root,STATE=self.root,REVIEW="fixtures")
        settings.start()
        self.addCleanup(settings.stop)
        self.db=desk.connect(":memory:")
        self.addCleanup(self.db.close)
        sample=self.root/"audio.wav"
        with wave.open(str(sample),"wb") as w:
            w.setparams((1,2,16000,0,"NONE",""))
            w.writeframes(b"".join(struct.pack("<h",int(5500*math.sin(i/6))) for i in range(16000)))
        sha=hashlib.sha256(sample.read_bytes()).hexdigest()
        self.file=sample.rename(self.root/(sha+".wav"))
        self.index=self.root/"index.json"
        self.item=dict(brand="MotoResQ",voice="sample",purpose="reception",locale="en-GB",
                       lines=["Sample"],sha256=[sha],reviewUse=True)
        self.index.write_text(json.dumps([self.item]))
        self.fid=next(iter(studio.takes("motoresq")))
        self.data=dict(id=self.fid,channel="phone",verdict="approved",name="Fixture",code="fixtures")
        self.req=dict(request=str(uuid.uuid4()),text="Please call back",preference="morning")

    def test_defaults(self):
        self.assertTrue(set(desk.DESKS)<=desk.BRANDS.keys())
        for b in desk.BRANDS:
            self.assertEqual(desk.route(b,"unknown")["kind"],"review")
        with self.assertRaises(ValueError):
            desk.route("made-up","hello")

    def test_switch(self):
        lang="en"
        for text,target in [("مجھے کال کریں","ur"),("appointment please","en"),("موظف","ar"),
                            ("Bonjour","fr"),("termin","de"),("hola","es"),("कॉल","hi"),("ok","hi")]:
            lang=desk.route("mealdeck",text,lang)["language"]
            self.assertEqual(lang,target)

    def test_danger(self):
        for t in ["book and call me","please cancel booking","card number","07123456789","human now"]:
            self.assertEqual(desk.route("motoresq",t)["kind"],"staff")
        self.assertEqual(desk.route("mealdeck","allergy appointment")["kind"],"urgent")

    def test_domain(self):
        self.assertEqual(desk.route("motoresq","How long will you take?")["kind"],"answer")
        self.assertEqual(desk.route("eventplanr","How long will you take?")["kind"],"review")
        self.assertEqual(desk.route("mealdeck","آرڈر")["kind"],"answer")

    def test_ticket(self):
        for _ in range(2):
            desk.intake(self.db,"motoresq",self.req)
        self.assertEqual(self.db.execute("SELECT count(*) FROM tickets").fetchone()[0],1)
        self.assertNotIn(self.req["text"],"".join(self.db.iterdump()))
        with self.assertRaises(ValueError):
            desk.intake(self.db,"motoresq",dict(self.req,text="book"))
        for brand,action in [("mealdeck","claimed"),("motoresq","closed")]:
            with self.assertRaises(ValueError):
                desk.advance(self.db,brand,self.req["request"],action)
        for action in ["claimed","closed"]:
            desk.advance(self.db,"motoresq",self.req["request"],action)

    def test_authority(self):
        with self.assertRaises(ValueError):
            studio.decision(self.db,"motoresq",dict(self.data,code="wrong"))
        with self.assertRaises(KeyError):
            studio.decision(self.db,"mealdeck",self.data)
        with self.assertRaises(ValueError):
            studio.export(self.db,"motoresq",self.fid,"phone")

    def test_changed(self):
        studio.decision(self.db,"motoresq",self.data)
        self.index.write_text(json.dumps([dict(self.item,lines=["New"])]))
        with self.assertRaises(KeyError):
            studio.export(self.db,"motoresq",self.fid,"phone")
        self.index.write_text(json.dumps([self.item]))
        self.file.write_bytes(b"altered")
        with self.assertRaises(ValueError):
            studio.export(self.db,"motoresq",self.fid,"phone")

    def test_media(self):
        for ch in studio.CHANNELS:
            with self.assertRaises(ValueError):
                studio.export(self.db,"motoresq",self.fid,ch)
            studio.decision(self.db,"motoresq",dict(self.data,channel=ch))
            out=studio.export(self.db,"motoresq",self.fid,ch)
            path=self.root/"exports"/out["file"]
            self.assertFalse(json.loads(Path(str(path)+".json").read_text())["publicationAllowed"])
            if ch=="whatsapp":
                self.assertIn(b"OpusHead",path.read_bytes()[:100])
            else:
                with wave.open(str(path)) as audio:
                    self.assertEqual(audio.getframerate(),8000 if ch=="phone" else 48000)
            studio.decision(self.db,"motoresq",dict(self.data,channel=ch,verdict="revise"))
            with self.assertRaises(ValueError):
                studio.export(self.db,"motoresq",self.fid,ch)

    def test_personality(self):
        data=dict(key="motoresq",action="persona",style="patient",language="en",greeting=self.fid)
        with self.assertRaises(ValueError):
            studio.dispatch(self.db,data)
        studio.decision(self.db,"motoresq",self.data)
        with self.assertRaises(ValueError):
            studio.dispatch(self.db,dict(data,language="ur"))
        studio.dispatch(self.db,data)
        r=studio.dispatch(self.db,dict(data,action="turn",text="How long will you take?"))
        self.assertTrue(r["reply"].startswith("Take your time."))
        self.assertTrue(studio.dispatch(self.db,dict(data,action="greet",id=self.fid))["audio"])
        studio.decision(self.db,"motoresq",dict(self.data,verdict="revise"))
        with self.assertRaises(ValueError):
            studio.dispatch(self.db,dict(data,action="greet",id=self.fid))

    def test_short_audio(self):
        for buf in [b"",b"x"*32001,b"x"*480002]:
            with self.assertRaises(ValueError):
                studio.listen(buf)


if __name__=="__main__":
    unittest.main()
