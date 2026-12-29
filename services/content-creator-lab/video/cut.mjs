import Zip from "jszip";
import { readFileSync } from "node:fs";

// Explicit distribution list. Never include project folders, local settings or evidence.
export async function workstation() {
  const zip = new Zip();
  for (const name of ["studio.py","verify.py","index.html","README.txt",
      "requirements.txt","Start-Windows.cmd","start.sh","Study-guide.txt"]) {
    zip.file(name, readFileSync(new URL("./cut/"+name, import.meta.url)));
  }
  for (const name of ["batch.py","intake.py"])
    zip.file(name, readFileSync(new URL("./"+name, import.meta.url)));
  return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}
