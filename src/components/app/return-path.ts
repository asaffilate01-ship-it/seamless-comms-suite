const key = "omniqora.workspace.return";
export function workspacePath(path: string) {
  if (path === "/landlord") return path;
  return /^\/app(?:\/[a-z0-9-]+)?$/.test(path) ? path : "/app";
}
export function rememberWorkspace(path: string) {
  try {
    sessionStorage.setItem(key, workspacePath(path));
  } catch {
    /* Storage is optional. */
  }
}
export function takeWorkspace() {
  try {
    const path = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return workspacePath(path ?? "");
  } catch {
    return "/app";
  }
}

export function pendingWorkspace() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
