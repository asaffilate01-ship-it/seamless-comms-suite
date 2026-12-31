import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { windowsKit } from "../web/cut.js";

// One operator-provisioned release, never a caller-supplied path or project directory.
// Verify the exact bytes we send. Concurrent responses share a single bounded buffer.
async function verifiedRelease(path) {
  if (!path || !isAbsolute(path)) throw Error("Private kit unavailable");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size !== windowsKit.size) throw Error("Wrong kit size");
    const bytes = Buffer.alloc(windowsKit.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw Error("Incomplete kit");
      offset += bytesRead;
    }
    if (createHash("sha256").update(bytes).digest("hex") !== windowsKit.sha256)
      throw Error("Wrong kit digest");
    return bytes;
  } finally {
    await file.close();
  }
}

export function windowsDownload(path) {
  let pending, readers = 0;
  return async (res, send) => {
    readers++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--readers === 0) pending = undefined;
    };
    res.once("close", release);
    try {
      const bytes = await (pending ??= verifiedRelease(path));
      if (res.destroyed) return release();
      res.setHeader("Content-Disposition", 'attachment; filename="' + windowsKit.name + '"');
      res.setHeader("Content-Length", bytes.length);
      return send(bytes, 200, "application/zip");
    } catch {
      release();
      if (!res.destroyed) return send({error:"Windows kit unavailable"}, 503);
    }
  };
}
